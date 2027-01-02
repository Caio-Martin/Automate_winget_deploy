/**
 * SEO das paginas geradas (scripts/paginas.js + scripts/seo.js): titulos unicos e
 * curtos, descriptions sem miolo repetido, Open Graph/Twitter completos, links
 * entre curados e /winget/, sitemap em partes e JSON-LD sem dado inventado.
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
const seo = require("../scripts/seo.js");
const PRINCIPAIS = JSON.parse(ler("scripts/dados/winget-principais.json")).pacotes;
const CAT = paginas.carregarCatalogo(path.join(RAIZ, "src/js/apps.js"));

const desesc = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// Indice falso com nomes que se repetem de proposito (o 2o pedaco do ID:
// Mozilla.Firefox.* viram todos "Firefox"), nomes longos e um nome hostil.
function montar() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-seo-pag-"));
    fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
    fs.mkdirSync(path.join(dir, "src/dados"), { recursive: true });
    const pacotes = PRINCIPAIS.map((p, i) => {
        let nome = p.id.split(".")[1] || p.id;
        if (i % 50 === 7) nome = `${nome} - Ferramenta de exemplo com um nome comprido demais para caber no titulo`;
        if (i === 3) nome = `<script>alert("x")</script> ${nome}`;
        return [p.id, nome, "", p.pub, i + 1, 1];
    });
    fs.writeFileSync(path.join(dir, "src/dados/winget-indice.json"), JSON.stringify({ pacotes }));
    seo.aplicar(dir, "2026-12-26", RAIZ);
    return dir;
}

function htmlsGerados(dir) {
    const out = [];
    (function andar(d) {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const p = path.join(d, e.name);
            if (e.isDirectory() && e.name !== "src") andar(p);
            else if (e.name === "index.html" && d !== dir) out.push(p);
        }
    })(dir);
    return out;
}

let SITE = null;
test.before(() => { SITE = montar(); });
test.after(() => { if (SITE) fs.rmSync(SITE, { recursive: true, force: true }); });

test("titulos: unicos em todo o site e com no maximo 60 caracteres", () => {
    const vistos = new Map();
    const arqs = htmlsGerados(SITE);
    assert.ok(arqs.length > 11000, `so ${arqs.length} paginas`);
    for (const a of arqs) {
        const t = desesc(fs.readFileSync(a, "utf8").match(/<title>([^<]*)<\/title>/)[1]);
        assert.ok([...t].length <= paginas.TITULO_MAX, `${path.relative(SITE, a)}: titulo com ${t.length}: ${t}`);
        const k = t.toLowerCase();
        assert.ok(!vistos.has(k), `titulo repetido: "${t}" em ${path.relative(SITE, a)} e ${vistos.get(k)}`);
        vistos.set(k, path.relative(SITE, a));
    }
});

test("descriptions: no maximo 155 caracteres, sem repetir entre paginas", () => {
    const vistos = new Map();
    for (const a of htmlsGerados(SITE)) {
        const d = desesc(fs.readFileSync(a, "utf8").match(/<meta name="description" content="([^"]*)"/)[1]);
        assert.ok([...d].length <= paginas.DESCRICAO_MAX, `${path.relative(SITE, a)}: description com ${d.length}`);
        assert.ok(d.length >= 50, `${path.relative(SITE, a)}: description curta demais`);
        assert.ok(!vistos.has(d), `description repetida em ${path.relative(SITE, a)} e ${vistos.get(d)}`);
        vistos.set(d, path.relative(SITE, a));
    }
});

test("descriptions /winget/: o texto fixo varia entre paginas (nao e um miolo so)", () => {
    const inicios = new Map();
    const dirW = path.join(SITE, "winget");
    for (const id of fs.readdirSync(dirW).filter((f) => f !== "index.html")) {
        const d = fs.readFileSync(path.join(dirW, id, "index.html"), "utf8").match(/<meta name="description" content="([^"]*)"/)[1];
        const fixo = d.replace(/winget install -e --id \S+/, "").split(/\s+/).slice(-4).join(" ");
        inicios.set(fixo, (inicios.get(fixo) || 0) + 1);
    }
    const total = [...inicios.values()].reduce((s, n) => s + n, 0);
    const maior = Math.max(...inicios.values());
    assert.ok(inicios.size >= 4, `so ${inicios.size} finais diferentes`);
    assert.ok(maior / total < 0.5, `um final em ${Math.round(100 * maior / total)}% das paginas`);
});

test("titulos: nomes repetidos ganham o diferencial do ID, tambem no h1", () => {
    const pag = (id) => fs.readFileSync(path.join(SITE, paginas.enderecoWinget(id), "index.html"), "utf8");
    const firefoxes = PRINCIPAIS.filter((p) => /^Mozilla\.Firefox\./i.test(p.id) && fs.existsSync(path.join(SITE, paginas.enderecoWinget(p.id))));
    assert.ok(firefoxes.length > 5);
    const h1s = new Set(firefoxes.map((p) => pag(p.id).match(/<h1>([^<]*)<\/h1>/)[1]));
    assert.equal(h1s.size, firefoxes.length, "h1 repetido entre variantes do Firefox");
    // O nome hostil sai escapado no titulo, no h1 e no JSON-LD.
    const hostil = PRINCIPAIS[3].id;
    if (fs.existsSync(path.join(SITE, paginas.enderecoWinget(hostil)))) {
        const h = pag(hostil);
        assert.doesNotMatch(h, /<script>alert/);
        for (const b of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(b[1]);
    }
});

test("diferenciais: versao inteira, canal entre parenteses, fabricante quando o dono muda", () => {
    const dif = paginas.diferenciais([
        { id: "GIMP.GIMP", name: "GIMP", pub: "The GIMP Team", curado: true },
        { id: "GIMP.GIMP.3", name: "GIMP", pub: "The GIMP Team" },
        { id: "Jsoftware.J.9.5", name: "J-language", pub: "Jsoftware" },
        { id: "Jsoftware.J.9.4.slim", name: "J-language", pub: "Jsoftware" },
        { id: "OpenTofu.Tofu", name: "OpenTofu", pub: "OpenTofu" },
        { id: "OpenTofu.Tofu.Beta", name: "OpenTofu", pub: "OpenTofu" },
        { id: "Loom.Loom", name: "Loom", pub: "Loom, Inc." },
        { id: "Teradata.Loom", name: "Loom", pub: "Teradata" },
    ]);
    assert.equal(dif.get("GIMP.GIMP"), "");
    assert.equal(dif.get("GIMP.GIMP.3"), " 3");
    assert.equal(dif.get("Jsoftware.J.9.5"), " 9.5");
    assert.equal(dif.get("Jsoftware.J.9.4.slim"), " 9.4 slim");
    assert.equal(dif.get("OpenTofu.Tofu"), "");
    assert.equal(dif.get("OpenTofu.Tofu.Beta"), " (Beta)");
    assert.equal(dif.get("Teradata.Loom"), " (Teradata)");
    assert.equal(paginas.tituloPrograma("GIMP", " 3"), "Instalar GIMP 3 no Windows pelo winget | WinGet Toolkit");
    assert.ok(paginas.tituloPrograma("Nome ".repeat(20), " (Beta)").length <= 60);
    assert.match(paginas.tituloPrograma("Nome ".repeat(20), " (Beta)"), /\(Beta\) pelo winget$/);
});

test("Open Graph e Twitter completos em toda pagina indexavel gerada", () => {
    const amostra = htmlsGerados(SITE).filter((a, i) => !a.includes(`${path.sep}winget${path.sep}`) || i % 200 === 0);
    for (const a of amostra) {
        const h = fs.readFileSync(a, "utf8");
        const meta = (attr, nome) => (h.match(new RegExp(`<meta ${attr}="${nome}" content="([^"]*)"`)) || [])[1];
        const onde = path.relative(SITE, a);
        assert.match(meta("property", "og:image") || "", /^https:\/\/winget\.caiomartin\.dev\/.+\.jpg$/, onde);
        assert.equal(meta("property", "og:image:width"), "1200", onde);
        assert.equal(meta("property", "og:image:height"), "630", onde);
        assert.ok(meta("property", "og:image:alt"), onde);
        assert.equal(meta("name", "twitter:card"), "summary_large_image", onde);
        assert.equal(meta("name", "twitter:image"), meta("property", "og:image"), onde);
        assert.equal(meta("name", "twitter:title"), meta("property", "og:title"), onde);
        assert.equal(meta("name", "twitter:description"), meta("property", "og:description"), onde);
    }
    const guia = fs.readFileSync(path.join(SITE, "guias/pos-formatacao/index.html"), "utf8");
    assert.match(guia, /<meta property="og:type" content="article" \/>/);
});

test("links internos: rodape sem /winget/ e /guias/ em todas as paginas (Caio tirou em 02/01/2027)", () => {
    for (const a of [path.join(SITE, "index.html"), path.join(SITE, "404.html"), ...htmlsGerados(SITE).filter((_, i) => i % 500 === 0)]) {
        const rodape = fs.readFileSync(a, "utf8").match(/<footer class="site-footer">[\s\S]*?<\/footer>/)[0];
        assert.doesNotMatch(rodape, /<a href="\/winget\/">/, a);
        assert.doesNotMatch(rodape, /<a href="\/guias\/">/, a);
    }
});

test("links internos: sem paginas /winget/ (build sem indice) o rodape nao linka a lista", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-seo-sem-"));
    try {
        fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
        seo.aplicar(dir, "2026-12-26", RAIZ);
        for (const a of [path.join(dir, "index.html"), path.join(dir, "404.html"), path.join(dir, "apps/gimp/index.html"), path.join(dir, "pacotes/index.html")]) {
            assert.doesNotMatch(fs.readFileSync(a, "utf8"), /href="\/winget\//, a);
        }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("links internos: /apps/ e /winget/ do mesmo programa se linkam nos dois sentidos", () => {
    let pares = 0;
    for (const app of CAT.APPS) {
        const h = fs.readFileSync(path.join(SITE, CAT.enderecoDe("app", app), "index.html"), "utf8");
        const secao = h.match(/<h2>No catálogo completo do winget<\/h2>[\s\S]*?<\/section>/);
        if (!secao) continue;
        const alvos = [...secao[0].matchAll(/href="(\/winget\/[^"]+)"/g)].map((m) => m[1]);
        assert.ok(alvos.length >= 1 && alvos.length <= 6, app.id);
        for (const u of alvos) {
            const w = fs.readFileSync(path.join(SITE, u, "index.html"), "utf8");
            assert.ok(w.includes(`href="${CAT.enderecoDe("app", app)}"`), `${u} nao volta para ${app.id}`);
            pares++;
        }
    }
    assert.ok(pares >= 10, `so ${pares} ligacoes curado x /winget/`);
});

test("sitemap: indice com a parte do site e as do catalogo, /winget/<id>/ sem lastmod", () => {
    const indice = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
    assert.match(indice, /<sitemapindex xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
    const partes = [...indice.matchAll(/<loc>https:\/\/winget\.caiomartin\.dev\/(sitemap-[^<]+\.xml)<\/loc>/g)].map((m) => m[1]);
    assert.equal(partes[0], "sitemap-site.xml");
    assert.ok(partes.length >= 2);
    const noDisco = fs.readdirSync(SITE).filter((f) => /^sitemap-.+\.xml$/.test(f)).sort();
    assert.deepEqual([...partes].sort(), noDisco);
    const site = fs.readFileSync(path.join(SITE, "sitemap-site.xml"), "utf8");
    assert.match(site, /<loc>https:\/\/winget\.caiomartin\.dev\/<\/loc>\n {4}<lastmod>2026-12-26<\/lastmod>/);
    assert.match(site, /<loc>https:\/\/winget\.caiomartin\.dev\/winget\/<\/loc>/);
    assert.doesNotMatch(site, /\/winget\/[^<]+\/<\/loc>/, "pagina de pacote no sitemap do site");
    let urls = 0;
    for (const f of partes.slice(1)) {
        const x = fs.readFileSync(path.join(SITE, f), "utf8");
        const n = (x.match(/<loc>/g) || []).length;
        assert.ok(n <= seo.POR_ARQUIVO_WINGET, f);
        assert.doesNotMatch(x, /<lastmod>/, `${f} com lastmod`);
        urls += n;
    }
    // Todas as /winget/<id>/ menos as variantes de idioma (canonical para a principal).
    const proprias = fs.readdirSync(path.join(SITE, "winget")).filter((f) => f !== "index.html").filter((f) =>
        fs.readFileSync(path.join(SITE, "winget", f, "index.html"), "utf8").includes(`<link rel="canonical" href="https://winget.caiomartin.dev/winget/${f}/" />`));
    assert.equal(urls, proprias.length);
    // O robots.txt continua apontando so o indice.
    assert.match(ler("robots.txt"), /^Sitemap: https:\/\/winget\.caiomartin\.dev\/sitemap\.xml$/m);
});

test("JSON-LD: WebSite na home; SoftwareApplication sem avaliacao inventada", () => {
    const home = fs.readFileSync(path.join(SITE, "index.html"), "utf8");
    const tipos = [...home.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const site = tipos.find((b) => b["@type"] === "WebSite");
    assert.ok(site, "home sem WebSite");
    assert.equal(site.url, "https://winget.caiomartin.dev/");
    const detalhes = JSON.parse(ler("scripts/dados/winget.json")).pacotes;
    for (const a of [...htmlsGerados(SITE).filter((f) => f.includes(`${path.sep}apps${path.sep}`)), ...htmlsGerados(SITE).filter((_, i) => i % 300 === 0)]) {
        const h = fs.readFileSync(a, "utf8");
        for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
            const b = JSON.parse(m[1]);
            if (b["@type"] !== "SoftwareApplication") continue;
            assert.ok(!b.aggregateRating && !b.review, a);
            assert.match(b.applicationCategory, /^[A-Z][a-zA-Z]+Application$/, a);
            if (b.offers) {
                const app = CAT.APPS.find((x) => b.url.endsWith(CAT.enderecoDe("app", x)));
                assert.ok(app, `offers fora de /apps/: ${a}`);
                assert.match(detalhes[app.id].licenca, /^(freeware|free|mit|apache|gpl|lgpl|agpl|bsd|mpl|isc|unlicense|zlib|cc0|epl|0bsd)\b/i, app.id);
            }
        }
    }
});

test("css: a lista /winget/ sai em blocos que o navegador so desenha perto da tela", () => {
    assert.match(ler("src/css/style.css"), /\.winget-bloco \{[^}]*content-visibility: auto/);
    // content-visibility em cada <li> deixava a pagina ~7x mais lenta
    assert.doesNotMatch(ler("src/css/style.css"), /\.winget-lista > li \{[^}]*content-visibility/);
    const lista = fs.readFileSync(path.join(SITE, "winget/index.html"), "utf8");
    const blocos = [...lista.matchAll(/<ul class="[^"]*winget-bloco[^"]*">([\s\S]*?)<\/ul>/g)];
    const itens = blocos.reduce((s, b) => s + (b[1].match(/<li>/g) || []).length, 0);
    assert.ok(blocos.length > 1);
    assert.equal(itens, fs.readdirSync(path.join(SITE, "winget")).filter((f) => f !== "index.html").length);
});
