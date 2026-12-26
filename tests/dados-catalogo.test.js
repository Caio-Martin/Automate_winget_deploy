/**
 * Dados do catalogo (noite de melhorias 26/12, X3):
 * - CONHECIDOS: pacotes do winget que duplicam ou falham ao lado de um curado
 *   apontam para um curado que existe; busca mostra "Use a versao testada" e a
 *   pagina /winget/<id>/ linka a /apps/<slug>/;
 * - variantes so de idioma (Firefox, Thunderbird...) com canonical para a
 *   pagina principal da familia e fora do sitemap;
 * - robots sem /src/dados/ e "Gerar instalador" com nofollow;
 * - pacotes novos so com apps testados, Jogos cedo na home;
 * - categorias e descricoes sem repeticao.
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const ler = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");
const paginas = require("../scripts/paginas.js");
const CAT = paginas.carregarCatalogo(path.join(RAIZ, "src/js/apps.js"));
const { APPS, PACKS, CONHECIDOS, conhecidoDe } = CAT;
const PRINCIPAIS = JSON.parse(ler("scripts/dados/winget-principais.json")).pacotes;
const app = (id) => APPS.find((a) => a.id === id);

let JSDOM;
try { ({ JSDOM } = require("jsdom")); } catch { /* sem jsdom: o teste de tela pula */ }

// ===== CONHECIDOS ===========================================================

test("conhecidos: todos apontam para um curado existente e nao sao curados", () => {
    assert.ok(CONHECIDOS.length >= 8);
    const vistos = new Set();
    for (const c of CONHECIDOS) {
        assert.ok(app(c.testado), `${c.pacote}: testado ${c.testado} nao esta em APPS`);
        assert.ok(!APPS.some((a) => a.id.toLowerCase() === c.pacote.toLowerCase()), `${c.pacote} ja e curado`);
        assert.ok(!vistos.has(c.pacote.toLowerCase()), `${c.pacote} repetido`);
        vistos.add(c.pacote.toLowerCase());
        assert.ok(c.motivo && c.motivo.length <= 120 && !/\.$/.test(c.motivo), `${c.pacote}: motivo`);
        assert.equal(conhecidoDe(c.pacote).testado.id, c.testado, c.pacote);
    }
    // Chave "pacote", nunca "id": o arquivo inteiro e lido como lista testada.
    const ids = new Set([...ler("src/js/apps.js").matchAll(/id: "([^"]+)"/g)].map((m) => m[1]));
    for (const c of CONHECIDOS) assert.ok(!ids.has(c.pacote), `${c.pacote} viraria curado nos testes`);
});

test("conhecidos: casos do levantamento (Spotify, Chrome EXE, Firefox e idiomas, GIMP)", () => {
    assert.equal(conhecidoDe("Spotify.Spotify").testado.id, "9NCBCSZSJRSB");
    assert.match(conhecidoDe("Spotify.Spotify").motivo, /administrador/);
    assert.equal(conhecidoDe("Google.Chrome.EXE").testado.id, "Google.Chrome");
    for (const id of ["Mozilla.Firefox", "Mozilla.Firefox.ko", "Mozilla.Firefox.es-AR", "Mozilla.Firefox.ca-valencia", "mozilla.firefox.pt-PT"]) {
        assert.equal((conhecidoDe(id) || {}).testado?.id, "Mozilla.Firefox.pt-BR", id);
    }
    assert.equal(conhecidoDe("GIMP.GIMP.3").testado.id, "GIMP.GIMP");
    // Canal ou produto diferente nao e duplicata; curado nao e conhecido de si mesmo.
    for (const id of ["Mozilla.Firefox.ESR", "Mozilla.Firefox.DeveloperEdition", "Mozilla.Firefox.DeveloperEdition.ko",
        "Mozilla.Firefox.Beta.MSIX", "Mozilla.Firefox.pt-BR", "Google.Chrome", "Google.Chrome.Beta", "Spotify.Spotify.Beta", "Zz.Nada"]) {
        assert.equal(conhecidoDe(id), null, id);
    }
});

test("conhecidos: os que tem pagina /winget/ estao entre os principais", () => {
    const principais = new Set(PRINCIPAIS.map((p) => p.id));
    for (const id of ["Spotify.Spotify", "Google.Chrome.EXE", "Mozilla.Firefox", "GIMP.GIMP.2", "GIMP.GIMP.3", "Foxit.FoxitReader.Inno", "Microsoft.Teams.Classic"]) {
        assert.ok(principais.has(id), id);
    }
});

// ===== Paginas geradas (indice falso com os IDs reais dos principais) =========

let SITE = null;
test.before(() => {
    SITE = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-x3-"));
    fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(SITE, "index.html"));
    fs.mkdirSync(path.join(SITE, "src/dados"), { recursive: true });
    const pacotes = PRINCIPAIS.map((p, i) => [p.id, `Nome ${p.id}`, "", p.pub, i + 1, 1]);
    fs.writeFileSync(path.join(SITE, "src/dados/winget-indice.json"), JSON.stringify({ pacotes }));
    require("../scripts/seo.js").aplicar(SITE, "2026-12-26", RAIZ);
});
test.after(() => { if (SITE) fs.rmSync(SITE, { recursive: true, force: true }); });

const pagina = (id) => fs.readFileSync(path.join(SITE, paginas.enderecoWinget(id), "index.html"), "utf8");
const canonical = (h) => h.match(/<link rel="canonical" href="([^"]+)"/)[1];
const sitemapWinget = () => fs.readdirSync(SITE).filter((f) => /^sitemap-winget-\d+\.xml$/.test(f))
    .map((f) => fs.readFileSync(path.join(SITE, f), "utf8")).join("\n");

test("paginas /winget/ conhecidas: aviso 'Use a versao testada' com link para /apps/", () => {
    for (const [id, slug] of [["Spotify.Spotify", "/apps/spotify/"], ["Google.Chrome.EXE", "/apps/google-chrome/"],
        ["Mozilla.Firefox", "/apps/mozilla-firefox/"], ["GIMP.GIMP.2", "/apps/gimp/"], ["Mozilla.Firefox.ko", "/apps/mozilla-firefox/"]]) {
        const h = pagina(id);
        assert.match(h, new RegExp(`<strong>Use a versão testada:</strong> <a class="link-forte" href="${slug}">`), id);
    }
    // Pagina de pacote que nao e conhecido nao ganha o aviso.
    assert.doesNotMatch(pagina("Google.Chrome.Beta"), /Use a versão testada/);
});

test("variantes de idioma: canonical para a principal da familia, link e fora do sitemap", () => {
    const sm = sitemapWinget();
    const variantes = { "Mozilla.Firefox.ko": "Mozilla.Firefox", "Mozilla.Firefox.es-AR": "Mozilla.Firefox",
        "Mozilla.Firefox.ESR.de": "Mozilla.Firefox.ESR", "Mozilla.Firefox.DeveloperEdition.fr": "Mozilla.Firefox.DeveloperEdition",
        "Mozilla.Thunderbird.pt-BR": "Mozilla.Thunderbird" };
    for (const [id, base] of Object.entries(variantes)) {
        const h = pagina(id);
        const alvo = `https://winget.caiomartin.dev${paginas.enderecoWinget(base)}`;
        assert.equal(canonical(h), alvo, id);
        assert.match(h, new RegExp(`<meta property="og:url" content="${alvo}" />`), id);
        assert.match(h, new RegExp(`Página principal: <a class="link-forte" href="${paginas.enderecoWinget(base)}">`), id);
        assert.ok(!sm.includes(`<loc>https://winget.caiomartin.dev${paginas.enderecoWinget(id)}</loc>`), `${id} no sitemap`);
    }
    // A principal e os canais (ESR, Developer Edition) continuam com pagina propria e no sitemap.
    for (const id of ["Mozilla.Firefox", "Mozilla.Firefox.ESR", "Mozilla.Firefox.DeveloperEdition", "Mozilla.Thunderbird"]) {
        assert.equal(canonical(pagina(id)), `https://winget.caiomartin.dev${paginas.enderecoWinget(id)}`, id);
        assert.ok(sm.includes(`<loc>https://winget.caiomartin.dev${paginas.enderecoWinget(id)}</loc>`), id);
    }
    // Sufixo minusculo solto, sem familia de idiomas, fica como esta.
    for (const id of ["fstubner.netscli.gui", "xpra-org.xpra.lts"]) {
        if (!fs.existsSync(path.join(SITE, paginas.enderecoWinget(id)))) continue;
        assert.equal(canonical(pagina(id)), `https://winget.caiomartin.dev${paginas.enderecoWinget(id)}`, id);
    }
    // Medida de 26/12: 431 variantes (Firefox 99, ESR 102, Developer Edition 100, Thunderbird 65 + ESR 65).
    const dirW = path.join(SITE, "winget");
    const fora = fs.readdirSync(dirW).filter((f) => f !== "index.html")
        .filter((f) => !canonical(fs.readFileSync(path.join(dirW, f, "index.html"), "utf8")).endsWith(`/winget/${f}/`));
    assert.ok(fora.length >= 400 && fora.length <= 600, `${fora.length} variantes com canonical`);
    assert.ok(fora.every((f) => /^mozilla\.(firefox|thunderbird)\./.test(f)), fora.filter((f) => !/^mozilla\./.test(f)).join(" "));
});

test("S19: 'Gerar instalador' (?instalar=1) com rel=nofollow nas paginas geradas", () => {
    for (const u of ["/apps/google-chrome/", "/apps/spotify/", paginas.enderecoWinget("Mozilla.Firefox")]) {
        const h = fs.readFileSync(path.join(SITE, u, "index.html"), "utf8");
        const links = h.match(/<a [^>]*href="\/\?instalar=1"[^>]*>/g) || [];
        assert.ok(links.length >= 1, u);
        for (const l of links) assert.match(l, /rel="nofollow"/, u);
    }
});

test("S17: robots tira /src/dados/ (indice da busca) sem bloquear CSS/JS", () => {
    const r = ler("robots.txt");
    assert.match(r, /^Disallow: \/src\/dados\/$/m);
    assert.match(r, /^Disallow: \/src\/assets\/bin\/$/m);
    // Nenhuma pagina gerada carrega nada de /src/dados/ (so a busca do app.js).
    for (const u of ["/apps/gimp/", paginas.enderecoWinget("Spotify.Spotify"), "/guias/"]) {
        assert.doesNotMatch(fs.readFileSync(path.join(SITE, u, "index.html"), "utf8"), /\/src\/dados\//, u);
    }
});

// ===== Busca: card do catalogo completo ======================================

test("busca: card conhecido mostra 'Use a versao testada' e marca o curado", { skip: !JSDOM }, async () => {
    const html = ler("index.html");
    const { window: w } = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/", pretendToBeVisual: true });
    w.localStorage.clear();
    w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.scrollTo = () => {};
    const indice = { pacotes: [["Spotify.Spotify", "Spotify", "", "Spotify AB", 24, 1], ["Zz.SpotifyCli", "Spotify Zz", "", "Zz", 0, 0]] };
    w.fetch = async () => ({ ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(indice)) });
    w.eval(["src/js/apps.js", "src/js/app.js"].map(ler).join("\n;\n"));
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    const campo = w.document.getElementById("searchInput");
    campo.value = "spotify";
    campo.dispatchEvent(new w.Event("input", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 300));
    const card = w.document.querySelector('#wingetGrid [data-pacote="Spotify.Spotify"]');
    assert.ok(card, "Spotify.Spotify nao apareceu no catalogo completo");
    const link = card.querySelector("[data-usar-testada]");
    assert.ok(link, "sem o caminho para a versao testada");
    assert.match(card.querySelector(".card-desc").textContent, /Use a versão testada: Spotify/);
    assert.equal(link.getAttribute("href"), "/apps/spotify/");
    assert.equal(link.dataset.usarTestada, "9NCBCSZSJRSB");
    // O outro (nao conhecido) segue com a descricao normal.
    const outro = w.document.querySelector('#wingetGrid [data-app-id="Zz.SpotifyCli"]');
    assert.ok(outro && !outro.querySelector("[data-usar-testada]"));
    // F1 (bug 3 do QA): o clique no card marca o curado, como o link.
    card.click();
    let sel = JSON.parse(w.localStorage.getItem("winget-toolkit-selection"));
    assert.ok(sel.includes("9NCBCSZSJRSB"), "curado nao foi marcado pelo card");
    assert.ok(!sel.includes("Spotify.Spotify"), "card conhecido marcou o pacote");
    card.click();
    link.click();
    sel = JSON.parse(w.localStorage.getItem("winget-toolkit-selection"));
    assert.ok(sel.includes("9NCBCSZSJRSB"), "curado nao foi marcado");
    assert.ok(!sel.includes("Spotify.Spotify"), "extra continuou marcado");
});

// ===== Pacotes ===============================================================

test("pacotes novos: so apps testados, slugs novos e ordem da home com Jogos cedo", () => {
    const novos = { "pc-da-familia": 9, estudante: 9, "formatacao-de-cliente": 9 };
    for (const [slug, n] of Object.entries(novos)) {
        const p = PACKS.find((x) => x.slug === slug);
        assert.ok(p, slug);
        assert.equal(p.apps.length, n, slug);
        for (const id of p.apps) assert.ok(app(id), `${slug}: ${id} nao esta na lista testada`);
        assert.ok(p.desc.length >= 40 && p.desc.length <= 160, `${slug}: desc`);
    }
    const ordem = PACKS.map((p) => p.slug);
    assert.deepEqual(ordem.slice(0, 5), ["essencial-do-windows", "jogos", "trabalho-e-escritorio", "pc-da-familia", "estudante"]);
    assert.equal(new Set(PACKS.map((p) => p.key)).size, PACKS.length);
    assert.equal(new Set(ordem).size, PACKS.length);
    const pack = (s) => PACKS.find((p) => p.slug === s).apps;
    // Formatacao de cliente: Java livre para uso comercial; o Essencial do Windows fica como o Caio decidiu.
    assert.ok(pack("formatacao-de-cliente").includes("EclipseAdoptium.Temurin.8.JRE"));
    assert.ok(!pack("formatacao-de-cliente").includes("Oracle.JavaRuntimeEnvironment"));
    assert.ok(pack("essencial-do-windows").includes("Oracle.JavaRuntimeEnvironment"));
});

// ===== Categorias e descricoes ================================================

test("dados: assistentes de IA fora de Desenvolvimento e descricoes sem repetir", () => {
    for (const id of ["Anthropic.Claude", "OpenAI.ChatGPT"]) assert.equal(app(id).category, "utilities", id);
    for (const id of ["OpenAI.Codex", "Google.Antigravity"]) assert.equal(app(id).category, "dev", id);
    const descs = new Map();
    for (const a of APPS) {
        assert.ok(!descs.has(a.desc), `"${a.desc}" em ${descs.get(a.desc)} e ${a.id}`);
        descs.set(a.desc, a.id);
    }
});
