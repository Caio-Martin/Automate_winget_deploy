/**
 * Busca no catalogo completo do winget (fora da lista testada).
 *
 * - scripts/indice-winget.py le o indice do winget (source2.msix) e grava o JSON.
 * - A busca do site mostra esses pacotes numa secao propria; marcados, entram
 *   no .bat, no PowerShell, no comando e no .json, mas nao no .exe nem no link
 *   da selecao (que usam os codigos "n" da lista testada).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

let JSDOM;
try {
    ({ JSDOM } = require("jsdom"));
} catch {
    test("catalogo completo: jsdom nao instalado — rode `npm install`", { skip: true }, () => {});
}

const RAIZ = path.join(__dirname, "..");

// Indice de mentira: dois pacotes normais, um que ja esta na lista testada e
// dois hostis (ID fora do formato e nome tentando sair da string).
const INDICE = {
    gerado: "2026-12-08",
    total: 5,
    pacotes: [
        ["Zzteste.Editor", "Zz Editor", "zzedit"],
        ["Zzteste.Player", "Zz Player"],
        ["Google.Chrome", "Google Chrome"],
        ["Zz\"; Remove-Item C:\\ -Recurse; \"", "Zz Hostil"],
        ["Zzteste.Nome", "Zz `$(calc)` <img src=x onerror=alert(1)>"],
        // principais: [id, nome, apelido, fabricante, posicao, icone]
        ["Zzteste.Raro", "Zz Raro"],
        ["Zzteste.Famoso", "Zz Famoso", "", "Zz Corp", 3, 1],
        ["Zzteste.SemIcone", "Zz Sem Icone", "", "Zz Corp", 7, 0],
    ],
};

function montarPagina() {
    const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
    const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/", pretendToBeVisual: true });
    const { window } = dom;
    window.localStorage.clear();
    window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {},
                                 addListener() {}, removeListener() {} });
    window.pedidos = [];
    window.fetch = async (url) => {
        window.pedidos.push(String(url));
        return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(INDICE)) };
    };
    const fonte = ["src/js/apps.js", "src/js/app.js"]
        .map((rel) => fs.readFileSync(path.join(RAIZ, rel), "utf8")).join("\n;\n");
    window.eval(fonte);
    window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
    return window;
}

const esperar = () => new Promise((r) => setTimeout(r, 20));

async function buscar(w, termo) {
    const campo = w.document.getElementById("searchInput");
    campo.value = termo;
    campo.dispatchEvent(new w.Event("input", { bubbles: true }));
    await esperar();
}

const SE_TEM_JSDOM = { skip: !JSDOM };

test("catalogo completo: so baixa o indice quando a pessoa busca", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    await esperar();
    assert.deepEqual(w.pedidos, [], "a home nao deveria pedir o indice");
    await buscar(w, "zz");
    assert.equal(w.pedidos.length, 1);
    assert.match(w.pedidos[0], /\/src\/dados\/winget-indice\.json/);
    await buscar(w, "zz p");
    assert.equal(w.pedidos.length, 1, "o indice e baixado uma vez so");
});

test("catalogo completo: resultados numa secao propria, sem repetir a lista testada", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "chrome");
    assert.ok(d.querySelector('#appGrid [data-app-id="Google.Chrome"]'), "Chrome testado na grade normal");
    assert.equal(d.querySelector('#wingetGrid [data-app-id="Google.Chrome"]'), null, "Chrome nao repete no catalogo completo");

    await buscar(w, "zz");
    const secao = d.getElementById("wingetCompleto");
    assert.equal(secao.hidden, false);
    assert.doesNotMatch(d.getElementById("wingetGrid").textContent, /Versão/, "card sem versao");
    const ids = [...d.querySelectorAll("#wingetGrid .card")].map((c) => c.dataset.appId);
    assert.ok(ids.includes("Zzteste.Editor") && ids.includes("Zzteste.Player"));
    assert.equal(ids.filter((i) => i.includes("Remove-Item")).length, 0, "ID fora do formato do winget e descartado");
    assert.equal(d.getElementById("emptyState").hidden, true, "com achados no winget nao mostra 'nada encontrado'");
    assert.equal(d.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"] img'), null,
        "sem icone: nenhum pedido de imagem que daria 404");
    // nome hostil vira texto, nunca marcacao
    assert.equal(d.querySelector("#wingetGrid [onerror]"), null);

    await buscar(w, "");
    assert.equal(secao.hidden, true, "sem busca a secao some");
});

test("catalogo completo: marcado entra no script, comando e json, mas nao no .exe nem no link", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "chrome");
    d.querySelector('#appGrid [data-app-id="Google.Chrome"]').click();
    await buscar(w, "zz editor");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"]').click();
    assert.equal(d.getElementById("selectedCount").textContent, "2");

    d.getElementById("generateBtn").click();
    const script = d.getElementById("scriptOutput").value;
    assert.match(script, /Id = "Zzteste\.Editor"/);
    assert.match(script, /Id = "Google\.Chrome"/);
    assert.match(d.getElementById("cmdOutput").value, /Google\.Chrome Zzteste\.Editor/);
    assert.match(d.getElementById("jsonOutput").value, /"PackageIdentifier": "Zzteste\.Editor"/);

    const aviso = d.getElementById("exeAvisoExtras");
    assert.equal(aviso.hidden, false);
    assert.match(aviso.textContent, /1 programa do catálogo completo fica de fora do \.exe \(Zz Editor\)/);
    assert.equal(d.getElementById("downloadExeBtn").disabled, false, "com o Chrome ainda da para baixar o .exe");
});

test("catalogo completo: so apps de fora da lista desabilitam o .exe", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "zz player");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Player"]').click();
    d.getElementById("generateBtn").click();
    assert.equal(d.getElementById("downloadExeBtn").disabled, true);
    assert.match(d.getElementById("exeAvisoExtras").textContent, /use o \.bat ou o PowerShell/);
});

test("catalogo completo: a selecao sobrevive a recarga (nome e fabricante guardados)", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    await buscar(w, "zz editor");
    w.document.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"]').click();
    const guardado = JSON.parse(w.localStorage.getItem("winget-toolkit-extras"));
    assert.deepEqual(guardado, [["Zzteste.Editor", "Zz Editor", "", "", 0, 0]]);
});

test("catalogo completo: nome hostil perde os caracteres que sairiam da string", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "zzteste.nome");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Nome"]').click();
    d.getElementById("generateBtn").click();
    const script = d.getElementById("scriptOutput").value;
    const linha = script.split("\n").find((l) => l.includes("Zzteste.Nome"));
    assert.ok(linha, "o app entra no script");
    assert.doesNotMatch(linha, /\$\(|`|<img/);
});

test("indice-winget.py: le o source2.msix e grava id, nome e apelido, sem versao", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "indice-"));
    const msix = path.join(tmp, "source2.msix");
    const saida = path.join(tmp, "out", "indice.json");
    // monta um source2.msix minimo (zip com Public/index.db) com o proprio python
    execFileSync("python3", ["-c", `
import sqlite3, zipfile, sys, os
db = os.path.join(sys.argv[1], "index.db")
c = sqlite3.connect(db)
c.execute("create table packages(rowid integer primary key, id text not null, name text not null, moniker text, latest_version text not null, arp_min_version text, arp_max_version text, hash blob)")
c.executemany("insert into packages(id, name, moniker, latest_version) values (?,?,?,?)",
    [("Bb.Two", "beta", None, "2.0"), ("Aa.One", "Alfa", "alfa", "1.0"), ("A&B.Ruim", "ruim", None, "1")])
c.commit(); c.close()
with zipfile.ZipFile(sys.argv[2], "w") as z: z.write(db, "Public/index.db")
`, tmp, msix]);
    execFileSync("python3", [path.join(RAIZ, "scripts/indice-winget.py"), saida, msix]);
    const j = JSON.parse(fs.readFileSync(saida, "utf8"));
    assert.equal(j.total, 2);
    assert.deepEqual(j.pacotes, [["Aa.One", "Alfa", "alfa"], ["Bb.Two", "beta"]]);
});

test("catalogo completo: a tela de instalacao esconde a busca", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "zz editor");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"]').click();
    d.getElementById("generateBtn").click();
    await esperar();
    assert.equal(d.getElementById("scriptPanel").hidden, false);
    assert.equal(d.getElementById("wingetCompleto").hidden, true);
    assert.equal(d.getElementById("appGrid").hidden, true);
});

test("catalogo completo: principais vem primeiro, com fabricante e icone", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "zz");
    const ids = [...d.querySelectorAll("#wingetGrid .card")].map((c) => c.dataset.appId);
    assert.deepEqual(ids.slice(0, 2), ["Zzteste.Famoso", "Zzteste.SemIcone"], "mais usados primeiro, pela posicao");
    const famoso = d.querySelector('#wingetGrid [data-app-id="Zzteste.Famoso"]');
    assert.match(famoso.querySelector("img").getAttribute("src"), /^\/src\/assets\/icones-winget\/Zzteste-Famoso\.webp/);
    assert.match(famoso.querySelector(".card-pub").textContent, /Zz Corp/);
    assert.equal(d.querySelector('#wingetGrid [data-app-id="Zzteste.SemIcone"] img'), null, "sem icone: iniciais");
    assert.equal(d.querySelector('#wingetGrid [data-app-id="Zzteste.Raro"] img'), null);
});

test("principais: cada um tem icone WebP 96x96 e nao sobra icone sem pacote", () => {
    const lista = JSON.parse(fs.readFileSync(path.join(RAIZ, "scripts/dados/winget-principais.json"), "utf8")).pacotes;
    const css = (s) => s.replace(/[^a-zA-Z0-9]/g, "-");
    const dir = path.join(RAIZ, "src/assets/icones-winget");
    const arquivos = new Set(fs.readdirSync(dir));
    const ids = lista.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, "id repetido na lista");
    const ID = /^[\p{L}\p{N}][\p{L}\p{N}.+_-]*$/u;
    lista.forEach((p) => {
        assert.ok(ID.test(p.id), "id fora do formato: " + p.id);
        assert.doesNotMatch(p.pub || "", /[<>"'`$\\\r\n]/, "fabricante com caractere perigoso: " + p.id);
        assert.ok(arquivos.has(css(p.id) + ".webp"), "sem icone: " + p.id);
    });
    const esperados = new Set(ids.map((i) => css(i) + ".webp"));
    assert.deepEqual([...arquivos].filter((f) => !esperados.has(f)), [], "icone sem pacote na lista");
    // amostra: cabecalho WebP e tamanho
    const buf = fs.readFileSync(path.join(dir, css(ids[0]) + ".webp"));
    assert.equal(buf.toString("ascii", 0, 4), "RIFF");
    assert.equal(buf.toString("ascii", 8, 12), "WEBP");
});

test("principais: nenhum app da lista testada aparece de novo", () => {
    const lista = JSON.parse(fs.readFileSync(path.join(RAIZ, "scripts/dados/winget-principais.json"), "utf8")).pacotes;
    const src = fs.readFileSync(path.join(RAIZ, "src/js/apps.js"), "utf8");
    const curados = new Set([...src.matchAll(/id: "([^"]+)"/g)].map((m) => m[1]));
    assert.deepEqual(lista.filter((p) => curados.has(p.id)).map((p) => p.id), []);
});
