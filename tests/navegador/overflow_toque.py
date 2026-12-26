#!/usr/bin/env python3
"""Painel a 320 px em tela de TOQUE (bug 1 do QA da noite, 26/12).

Com mouse o painel cabia; com toque o `@media (pointer: coarse)` aumenta o
padding de .link-btn e "Limpar tudo" saia 18 px pela direita. Serve a raiz do
repo, marca 2 programas, abre o painel e mede scrollWidth e as acoes.

Precisa do Playwright (Python). Chamado por tests/f1-correcoes.test.js quando
WGTK_PLAYWRIGHT_PY aponta para um python com playwright. Sai 0 se couber.
"""
import functools
import http.server
import json
import os
import sys
import threading

from playwright.sync_api import sync_playwright

RAIZ = sys.argv[1] if len(sys.argv) > 1 else os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
IDS = ["7zip.7zip", "VideoLAN.VLC"]


def main():
    class Calado(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    handler = functools.partial(Calado, directory=RAIZ)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_address[1]}/"
    falhas = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        for largura in (320, 360, 390):
            for toque in (True, False):
                ctx = b.new_context(viewport={"width": largura, "height": 800}, has_touch=toque, is_mobile=toque)
                ctx.add_init_script(f"localStorage.setItem('winget-toolkit-selection', {json.dumps(json.dumps(IDS))})")
                pg = ctx.new_page()
                pg.goto(url + "?instalar=1", wait_until="load")
                pg.wait_for_selector("#clearBtn", state="visible", timeout=10000)
                med = pg.evaluate("""(() => {
                    const r = (s) => document.querySelector(s).getBoundingClientRect().right;
                    return { sw: document.documentElement.scrollWidth, w: innerWidth,
                             limpar: r('#clearBtn'), copiar: r('#shareBtn'), mais: r('#addMoreBtn'),
                             coarse: matchMedia('(pointer: coarse)').matches };
                })()""")
                nome = f"{largura}px {'toque' if toque else 'mouse'}"
                if toque and not med["coarse"]:
                    falhas.append(f"{nome}: pointer: coarse nao ligou ({med})")
                # Com is_mobile o innerWidth cresce junto com o conteudo: compara
                # com a largura pedida, nao com innerWidth.
                if med["sw"] > largura or med["w"] > largura or max(med["limpar"], med["copiar"], med["mais"]) > largura + 0.5:
                    falhas.append(f"{nome}: estourou {med}")
                print(nome, med)
                ctx.close()
        b.close()
    srv.shutdown()
    if falhas:
        print("\n".join(falhas), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
