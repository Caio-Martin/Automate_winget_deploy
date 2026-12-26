/**
 * F1 (noite 26/12): correcoes dos bugs do QA.
 *  1  painel a 320 px com toque (acoes com flex-wrap; Playwright opcional)
 *  2  fabricante com escape sem barra ("u817Eu8BAF...") nunca vai cru para title/h1
 *  3  card CONHECIDO marca o curado; CONHECIDO antigo na selecao mostra ID + selo
 *  5  variantes de idioma viram um card so na busca (ESR/Developer/Nightly aparecem)
 *  7  cartoes de vizinhos e nomes sem quebra nao alargam a pagina
 *  9  README e guia com "Arquivo .bat" e "winget import"
 * 10  anuncio do download por formato
 * 12  nota do .bat sem repetir o que clicar (fica no bloco pos-download)
 * 13  .pyc fora do git
 * 14  concordancia "1 programa ... Ele", "café" nao acha McAfee, variante com 2 notas
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const RAIZ = path.join(__dirname, "..");
const ler = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");
const paginas = require("../scripts/paginas.js");

let JSDOM;
try { ({ JSDOM } = require("jsdom")); } catch { /* sem jsdom: testes de tela pulam */ }
const SE = { skip: !JSDOM && "jsdom nao instalado" };

function abrir(indice, selecao, extras) {
    const { window: w } = new JSDOM(ler("index.html"), { runScripts: "outside-only", url: "http://localhost/", pretendToBeVisual: true });
    w.localStorage.clear();
    if (selecao) w.localStorage.setItem("winget-toolkit-selection", JSON.stringify(selecao));
    if (extras) w.localStorage.setItem("winget-toolkit-extras", JSON.stringify(extras));
    w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.scrollTo = () => {};
    w.URL.createObjectURL = () => "blob:x";
    w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function () {};
    w.fetch = async () => ({ ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(indice)) });
    w.eval(["src/js/apps.js", "src/js/app.js"].map(ler).join("\n;\n"));
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    return w;
}

async function buscar(w, termo) {
    const campo = w.document.getElementById("searchInput");
    campo.value = termo;
    campo.dispatchEvent(new w.Event("input", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));
    return [...w.document.querySelectorAll("#wingetGrid .card-extra")].map((c) => c.dataset.pacote);
}

const selecao = (w) => JSON.parse(w.localStorage.getItem("winget-toolkit-selection") || "[]");

// ===== Bug 13 =================================================================

test("bug 13: nenhum .pyc/__pycache__ versionado e __pycache__/ no .gitignore", () => {
    const arquivos = execFileSync("git", ["ls-files"], { cwd: RAIZ, encoding: "utf8" }).split("\n");
    assert.deepEqual(arquivos.filter((f) => /\.pyc$|__pycache__/.test(f)), []);
    assert.match(ler(".gitignore"), /^__pycache__\/$/m);
});

// ===== Bug 2 ==================================================================

test("bug 2: decodificarFabricante decodifica o escape sem barra ou zera", () => {
    const d = paginas.decodificarFabricante;
    assert.equal(d("u7F51u6613u516Cu53F8"), "网易公司");
    assert.equal(d("u817Eu8BAFu79D1u6280(u6DF1u5733)u6709u9650u516Cu53F8"), "腾讯科技(深圳)有限公司");
    assert.equal(d("Rafau0142 Mikrut"), "Rafał Mikrut");
    assert.equal(d("VxE1clav Jedliu010Dka"), "Václav Jedlička");
    assert.equal(d("Capu2019n Proto"), "Cap'n Proto");
    assert.equal(d("u0041u0042"), "", "so escape (ASCII) zera");
    assert.equal(d("uD83DuDE00"), "", "surrogate solto zera");
    for (const ok of ["DucFabulous", "Bluebeam, Inc.", "Youda008", "Mozilla", "Igor Pavlov", ""]) assert.equal(d(ok), ok);
});

test("bug 2: fabricante so com escape nunca vira diferencial cru", () => {
    const dif = paginas.diferenciais([
        { id: "Octopus.Deploy", name: "Octopus", pub: "Octopus Deploy" },
        { id: "Zz.Octopus", name: "Octopus", pub: "u6DF1u5733u6570u9614" },
    ]);
    for (const v of dif.values()) assert.doesNotMatch(v, /u[0-9A-Fa-f]{4}/);
    assert.equal(dif.get("Zz.Octopus"), " (Zz.Octopus)");
});

test("bug 2: paginas geradas com pub cru dos principais saem sem uXXXX no title/h1", () => {
    const SITE = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-f1-"));
    try {
        fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(SITE, "index.html"));
        fs.mkdirSync(path.join(SITE, "src/dados"), { recursive: true });
        const princ = JSON.parse(ler("scripts/dados/winget-principais.json")).pacotes;
        // pub vazio na linha do indice: o paginas.js cai para o pub cru do principais.json
        const pacotes = princ.map((p, i) => [p.id, p.id === "NetEase.CloudMusic" ? "Octopus" : `Nome ${p.id}`, "", "", i + 1, 1]);
        pacotes.push(["Zz.Octopus", "Octopus", "", "", 1, 1]);
        fs.writeFileSync(path.join(SITE, "src/dados/winget-indice.json"), JSON.stringify({ pacotes }));
        require("../scripts/seo.js").aplicar(SITE, "2026-12-26", RAIZ);
        const comEscape = princ.filter((p) => /u[0-9A-F]{4}/.test(p.pub || "")).map((p) => p.id);
        assert.ok(comEscape.length > 100, `${comEscape.length} principais com escape`);
        for (const id of comEscape) {
            const arq = path.join(SITE, paginas.enderecoWinget(id), "index.html");
            if (!fs.existsSync(arq)) continue;
            const h = fs.readFileSync(arq, "utf8");
            const titulo = h.match(/<title>([^<]*)<\/title>/)[1];
            const h1 = h.match(/<h1>([^<]*)<\/h1>/)[1];
            const pub = (h.match(/<p class="app-pub">([^<]*)<\/p>/) || ["", ""])[1];
            for (const t of [titulo, h1, pub]) assert.doesNotMatch(t, /(u[0-9A-F]{4}){2,}|^u[0-9A-F]{4}/, `${id}: ${t}`);
        }
        const h = fs.readFileSync(path.join(SITE, paginas.enderecoWinget("NetEase.CloudMusic"), "index.html"), "utf8");
        assert.match(h, /<p class="app-pub">网易公司<\/p>/);
    } finally {
        fs.rmSync(SITE, { recursive: true, force: true });
    }
});

// ===== Bug 3 ==================================================================

const INDICE_SPOTIFY = { pacotes: [["Spotify.Spotify", "Spotify", "", "Spotify AB", 24, 1], ["Zz.SpotifyCli", "Spotify Zz", "", "Zz", 0, 0]] };

test("bug 3: clicar no card CONHECIDO marca o curado, nao o pacote", SE, async () => {
    const w = abrir(INDICE_SPOTIFY);
    await buscar(w, "spotify");
    const card = w.document.querySelector('#wingetGrid [data-pacote="Spotify.Spotify"]');
    assert.ok(card);
    assert.equal(card.dataset.appId, "9NCBCSZSJRSB", "o estado do card e o do curado");
    card.click();
    assert.deepEqual(selecao(w).sort(), ["9NCBCSZSJRSB"]);
    assert.ok(card.classList.contains("selected"));
    card.click();
    assert.deepEqual(selecao(w), [], "segundo clique desmarca o curado");
});

test("bug 3: o circulo (.sel-check) do CONHECIDO tambem marca o curado", SE, async () => {
    const w = abrir(INDICE_SPOTIFY);
    await buscar(w, "spotify");
    const btn = w.document.querySelector('#wingetGrid [data-pacote="Spotify.Spotify"] .sel-check');
    assert.match(btn.getAttribute("aria-label"), /Spotify da lista testada/);
    btn.click();
    assert.deepEqual(selecao(w), ["9NCBCSZSJRSB"]);
    assert.equal(btn.getAttribute("aria-pressed"), "true");
    // O outro (nao conhecido) segue marcando ele mesmo.
    w.document.querySelector('#wingetGrid [data-pacote="Zz.SpotifyCli"] .sel-check').click();
    assert.ok(selecao(w).includes("Zz.SpotifyCli"));
});

test("bug 3: CONHECIDO de selecao antiga: clique troca pelo curado; painel mostra ID e 'nao testado'", SE, async () => {
    const extras = [["Spotify.Spotify", "Spotify", "", "Spotify AB", 24, 1]];
    const w = abrir(INDICE_SPOTIFY, ["Spotify.Spotify", "7zip.7zip"], extras);
    w.document.getElementById("generateBtn")?.click();
    await new Promise((r) => setTimeout(r, 50));
    const itens = [...w.document.querySelectorAll("#selApps .sel-app")];
    const item = itens.find((c) => c.querySelector("code")?.textContent === "Spotify.Spotify");
    assert.ok(item, "painel sem o ID do conhecido: " + itens.map((c) => c.textContent.trim()).join(" | "));
    assert.match(item.querySelector(".selo-nao-testado").textContent, /não testado/);
    const outro = itens.find((c) => !c.querySelector(".selo-nao-testado"));
    assert.ok(outro, "curado ganhou selo");
    // Clicar no card dele na busca troca o pacote pelo curado.
    const w2 = abrir(INDICE_SPOTIFY, ["Spotify.Spotify"], extras);
    await buscar(w2, "spotify");
    w2.document.querySelector('#wingetGrid [data-pacote="Spotify.Spotify"]').click();
    assert.deepEqual(selecao(w2), ["9NCBCSZSJRSB"]);
});

// ===== Bug 5 e 14 (busca) =====================================================

const IDIOMAS = ["ach", "af", "ar", "de", "es-AR", "fr", "ja", "ko", "nl", "pl", "ru", "sv-SE", "tr", "uk", "zh-CN", "zh-TW",
    "it", "fi", "da", "cs", "el", "he", "hu", "id", "nb-NO", "pt-PT", "ro", "sk", "sl", "th", "vi", "en-GB"];
const INDICE_FIREFOX = { pacotes: [
    ["Mozilla.Firefox", "Mozilla Firefox", "firefox", "Mozilla", 3, 1],
    ...IDIOMAS.map((l, i) => [`Mozilla.Firefox.${l}`, `Mozilla Firefox (${l})`, "firefox", "Mozilla", 100 + i, 1]),
    ["Mozilla.Firefox.ESR", "Mozilla Firefox ESR", "", "Mozilla", 400, 1],
    ...IDIOMAS.map((l, i) => [`Mozilla.Firefox.ESR.${l}`, `Mozilla Firefox ESR (${l})`, "firefox-esr", "Mozilla", 500 + i, 1]),
    ["Mozilla.Firefox.DeveloperEdition", "Firefox Developer Edition", "", "Mozilla", 900, 1],
    ["Mozilla.Firefox.Nightly.MSIX", "Firefox Nightly", "", "Mozilla", 950, 1],
    ["McAfee.MCPR", "McAfee Consumer Product Removal", "", "McAfee", 0, 0],
    ["Zz.CafeTool", "Café Tool", "", "Zz", 0, 0],
] };

test("bug 5: 'firefox' mostra ESR, Developer Edition e Nightly; variantes de idioma viram um card so", SE, async () => {
    const w = abrir(INDICE_FIREFOX);
    const ids = await buscar(w, "firefox");
    for (const id of ["Mozilla.Firefox", "Mozilla.Firefox.ESR", "Mozilla.Firefox.DeveloperEdition", "Mozilla.Firefox.Nightly.MSIX"]) {
        assert.ok(ids.includes(id), `${id} fora: ${ids.join(" ")}`);
    }
    assert.deepEqual(ids.filter((id) => /\.(ko|de|ESR\.de)$/.test(id)), []);
    assert.ok(ids.length < 10, ids.join(" "));
    // Quem digita o ID exato ainda acha a variante.
    assert.deepEqual(await buscar(w, "mozilla.firefox.ko"), ["Mozilla.Firefox.ko"]);
});

test("bug 14: 'café' nao acha McAfee; 'cafe' sem acento continua achando por 'contem'", SE, async () => {
    const w = abrir(INDICE_FIREFOX);
    const comAcento = await buscar(w, "café");
    assert.ok(comAcento.includes("Zz.CafeTool"), comAcento.join(" "));
    assert.ok(!comAcento.includes("McAfee.MCPR"), comAcento.join(" "));
    const semAcento = await buscar(w, "cafe");
    assert.ok(semAcento.includes("Zz.CafeTool") && semAcento.includes("McAfee.MCPR"), semAcento.join(" "));
});

test("bug 14: aviso com 1 programa do catalogo completo concorda no singular", SE, async () => {
    const extras = [["Zz.SpotifyCli", "Spotify Zz", "", "Zz", 0, 0]];
    const w = abrir(INDICE_SPOTIFY, ["Zz.SpotifyCli", "7zip.7zip"], extras);
    w.document.getElementById("generateBtn")?.click();
    await new Promise((r) => setTimeout(r, 50));
    const aviso = w.document.getElementById("exeAvisoExtras").textContent;
    assert.match(aviso, /1 programa do catálogo completo entra/);
    assert.match(aviso, /Ele não passou pelos nossos testes/);
    assert.doesNotMatch(aviso, /Eles/);
});

// ===== Bug 10 =================================================================

test("bug 10: anuncio do download muda com o formato", SE, async () => {
    const w = abrir(INDICE_SPOTIFY, ["7zip.7zip"]);
    w.document.getElementById("generateBtn")?.click();
    await new Promise((r) => setTimeout(r, 50));
    const ouvido = () => w.document.getElementById("anuncio").textContent;
    w.document.getElementById("downloadPs1Btn").click();
    assert.match(ouvido(), /Executar com o PowerShell/);
    assert.doesNotMatch(ouvido(), /clique em Executar\./);
    w.document.getElementById("downloadJsonBtn").click();
    assert.match(ouvido(), /não é executado/);
    assert.match(ouvido(), /winget import/);
    w.document.getElementById("downloadBtn").click();
    assert.match(ouvido(), /Se o Windows perguntar, clique em Executar\./);
});

// ===== Bug 12 =================================================================

test("bug 12: aba .bat diz o aviso uma vez; o que clicar fica no bloco pos-download", () => {
    const html = ler("index.html");
    const pane = html.slice(html.indexOf('data-pane="bat"'), html.indexOf('data-pane="ps1"'));
    assert.match(pane, /O fornecedor não pôde ser\s+verificado/);
    assert.doesNotMatch(pane, /Clique em <strong>Executar<\/strong>/);
    assert.match(ler("src/js/app.js"), /bat: \(nome\) => \[[\s\S]*?\["strong", "Executar"\]/);
});

// ===== Bug 9 ==================================================================

test("bug 9: README e guia usam os termos do site", () => {
    for (const arq of ["README.md", "docs/guia-de-uso.md"]) {
        const t = ler(arq);
        assert.doesNotMatch(t, /Batch|Winget Import/, arq);
        assert.match(t, /Arquivo `\.bat`/, arq);
        assert.match(t, /winget import/, arq);
    }
});

// ===== Bugs 1, 7 e 14 (CSS) ===================================================

test("bugs 1/7/14: CSS quebra as acoes do painel e os nomes longos", () => {
    const css = ler("src/css/style.css");
    assert.match(css, /\.sel-apps-acoes \{[^}]*flex-wrap: wrap/);
    assert.match(css, /\.sel-apps-head \{[^}]*flex-wrap: wrap/);
    assert.match(css, /\.app-vizinhos li,\s*\.app-vizinhos a \{ min-width: 0; \}/);
    assert.match(css, /\.app-vizinhos a > span:last-child \{[^}]*overflow-wrap: anywhere/);
    assert.match(css, /\.app-hero-info h1,[\s\S]*?overflow-wrap: anywhere/);
});

const PW = process.env.WGTK_PLAYWRIGHT_PY;
test("bug 1 (Playwright): painel cabe a 320/360/390 px com toque e com mouse", { skip: PW ? false : "sem WGTK_PLAYWRIGHT_PY" }, () => {
    const r = spawnSync(PW, [path.join(__dirname, "navegador", "overflow_toque.py")], { encoding: "utf8", timeout: 120000 });
    assert.equal(r.status, 0, r.stdout + r.stderr);
});

// ===== Bug 14: variante de idioma com 2 notas =================================

test("bug 14: variante de idioma CONHECIDA junta 'nao testado' e o idioma numa nota so", () => {
    const SITE = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-f1v-"));
    try {
        fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(SITE, "index.html"));
        fs.mkdirSync(path.join(SITE, "src/dados"), { recursive: true });
        const princ = JSON.parse(ler("scripts/dados/winget-principais.json")).pacotes;
        fs.writeFileSync(path.join(SITE, "src/dados/winget-indice.json"),
            JSON.stringify({ pacotes: princ.map((p, i) => [p.id, `Nome ${p.id}`, "", p.pub, i + 1, 1]) }));
        require("../scripts/seo.js").aplicar(SITE, "2026-12-26", RAIZ);
        const h = fs.readFileSync(path.join(SITE, paginas.enderecoWinget("Mozilla.Firefox.ko"), "index.html"), "utf8");
        const hero = h.slice(h.indexOf('class="app-hero-info"'), h.indexOf('class="app-hero-acoes"'));
        const notas = hero.match(/<p class="app-desc[^"]*">/g) || [];
        assert.equal(notas.length, 2, hero);
        assert.match(hero, /não está na nossa lista testada[^<]*<\/p>|lista testada: o instalador mostra no fim se ele instalou\. Versão em outro idioma/);
        assert.match(hero, /Use a versão testada/);
    } finally {
        fs.rmSync(SITE, { recursive: true, force: true });
    }
});
