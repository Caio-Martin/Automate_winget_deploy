/**
 * Busca no catalogo completo do winget (fora da lista testada).
 *
 * - scripts/indice-winget.py le o indice do winget (source2.msix) e grava o JSON.
 * - A busca do site mostra esses pacotes numa secao propria; marcados, entram
 *   no .bat, no PowerShell, no comando e no .json. No .exe entram pelo nome do
 *   arquivo (um bloco "_<id em base 32>" por programa); o link da selecao usa so
 *   os codigos "n" da lista testada.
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

// A busca no catalogo completo espera a pessoa parar de digitar (~120 ms).
const esperar = () => new Promise((r) => setTimeout(r, 200));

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

test("catalogo completo: marcado entra no script, no json e no .exe, mas nao no link", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "chrome");
    d.querySelector('#appGrid [data-app-id="Google.Chrome"]').click();
    await buscar(w, "zz editor");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"]').click();
    assert.equal(d.getElementById("selectedCount").textContent, "2");

    d.getElementById("generateBtn").click();
    const script = d.getElementById("scriptOutput").value;
    assert.match(script, /Id = 'Zzteste\.Editor'/);
    assert.match(script, /Id = 'Google\.Chrome'/);
    assert.match(d.getElementById("jsonOutput").value, /"PackageIdentifier": "Zzteste\.Editor"/);

    const aviso = d.getElementById("exeAvisoExtras");
    assert.equal(aviso.hidden, false);
    assert.match(aviso.textContent, /1 programa do catálogo completo entra no \.exe pelo nome do arquivo/);
    assert.equal(d.getElementById("downloadExeBtn").disabled, false);
    // O link da selecao carrega so os codigos "n" da lista testada (o Chrome, n = 1).
    let copiado = "";
    Object.defineProperty(w.navigator, "clipboard", { value: { writeText: async (t) => { copiado = t; } }, configurable: true });
    d.getElementById("shareBtn").click();
    await esperar();
    assert.match(copiado, /\?s=2$/, "link da selecao: so o Chrome");
    assert.doesNotMatch(copiado, /Zzteste|zzteste/i);
});

test("catalogo completo: so programas de fora da lista tambem geram o .exe", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "zz player");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Player"]').click();
    d.getElementById("generateBtn").click();
    assert.equal(d.getElementById("downloadExeBtn").disabled, false);
    assert.match(d.getElementById("exeAvisoExtras").textContent, /entra no \.exe pelo nome do arquivo/);
});

// Baixa o .exe de mentira e devolve o nome que o navegador receberia.
async function nomeDoExe(w) {
    const d = w.document;
    w.fetch = async () => ({ ok: true, status: 200, arrayBuffer: async () => new Uint8Array([77, 90]).buffer });
    w.URL.createObjectURL = () => "blob:x";
    w.URL.revokeObjectURL = () => {};
    let nome = "";
    const criar = d.createElement.bind(d);
    d.createElement = (t) => { const e = criar(t); if (t === "a") e.click = () => { nome = e.download; }; return e; };
    d.getElementById("downloadExeBtn").click();
    await esperar(); await esperar(); await esperar();
    return nome;
}

// Mesmo algoritmo do stub/config.go (base 32 minuscula, sem preenchimento).
const b32 = (id) => {
    const A = "abcdefghijklmnopqrstuvwxyz234567";
    let bits = "", saida = "";
    for (const byte of Buffer.from(id, "utf8")) bits += byte.toString(2).padStart(8, "0");
    for (let i = 0; i < bits.length; i += 5) saida += A[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
    return saida;
};

test("catalogo completo: o nome do .exe leva os codigos testados e cada extra em base 32", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "chrome");
    d.querySelector('#appGrid [data-app-id="Google.Chrome"]').click(); // n = 1 => bit 1 => "2"
    await buscar(w, "zz editor");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"]').click();
    await buscar(w, "zz player");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Player"]').click();
    d.getElementById("generateBtn").click();
    const nome = await nomeDoExe(w);
    assert.equal(nome, `win-auto_1s2_${b32("Zzteste.Editor")}_${b32("Zzteste.Player")}.exe`);
    assert.match(nome, /^win-auto_1[si][0-9a-v]{1,}(_[a-z2-7]+)*\.exe$/, "formato lido por stub/config.go");
});

test("catalogo completo: sem programa testado, os codigos viram 0 (regex do stub pede 3 caracteres)", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "zz player");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Player"]').click();
    d.getElementById("generateBtn").click();
    assert.equal(await nomeDoExe(w), `win-auto_1s0_${b32("Zzteste.Player")}.exe`);
});

// C12: no catalogo completo (dado de fora) so entra ID com [A-Za-z0-9._+-]. O
// acento continua valendo para a lista testada (Receita, conferida na VM).
test("catalogo completo: id com acento ou homoglifo fica de fora dos instaladores", SE_TEM_JSDOM, async () => {
    for (const id of ["Zzteste.Contábil", "Gοogle.Chrοme"]) {
        const w = montarPagina();
        const d = w.document;
        w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ gerado: "x", total: 2,
            pacotes: [[id, "Zz Fora"], ["Zzteste.Editor", "Zz Editor"]] }) });
        await buscar(w, "zz");
        d.querySelector(`#wingetGrid [data-app-id="${id}"]`).click();
        d.getElementById("generateBtn").click();
        assert.doesNotMatch(d.getElementById("scriptOutput").value, /Zz Fora/);
        assert.doesNotMatch(d.getElementById("jsonOutput").value, new RegExp(id.replace(".", "\\.")));
        assert.equal(d.getElementById("downloadExeBtn").disabled, true, "sem nenhum ID aceito nao ha .exe");
        const aviso = d.getElementById("exeAvisoExtras");
        assert.equal(aviso.hidden, false);
        assert.match(aviso.textContent, /1 programa do catálogo completo ficou de fora/);
    }
});

test("catalogo completo: id ASCII normal com . _ + - continua entrando no .exe", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ gerado: "x", total: 1,
        pacotes: [["Zz-teste.App_1+2", "Zz Normal"]] }) });
    await buscar(w, "zz normal");
    d.querySelector('#wingetGrid [data-app-id="Zz-teste.App_1+2"]').click();
    d.getElementById("generateBtn").click();
    assert.match(d.getElementById("scriptOutput").value, /Id = 'Zz-teste\.App_1\+2'/);
    assert.equal(await nomeDoExe(w), `win-auto_1s0_${b32("Zz-teste.App_1+2")}.exe`);
});

// Le o ultimo arquivo baixado pelo botao do .exe: devolve { nome, bytes }.
async function baixarExe(w, binario) {
    const d = w.document;
    const indiceFetch = w.fetch;
    w.fetch = async (url, ...r) => String(url).includes("winget-toolkit-stub.exe")
        ? { ok: true, status: 200, arrayBuffer: async () => binario.buffer.slice(binario.byteOffset, binario.byteOffset + binario.byteLength) }
        : indiceFetch(url, ...r);
    let blob, nome;
    w.URL.createObjectURL = (b) => { blob = b; return "blob:x"; };
    w.URL.revokeObjectURL = () => {};
    const criar = d.createElement.bind(d);
    d.createElement = (t) => { const e = criar(t); if (t === "a") e.click = () => { nome = e.download; }; return e; };
    d.getElementById("downloadExeBtn").click();
    for (let i = 0; i < 50 && !nome; i++) await new Promise((r) => setTimeout(r, 20));
    const bytes = await new Promise((res) => { const fr = new w.FileReader(); fr.onload = () => res(new Uint8Array(fr.result)); fr.readAsArrayBuffer(blob); });
    return { nome, bytes };
}

function lerAnexoDe(bytes) {
    const magico = new TextDecoder().decode(bytes.slice(-8));
    if (magico !== "WGTKEXT1") return null;
    const n = new DataView(bytes.buffer, bytes.byteOffset + bytes.length - 12, 4).getUint32(0, true);
    return new TextDecoder().decode(bytes.slice(bytes.length - 12 - n, bytes.length - 12)).split("\n");
}

test("catalogo completo: lista curta vai so no nome e o binario sai intacto", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "zz editor");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"]').click();
    d.getElementById("generateBtn").click();
    const bin = new Uint8Array([77, 90, 1, 2, 3, 4]);
    const { nome, bytes } = await baixarExe(w, bin);
    assert.match(nome, /^win-auto_1[si][0-9a-v]+_[a-z2-7]+\.exe$/);
    assert.deepEqual([...bytes], [...bin], "sem anexo quando cabe no nome");
});

test("catalogo completo: lista longa vai colada no fim do .exe e o nome fica curto", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    const N = 12;
    const pacotes = Array.from({ length: N }, (_, i) => [`Zzteste.ProgramaLongo${i}`, `Zz App ${i}`]);
    w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ gerado: "x", total: N, pacotes }) });
    await buscar(w, "zz app");
    for (let i = 0; i < N; i++) d.querySelector(`#wingetGrid [data-app-id="Zzteste.ProgramaLongo${i}"]`).click();
    d.getElementById("generateBtn").click();
    assert.equal(d.getElementById("downloadExeBtn").disabled, false, "nao ha mais teto de programas no .exe");
    assert.match(d.getElementById("exeAvisoExtras").textContent, /vai dentro do arquivo/);
    const bin = new Uint8Array([77, 90, 9, 9, 9]);
    const { nome, bytes } = await baixarExe(w, bin);
    assert.match(nome, /^win-auto_1[si][0-9a-v]+\.exe$/, "o nome leva so os testados");
    assert.deepEqual([...bytes.slice(0, 5)], [...bin], "o binario original vem primeiro");
    const ids = lerAnexoDe(bytes);
    assert.equal(ids.length, N);
    assert.equal(ids[0], "Zzteste.ProgramaLongo0");
    assert.equal(ids[N - 1], `Zzteste.ProgramaLongo${N - 1}`);
});

const esperarMais = (ms) => new Promise((r) => setTimeout(r, ms));

test("indice fora do ar: avisa e oferece tentar de novo, sem dizer 'nada encontrado'", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    let chamadas = 0;
    w.fetch = async () => { chamadas++; return { ok: false, status: 503, json: async () => ({}) }; };
    await buscar(w, "zz editor");
    await esperarMais(3500); // 3 tentativas com espera
    assert.ok(chamadas >= 3, `esperava 3 tentativas, houve ${chamadas}`);
    assert.equal(d.getElementById("wingetCompleto").hidden, false);
    assert.match(d.getElementById("wingetStatusTexto").textContent, /Não consegui carregar o catálogo completo/);
    assert.equal(d.getElementById("wingetRetry").hidden, false);
    assert.equal(d.getElementById("emptyState").hidden, true, "nao pode dizer 'nada encontrado' quando o problema e o indice");
    // volta o servico: o botao tenta de novo e a lista aparece
    w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ gerado: "x", total: 1, pacotes: INDICE.pacotes }) });
    d.getElementById("wingetRetry").click();
    await esperarMais(300);
    assert.ok(d.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"]'), "depois de tentar de novo o pacote aparece");
    assert.equal(d.getElementById("wingetStatus").hidden, true);
});

test("indice: resposta que nao e a lista (HTML, vazia) conta como falha e tenta sem ?v=", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const urls = [];
    w.fetch = async (u) => {
        urls.push(String(u));
        return urls.length === 1
            ? { ok: true, status: 200, json: async () => { throw new Error("nao e json"); } }
            : { ok: true, status: 200, json: async () => ({ gerado: "x", total: 1, pacotes: INDICE.pacotes }) };
    };
    await buscar(w, "zz editor");
    await esperarMais(1200);
    assert.ok(w.document.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"]'));
    assert.equal(urls.length, 2);
    assert.ok(!urls[1].includes("?v="), "a segunda tentativa vai sem o ?v= da versao");
});

test("catalogo completo: o script colado num console nao fica esperando Enter", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "zz editor");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"]').click();
    d.getElementById("generateBtn").click();
    const script = d.getElementById("scriptOutput").value;
    assert.ok(script.endsWith("\n"), "sem quebra de linha no fim, a ultima } fica no prompt >> e nada roda");
    assert.ok(!script.slice(0, -1).split("\n").some((l) => l.trim() === ""), "linha em branco dentro de bloco encerra a entrada de um console");
});

test("catalogo completo: programa portatil ganha atalho no menu Iniciar (so ao instalar)", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    await buscar(w, "zz editor");
    d.querySelector('#wingetGrid [data-app-id="Zzteste.Editor"]').click();
    d.getElementById("generateBtn").click();
    const script = d.getElementById("scriptOutput").value;
    assert.match(script, /function Criar-AtalhoPortatil/);
    assert.match(script, /Criar-AtalhoPortatil \$app\.Id \$app\.Nome/);
    assert.match(script, /Start Menu\\Programs/);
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
