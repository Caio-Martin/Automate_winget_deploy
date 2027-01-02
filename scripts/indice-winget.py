#!/usr/bin/env python3
"""Indice do catalogo completo do winget para a busca do site.

Le o mesmo indice que o proprio winget baixa (source2.msix, a fonte "winget"
da Microsoft), tira id, nome e apelido de cada pacote e
grava um JSON compacto. Sem versao: o winget instala sempre a mais recente, e
o site nao precisa ser atualizado a cada lancamento. So biblioteca padrao (zipfile + sqlite3): roda no CI
sem instalar nada.

Os pacotes de scripts/dados/winget-principais.json (os mais usados, em ordem)
ganham fabricante, posicao e, se existir src/assets/icones-winget/<id>.webp,
a marca de icone. Linha: [id, nome, apelido, fabricante, posicao, icone]
(os tres ultimos so nos principais; posicao comeca em 1).

uso: scripts/indice-winget.py <arquivo-saida.json> [<source2.msix local>]
"""
import datetime
import io
import json
import os
import re
import sqlite3
import sys
import tempfile
import urllib.request
import zipfile

URL = "https://cdn.winget.microsoft.com/cache/source2.msix"
# ID que entra no indice: o mesmo criterio do site para o catalogo completo
# (idGeravel em app.js) e do stub (idExtraValido): so ASCII [A-Za-z0-9._+-], ate
# 100 caracteres, sem comecar por simbolo. Fica de fora & , ! (quebram cmd e
# PowerShell), acento e letra de outro alfabeto (homoglifo: "Gοogle" com o
# grego). Os pacotes da Receita com acento no ID continuam na lista testada.
ID_VALIDO = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._+-]{0,99}$")
# Sai de nome, apelido e fabricante: controle (U+0000-U+001F, U+007F-U+009F,
# inclusive U+0085), aspas tipograficas U+2018-U+201F (o PowerShell le " " como
# aspa dupla e ' ' como simples), U+2028/U+2029 (quebra de linha) e invisiveis de
# largura zero/direcao do texto (U+200B-U+200F, U+202A-U+202E, U+2060-U+206F,
# U+FEFF). Mesma faixa nao ASCII do TEXTO_PERIGOSO do app.js; os ASCII < > " '
# ` $ \ ficam (nomes reais como "Programmer's Notepad"): o site tira na carga,
# os scripts usam literal em aspas simples e as paginas escapam o HTML.
TEXTO_PERIGOSO = re.compile("[\x00-\x1f\x7f-\x9f\u200b-\u200f\u2018-\u201f\u2028-\u202e\u2060-\u206f\ufeff]")
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PRINCIPAIS = os.path.join(RAIZ, "scripts", "dados", "winget-principais.json")
ICONES = os.path.join(RAIZ, "src", "assets", "icones-winget")


def css_safe(s):
    return "".join(c if c.isascii() and c.isalnum() else "-" for c in s)


def limpar(texto):
    return TEXTO_PERIGOSO.sub("", texto or "").strip()


# Alguns fabricantes chegam com o escape do manifesto sem a barra invertida:
# "u817Eu8BAF..." (\u817E\u8BAF), "Rafau0142 Mikrut" (Rafal), "VxE1clav" (\xE1).
# So decodifica uXXXX em hexa MAIUSCULO e fora do ASCII (U+0080 em diante), como
# o winget grava; com isso, xXX (>= 0xA0) e o pedaco cortado no fim ("u043") so
# sao tratados quando o texto ja tinha um uXXXX. Se ainda sobrar escape, zera.
ESC_U = re.compile(r"u([0-9A-F]{4})")
ESC_X = re.compile(r"x([A-F][0-9A-F])")
ESC_CORTADO = re.compile(r"u[0-9A-F]{1,3}$")
SO_ESCAPE = re.compile(r"^(u[0-9A-Fa-f]{4})+$")


def decodificar_escapes(texto):
    texto = texto or ""
    if SO_ESCAPE.match(texto.strip()):
        pass
    elif not any(int(m.group(1), 16) >= 0x80 for m in ESC_U.finditer(texto)):
        return texto
    out = ESC_U.sub(lambda m: chr(int(m.group(1), 16)) if int(m.group(1), 16) >= 0x80 else m.group(0), texto)
    out = ESC_X.sub(lambda m: chr(int(m.group(1), 16)), out)
    out = ESC_CORTADO.sub("", out).strip()
    # Aspa tipografica decodificada ("Capu2019n Proto") vira a ASCII; o limpar tiraria.
    out = out.translate({0x2018: "'", 0x2019: "'", 0x201C: '"', 0x201D: '"'})
    if SO_ESCAPE.match(out) or "\ufffd" in out or any(0xD800 <= ord(c) <= 0xDFFF for c in out):
        return ""
    return out


def limpar_fabricante(pub):
    return limpar(decodificar_escapes(pub))


VERSAO_VALIDA = re.compile(r"^[0-9A-Za-z][0-9A-Za-z._+-]{0,39}$")


def filtrar(linhas, principais, versoes=None):
    """Linhas (id, nome, apelido[, versao mais nova]) do index.db -> (pacotes do indice, contagem).

    versoes, se for uma lista, recebe a versao mais nova de cada pacote que entrou,
    na mesma ordem de pacotes ("" quando nao ha ou nao tem o formato aceito pelo
    site: o site a usa de sugestao no campo --version).

    contagem: {"id": IDs fora do formato, "nome": nomes limpos, "apelido": ...,
    "fabricante": ...} para o log do deploy."""
    conta = {"id": 0, "nome": 0, "apelido": 0, "fabricante": 0}
    pacotes = []
    for linha in linhas:
        i, n, m = linha[:3]
        v = linha[3] if len(linha) > 3 else ""
        if not isinstance(i, str) or not ID_VALIDO.match(i):
            conta["id"] += 1
            continue
        nome, apelido = limpar(n), limpar(m)
        conta["nome"] += nome != (n or "").strip()
        conta["apelido"] += apelido != (m or "").strip()
        nome = nome or i
        if i in principais:
            pos, pub, icone = principais[i]
            pub_limpo = limpar_fabricante(pub)
            conta["fabricante"] += pub_limpo != (pub or "").strip()
            pacotes.append([i, nome, apelido, pub_limpo, pos, 1 if icone else 0])
        else:
            pacotes.append([i, nome, apelido] if apelido else [i, nome])
        if versoes is not None:
            versoes.append(v if isinstance(v, str) and VERSAO_VALIDA.match(v) else "")
    return pacotes, conta


def ler_principais():
    if not os.path.exists(PRINCIPAIS):
        return {}
    lista = json.load(open(PRINCIPAIS, encoding="utf-8"))["pacotes"]
    return {p["id"]: (n, p.get("pub", ""), os.path.exists(os.path.join(ICONES, css_safe(p["id"]) + ".webp")))
            for n, p in enumerate(lista, 1)}


def baixar():
    req = urllib.request.Request(URL, headers={"User-Agent": "winget-toolkit-indice"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    saida = sys.argv[1]
    dados = open(sys.argv[2], "rb").read() if len(sys.argv) > 2 else baixar()
    with tempfile.TemporaryDirectory() as tmp:
        db = os.path.join(tmp, "index.db")
        with zipfile.ZipFile(io.BytesIO(dados)) as z, open(db, "wb") as f:
            f.write(z.read("Public/index.db"))
        con = sqlite3.connect(db)
        linhas = con.execute(
            "select id, name, coalesce(moniker, ''), coalesce(latest_version, '') from packages order by lower(name)"
        ).fetchall()
        con.close()
    principais = ler_principais()
    versoes = []
    pacotes, conta = filtrar(linhas, principais, versoes)
    os.makedirs(os.path.dirname(os.path.abspath(saida)), exist_ok=True)
    with open(saida, "w", encoding="utf-8") as f:
        json.dump({
            "gerado": datetime.date.today().isoformat(),
            "total": len(pacotes),
            "pacotes": pacotes,
            # versao mais nova de cada pacote, na mesma ordem de "pacotes"
            "versoes": versoes,
        }, f, ensure_ascii=False, separators=(",", ":"))
    com_icone = sum(1 for p in pacotes if len(p) > 5 and p[5])
    print(f"{saida}: {len(pacotes)} pacotes ({len(principais)} principais, {com_icone} com icone), "
          f"{os.path.getsize(saida) // 1024} KB; fora por ID: {conta['id']}, "
          f"limpos: {conta['nome']} nome(s), {conta['apelido']} apelido(s), {conta['fabricante']} fabricante(s)")


if __name__ == "__main__":
    main()
