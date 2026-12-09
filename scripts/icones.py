#!/usr/bin/env python3
"""Gera os icones do site: src/assets/apps/*.png (fonte, ate 1240 px) ->
src/assets/icones/*.webp (96x96, o dobro dos 40-48 px exibidos, para tela retina).

Os PNG originais continuam no repositorio como fonte; o site so carrega os WebP.
Rode depois de adicionar ou trocar um icone:  python3 scripts/icones.py
Precisa do Pillow (pip install pillow). O teste "icones: todo app tem WebP"
falha se faltar algum.
"""
import os
import sys

from PIL import Image

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
ORIGEM = os.path.join(RAIZ, "src", "assets", "apps")
DESTINO = os.path.join(RAIZ, "src", "assets", "icones")
LADO = 96


def converter(png, webp):
    im = Image.open(png).convert("RGBA")
    # centraliza num quadrado transparente (alguns logos nao sao quadrados)
    lado = max(im.size)
    quadro = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    quadro.paste(im, ((lado - im.width) // 2, (lado - im.height) // 2))
    quadro.resize((LADO, LADO), Image.Resampling.LANCZOS).save(webp, "WEBP", quality=90, method=6)


def main():
    os.makedirs(DESTINO, exist_ok=True)
    feitos = 0
    esperados = set()
    for nome in sorted(os.listdir(ORIGEM)):
        if not nome.endswith(".png"):
            continue
        base = nome[:-4]
        esperados.add(base + ".webp")
        converter(os.path.join(ORIGEM, nome), os.path.join(DESTINO, base + ".webp"))
        feitos += 1
    # remove WebP de icone que nao existe mais na origem
    sobras = [f for f in os.listdir(DESTINO) if f.endswith(".webp") and f not in esperados]
    for f in sobras:
        os.remove(os.path.join(DESTINO, f))
    total = sum(os.path.getsize(os.path.join(DESTINO, f)) for f in os.listdir(DESTINO))
    print(f"{feitos} icones gerados em src/assets/icones ({total // 1024} KiB); removidos: {sobras or 'nenhum'}")


if __name__ == "__main__":
    sys.exit(main())
