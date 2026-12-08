#!/usr/bin/env python3
"""Gera os icones de "fixar" o site a partir de src/assets/brand/logo.svg.

Barras laterais de navegador, atalhos e a tela inicial do celular desenham um
fundo proprio com margem em volta de icone transparente: o logo ficava pequeno
perto dos outros. Estes icones tem fundo branco solido preenchendo o quadrado.

  apple-touch-icon.png   180x180  logo em 80%  (iOS e barras laterais)
  icon-app-192.png       192x192  logo em 80%  (manifest, purpose any)
  icon-app-512.png       512x512  logo em 80%  (manifest, purpose any)
  icon-maskable-512.png  512x512  logo em 60%  (manifest, purpose maskable: o
                                               sistema recorta em circulo)

A aba do navegador continua usando logo.svg e favicon.ico (transparentes).
Precisa do Playwright (para rasterizar o SVG) e do Pillow.
Uso: python3 scripts/icones-app.py
"""
import io
import os

from PIL import Image
from playwright.sync_api import sync_playwright

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
BRAND = os.path.join(RAIZ, "src", "assets", "brand")
FUNDO = (255, 255, 255, 255)
SAIDAS = [("apple-touch-icon.png", 180, 0.80), ("icon-app-192.png", 192, 0.80),
          ("icon-app-512.png", 512, 0.80), ("icon-maskable-512.png", 512, 0.60)]


def rasterizar_logo(lado=1024):
    svg = open(os.path.join(BRAND, "logo.svg"), encoding="utf-8").read()
    html = f"<html><body style='margin:0;background:transparent'><div style='width:{lado}px;height:{lado}px;display:flex;align-items:center;justify-content:center'>{svg.replace('width=\"128\" height=\"119\"', f'width=\"{lado}\" height=\"{round(lado * 119 / 128)}\"')}</div></body></html>"
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": lado, "height": lado})
        pg.set_content(html)
        png = pg.screenshot(omit_background=True)
        b.close()
    im = Image.open(io.BytesIO(png)).convert("RGBA")
    return im.crop(im.getchannel("A").getbbox())


def main():
    logo = rasterizar_logo()
    for nome, lado, fracao in SAIDAS:
        tela = Image.new("RGBA", (lado, lado), FUNDO)
        alvo = round(lado * fracao)
        escala = alvo / max(logo.size)
        lg = logo.resize((round(logo.width * escala), round(logo.height * escala)), Image.Resampling.LANCZOS)
        tela.alpha_composite(lg, ((lado - lg.width) // 2, (lado - lg.height) // 2))
        tela.convert("RGB").save(os.path.join(BRAND, nome), optimize=True)
        print(f"{nome}: {lado}x{lado}, logo {lg.width}x{lg.height}")


if __name__ == "__main__":
    main()
