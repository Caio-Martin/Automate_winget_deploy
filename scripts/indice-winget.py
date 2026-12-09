#!/usr/bin/env python3
"""Indice do catalogo completo do winget para a busca do site.

Le o mesmo indice que o proprio winget baixa (source2.msix, a fonte "winget"
da Microsoft), tira id, nome, versao mais recente e apelido de cada pacote e
grava um JSON compacto. So biblioteca padrao (zipfile + sqlite3): roda no CI
sem instalar nada.

uso: scripts/indice-winget.py <arquivo-saida.json> [<source2.msix local>]
"""
import datetime
import io
import json
import os
import sqlite3
import sys
import tempfile
import urllib.request
import zipfile

URL = "https://cdn.winget.microsoft.com/cache/source2.msix"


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
            "select id, name, latest_version, coalesce(moniker, '') from packages order by lower(name)"
        ).fetchall()
        con.close()
    pacotes = [[i, n, v, m] if m else [i, n, v] for i, n, v, m in linhas]
    os.makedirs(os.path.dirname(os.path.abspath(saida)), exist_ok=True)
    with open(saida, "w", encoding="utf-8") as f:
        json.dump({
            "gerado": datetime.date.today().isoformat(),
            "total": len(pacotes),
            "pacotes": pacotes,
        }, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{saida}: {len(pacotes)} pacotes, {os.path.getsize(saida) // 1024} KB")


if __name__ == "__main__":
    main()
