#!/usr/bin/env python3
"""Gera os icones do site e do .exe a partir de src/assets/brand/logo.svg.

O logo e um ladrilho azul (#ladrilho) com o desenho branco (#glifo). Barras
laterais, atalhos e a tela inicial do celular desenham um fundo proprio com
margem em volta de icone transparente: o logo ficava pequeno perto dos outros.
Por isso os icones de "fixar" sao opacos e sangrados (quadrado azul cheio, o
proprio sistema arredonda os cantos), com o glifo em escala:

  apple-touch-icon.png   180x180  glifo em 92%  (iOS e barras laterais)
  icon-app-192.png       192x192  glifo em 92%  (manifest, purpose any)
  icon-app-512.png       512x512  glifo em 92%  (manifest, purpose any)
  icon-maskable-512.png  512x512  glifo em 74%  (manifest, purpose maskable: o
                                               glifo cabe no circulo de 80%)
  icon-256.png           256x256  logo inteiro, transparente (icone do .exe)

A aba do navegador usa o favicon.ico da raiz (16 e 32 desenhados pixel a pixel,
48 do vetor); ele vem do gerador da marca, fora do repo (ver docs/desenvolvimento.md).
Precisa do Playwright (para rasterizar o SVG) e do Pillow.
Uso: python3 scripts/icones-app.py
"""
import io
import os
import re

from PIL import Image
from playwright.sync_api import sync_playwright

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
BRAND = os.path.join(RAIZ, "src", "assets", "brand")
SANGRADOS = [("apple-touch-icon.png", 180, 0.92), ("icon-app-192.png", 192, 0.92),
             ("icon-app-512.png", 512, 0.92), ("icon-maskable-512.png", 512, 0.74)]
CENTRO_GLIFO = (32, 31.75)  # centro do desenho na grade 64 (x 7..57, y 8.5..55)


def partes_do_logo():
    svg = open(os.path.join(BRAND, "logo.svg"), encoding="utf-8").read()
    cor = re.search(r'<rect id="ladrilho"[^>]*fill="([^"]+)"', svg).group(1)
    glifo = re.search(r'<g id="glifo">(.*?)</g>', svg, re.S).group(1)
    return svg, cor, glifo


def sangrado(cor, glifo, fracao):
    cx, cy = CENTRO_GLIFO
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">'
            f'<rect width="64" height="64" fill="{cor}"/>'
            f'<g transform="translate(32 32) scale({fracao}) translate(-{cx} -{cy})">{glifo}</g></svg>')


def rasterizar(pg, svg, lado, transparente):
    pg.set_viewport_size({"width": lado, "height": lado})
    svg = re.sub(r'<svg([^>]*?) width="[^"]+" height="[^"]+"', rf'<svg\1 width="{lado}" height="{lado}"', svg, count=1)
    pg.set_content(f"<html><body style='margin:0;background:transparent'>{svg}</body></html>")
    png = pg.screenshot(omit_background=transparente, clip={"x": 0, "y": 0, "width": lado, "height": lado})
    return Image.open(io.BytesIO(png))


def main():
    logo, cor, glifo = partes_do_logo()
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page()
        for nome, lado, fracao in SANGRADOS:
            rasterizar(pg, sangrado(cor, glifo, fracao), lado, False).convert("RGB").save(
                os.path.join(BRAND, nome), optimize=True)
            print(f"{nome}: {lado}x{lado}, glifo em {round(fracao * 100)}%")
        # .exe: ladrilho com 2/64 de respiro em volta (igual ao simbolo da marca)
        exe = logo.replace('viewBox="2 2 60 60"', 'viewBox="0 0 64 64"')
        rasterizar(pg, exe, 256, True).convert("RGBA").save(os.path.join(BRAND, "icon-256.png"), optimize=True)
        print("icon-256.png: 256x256, transparente")
        b.close()


if __name__ == "__main__":
    main()
