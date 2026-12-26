/**
 * X8 (noite 26/12): pacotes na busca (nome, slug e sinonimos do pacote, sem
 * acento/caixa, num bloco "Pacotes" acima dos programas) e relevancia por
 * palavra inteira / trecho do ID (. - _ e CamelCase) acima de "contem".
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

let JSDOM;
try {
    ({ JSDOM } = require("jsdom"));
} catch {
    test("busca de pacotes: jsdom nao instalado — rode `npm install`", { skip: true }, () => {});
}
const SE_TEM_JSDOM = { skip: !JSDOM };
const RAIZ = path.join(__dirname, "..");
const SELECAO = "winget-toolkit-selection";
const EXTRAS = "winget-toolkit-extras";

// [id, nome, apelido, fabricante, posicao, icone]
const INDICE = {
    gerado: "2026-12-26",
    total: 5,
    pacotes: [
        ["Zzteste.GoodNotes", "GoodNotes Zz", "", "Zz Corp", 2, 1],
        ["MongoDB.Shell", "MongoDB Shell", "mongosh", "MongoDB", 5, 1],
        ["GoLang.Go", "Go Programming Language", "golang", "Google", 20, 1],
        ["AMD.RyzenMaster", "AMD Ryzen Master", "", "AMD", 0, 0],
        ["Zzteste.CamdenTool", "Camden Tool", "", "Zz", 1, 1],
    ],
};

function montarPagina({ selecao, extras } = {}) {
    const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
    const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/", pretendToBeVisual: true });
    const { window } = dom;
    window.localStorage.clear();
    if (selecao) window.localStorage.setItem(SELECAO, JSON.stringify(selecao));
    if (extras) window.localStorage.setItem(EXTRAS, JSON.stringify(extras));
    window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {},
                                 addListener() {}, removeListener() {} });
    window.scrollTo = () => {};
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

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function digitar(w, termo) {
    const campo = w.document.getElementById("searchInput");
    campo.value = termo;
    campo.dispatchEvent(new w.Event("input", { bubbles: true }));
}

const curados = (w) => [...w.document.querySelectorAll("#appGrid .card")].map((c) => c.dataset.appId);
const extrasNaTela = (w) => [...w.document.querySelectorAll("#wingetGrid .card")].map((c) => c.dataset.appId);
const contador = (w) => w.document.getElementById("selectedCount").textContent;


const pacotesNaBusca = (w) => {
    const bloco = w.document.getElementById("buscaPacotes");
    if (!bloco || bloco.hidden) return [];
    return [...bloco.querySelectorAll(".pack-card")].map((c) => c.dataset.pack);
};

// ===== Pacotes na busca =====================================================

test("busca: 'familia' (com ou sem acento) mostra o pacote PC da familia", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    for (const t of ["familia", "família", "FAMILIA", "pc da familia", "casa"]) {
        digitar(w, t);
        assert.deepEqual(pacotesNaBusca(w), ["family"], `"${t}"`);
    }
    // o bloco vem antes da grade de programas
    const bloco = w.document.getElementById("buscaPacotes");
    assert.ok(bloco.compareDocumentPosition(w.document.getElementById("appGrid")) & w.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.equal(bloco.querySelector("h2").textContent, "Pacotes");
    assert.ok(w.document.getElementById("emptyState").hidden, "com pacote achado nao pode dizer Nada encontrado");
});

test("busca: estudante/escola/faculdade mostram o pacote Estudante", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    for (const t of ["estudante", "escola", "Faculdade", "estud"]) {
        digitar(w, t);
        assert.deepEqual(pacotesNaBusca(w), ["student"], `"${t}"`);
    }
});

test("busca: jogos/games/gamer mostram o pacote Jogos", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    for (const t of ["jogos", "games", "gamer", "Jogo"]) {
        digitar(w, t);
        assert.ok(pacotesNaBusca(w).includes("gaming"), `"${t}" -> ${pacotesNaBusca(w)}`);
    }
});

test("busca: tecnico/cliente/formatacao e dev/programacao achando o pacote certo", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    for (const t of ["tecnico", "técnico", "cliente", "formatação"]) {
        digitar(w, t);
        assert.ok(pacotesNaBusca(w).includes("client-format"), `"${t}" -> ${pacotesNaBusca(w)}`);
    }
    for (const t of ["dev", "programação"]) {
        digitar(w, t);
        assert.ok(pacotesNaBusca(w).includes("dev-essentials"), `"${t}" -> ${pacotesNaBusca(w)}`);
    }
});

test("busca: nome de programa nao mostra bloco de pacotes; sair da busca esconde", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    digitar(w, "familia");
    assert.deepEqual(pacotesNaBusca(w), ["family"]);
    for (const t of ["chrome", "vscode", "7zip", "c", ""]) {
        digitar(w, t);
        assert.deepEqual(pacotesNaBusca(w), [], `"${t}"`);
    }
});

test("busca: clicar no cartao do pacote abre o pacote e limpa a busca", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    digitar(w, "jogos");
    const card = w.document.querySelector('#buscaPacotes .pack-card[data-pack="gaming"]');
    card.click();
    assert.ok(!w.document.getElementById("packDetail").hidden, "pacote nao abriu");
    assert.equal(w.document.getElementById("searchInput").value, "");
    assert.ok(w.document.getElementById("buscaPacotes").hidden);
    assert.equal(w.location.pathname, "/pacotes/jogos/");
});

// ===== Relevancia por palavra e trecho do ID ================================

test("busca: 'amd' nao acha o Telegram (amd no meio de TelegramDesktop)", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    digitar(w, "amd");
    assert.ok(!curados(w).includes("Telegram.TelegramDesktop"), `curados: ${curados(w)}`);
    await esperar(250);
    const r = extrasNaTela(w);
    assert.equal(r[0], "AMD.RyzenMaster", `ordem: ${r}`);
    assert.ok(r.indexOf("Zzteste.CamdenTool") > 0, "amd no meio do nome (Camden), mesmo popular, vem depois");
});

test("busca: 'go' traz GoLang.Go antes de quem so comeca com go ou contem go", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    digitar(w, "go");
    await esperar(250);
    const r = extrasNaTela(w);
    assert.equal(r[0], "GoLang.Go", `ordem: ${r}`);
    assert.ok(r.indexOf("Zzteste.GoodNotes") > 0);
    // curados: "go" so no meio de uma palavra da descricao (\"jogos\") nao entra
    const ids = curados(w);
    assert.ok(!ids.includes("Valve.Steam"), `Steam (\"jogos\" na descricao) entrou: ${ids}`);
    assert.ok(ids.includes("Google.Chrome"), "Google Chrome (palavra que comeca com go) sumiu");
});

test("busca: trecho do ID por CamelCase e ponto ainda acha (telegram, desktop)", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    digitar(w, "desktop");
    assert.ok(curados(w).includes("Telegram.TelegramDesktop"), `curados: ${curados(w)}`);
    digitar(w, "vs code");
    assert.equal(curados(w)[0], "Microsoft.VisualStudioCode");
    digitar(w, "obs");
    assert.equal(curados(w)[0], "OBSProject.OBSStudio");
});
