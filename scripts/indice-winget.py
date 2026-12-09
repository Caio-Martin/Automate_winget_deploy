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
# Mesmo formato aceito pelo site (app.js): letras, numeros, . + _ e -.
ID_VALIDO = re.compile(r"^[^\W_][\w.+-]*$")
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PRINCIPAIS = os.path.join(RAIZ, "scripts", "dados", "winget-principais.json")
ICONES = os.path.join(RAIZ, "src", "assets", "icones-winget")


def css_safe(s):
    return "".join(c if c.isascii() and c.isalnum() else "-" for c in s)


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
            "select id, name, coalesce(moniker, '') from packages order by lower(name)"
        ).fetchall()
        con.close()
    principais = ler_principais()
    pacotes = []
    for i, n, m in linhas:
        if not ID_VALIDO.match(i):
            continue  # & , ! no ID quebrariam o comando no cmd/PowerShell
        if i in principais:
            pos, pub, icone = principais[i]
            pacotes.append([i, n, m, pub, pos, 1 if icone else 0])
        else:
            pacotes.append([i, n, m] if m else [i, n])
    os.makedirs(os.path.dirname(os.path.abspath(saida)), exist_ok=True)
    with open(saida, "w", encoding="utf-8") as f:
        json.dump({
            "gerado": datetime.date.today().isoformat(),
            "total": len(pacotes),
            "pacotes": pacotes,
        }, f, ensure_ascii=False, separators=(",", ":"))
    com_icone = sum(1 for p in pacotes if len(p) > 5 and p[5])
    print(f"{saida}: {len(pacotes)} pacotes ({len(principais)} principais, {com_icone} com icone), "
          f"{os.path.getsize(saida) // 1024} KB")


if __name__ == "__main__":
    main()
