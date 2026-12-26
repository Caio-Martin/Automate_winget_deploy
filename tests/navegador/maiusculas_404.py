#!/usr/bin/env python3
"""S14 (X7): URL com maiusculas na 404 vai para a versao em minusculas.

Recebe o dir do site montado (tests/sobre-404.test.js). Serve como o GitHub
Pages: caminho que nao existe devolve o 404.html com status 404. Cria uma
pagina /winget/mozilla.firefox/ falsa (o build de teste nao tem indice).
Sai 0 se tudo bater; imprime as falhas.
"""
import functools
import http.server
import os
import sys
import threading
import urllib.parse

from playwright.sync_api import sync_playwright

DIR = sys.argv[1]
APP = sys.argv[2]  # slug de um curado, ex.: google-chrome

os.makedirs(os.path.join(DIR, "winget", "mozilla.firefox"), exist_ok=True)
with open(os.path.join(DIR, "winget", "mozilla.firefox", "index.html"), "w", encoding="utf-8") as f:
    f.write("<!DOCTYPE html><title>firefox</title><h1>pagina do firefox</h1>")


class ComoPages(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _existe(self):
        p = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
        alvo = os.path.join(DIR, p.lstrip("/"))
        return os.path.isfile(alvo) or os.path.isfile(os.path.join(alvo, "index.html"))

    def _404(self, corpo):
        dados = open(os.path.join(DIR, "404.html"), "rb").read()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(dados)))
        self.end_headers()
        if corpo:
            self.wfile.write(dados)

    def do_GET(self):
        if not self._existe():
            return self._404(True)
        return super().do_GET()

    def do_HEAD(self):
        self.server.heads.append(self.path)
        if not self._existe():
            return self._404(False)
        return super().do_HEAD()


def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(ComoPages, directory=DIR))
    srv.heads = []
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    app_mai = "-".join(p.capitalize() for p in APP.split("-"))
    casos = [
        # (caminho pedido, caminho esperado no fim)
        (f"/apps/{app_mai}/", f"/apps/{APP}/"),
        (f"/Apps/{app_mai}", f"/apps/{APP}/"),
        ("/winget/Mozilla.Firefox/?x=1#y", "/winget/mozilla.firefox/?x=1#y"),
        ("/WINGET/MOZILLA.FIREFOX/index.html", "/winget/mozilla.firefox/"),
        ("/apps/Nao-Existe/", "/apps/Nao-Existe/"),  # minuscula tambem nao existe: fica a 404
        ("/Guias/Como-Usar/", "/Guias/Como-Usar/"),  # fora do padrao: nem tenta
        ("/apps/nao-existe/", "/apps/nao-existe/"),  # sem maiuscula: 404 de verdade
    ]
    falhas = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context()
        externos = []
        ctx.on("request", lambda r: externos.append(r.url) if not r.url.startswith(base) else None)
        for pedido, esperado in casos:
            pg = ctx.new_page()
            erros = []
            pg.on("pageerror", lambda e: erros.append(str(e)))
            pg.on("console", lambda m: erros.append(m.text) if m.type == "error" and "404" not in m.text else None)
            pg.goto(base + pedido)
            pg.wait_for_timeout(700)
            fim = pg.url[len(base):]
            if fim != esperado:
                falhas.append(f"{pedido}: terminou em {fim}, esperado {esperado}")
            if fim == pedido and pg.locator(".pagina-404").count() != 1:
                falhas.append(f"{pedido}: deveria mostrar a 404")
            if erros:
                falhas.append(f"{pedido}: erros {erros}")
            pg.close()
        if externos:
            falhas.append(f"pedidos a terceiros: {externos}")
        heads = srv.heads
        # /apps/Nao-Existe/ testa a minuscula 1 vez; /apps/nao-existe/ (ja minuscula) e /Guias/ nao testam
        if any(h.lower().startswith("/guias") for h in heads) or heads.count("/apps/nao-existe/") != 1:
            falhas.append(f"HEAD fora do padrao: {heads}")
        b.close()
    srv.shutdown()
    if falhas:
        print("\n".join(falhas))
        sys.exit(1)
    print("ok", len(casos), "casos; HEADs:", srv.heads)


if __name__ == "__main__":
    main()
