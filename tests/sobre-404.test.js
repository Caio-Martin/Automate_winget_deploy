/**
 * X7: pagina /sobre/ (M12) e, na 404, ida para a versao em minusculas de
 * /winget/<id>/ e /apps/<slug>/ (S14). Monta o site como o deploy (sem indice).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const RAIZ = path.join(__dirname, "..");
const { carregarCatalogo, TITULO_MAX, DESCRICAO_MAX } = require("../scripts/paginas.js");
const CAT = carregarCatalogo(path.join(RAIZ, "src/js/apps.js"));
const SITE = "https://winget.caiomartin.dev";

let site = null;
function montar() {
    if (site) return site;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-x7-"));
    fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
    fs.symlinkSync(path.join(RAIZ, "src"), path.join(dir, "src"));
    require("../scripts/seo.js").aplicar(dir, "2026-12-26", RAIZ);
    const ler = (u) => fs.readFileSync(path.join(dir, u === "404.html" ? u : path.join(u, "index.html")), "utf8");
    const sitemap = fs.readFileSync(path.join(dir, "sitemap-site.xml"), "utf8");
    site = { dir, ler, sitemap };
    return site;
}
test.after(() => { if (site) fs.rmSync(site.dir, { recursive: true, force: true }); });

const meta = (h, re) => (h.match(re) || [])[1];
const desescapar = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const ld = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const main = (h) => h.match(/<main[\s\S]*?<\/main>/)[0];
const texto = (h) => desescapar(main(h).replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));

test("x7 /sobre/: titulo, description, canonical, AboutPage e sitemap-site", () => {
    const { ler, sitemap } = montar();
    const h = ler("/sobre/");
    const t = desescapar(meta(h, /<title>([^<]*)<\/title>/));
    const d = desescapar(meta(h, /<meta name="description" content="([^"]*)" \/>/));
    assert.ok(t.length <= TITULO_MAX, t);
    assert.ok(d.length >= 55 && d.length <= DESCRICAO_MAX, `${d.length}: ${d}`);
    assert.match(h, new RegExp(`<link rel="canonical" href="${SITE}/sobre/" />`));
    assert.match(h, /<meta name="robots" content="index, follow/);
    const tipos = ld(h).map((o) => o["@type"]);
    assert.deepEqual(tipos, ["BreadcrumbList", "AboutPage"]);
    const about = ld(h)[1];
    assert.equal(about.url, `${SITE}/sobre/`);
    assert.equal(about.author.url, "https://caiomartin.dev");
    assert.ok(!/"(review|aggregateRating|offers)"/.test(JSON.stringify(ld(h))));
    assert.ok(sitemap.includes(`<loc>${SITE}/sobre/</loc>`));
    assert.match(main(h), /<h1>Sobre o WinGet Toolkit<\/h1>/);
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")), "sem script inline");
});

test("x7 /sobre/: conteudo pedido, com numeros do catalogo e links certos", () => {
    const { ler } = montar();
    const h = ler("/sobre/");
    const m = main(h);
    const tx = texto(h);
    for (const s of ["O que é", "Quem faz", "Como funciona", "Privacidade", "Segurança", "Limitações"]) assert.match(m, new RegExp(`<h2>${s}</h2>`), s);
    assert.match(m, /href="https:\/\/caiomartin\.dev"/);
    assert.match(tx, /Caio Martin/);
    assert.match(tx, /winget, o gerenciador de pacotes oficial da Microsoft/);
    assert.match(tx, /montad[oa] no seu navegador/);
    assert.match(tx, new RegExp(`Os ${CAT.APPS.length} programas da lista testada`), "contagem vem do catalogo");
    assert.match(tx, /Windows 11/);
    assert.match(tx, /catálogo completo do winget/);
    assert.match(tx, /Não tem cadastro e o site não usa cookies/);
    assert.match(tx, /não é enviada a nenhum servidor/);
    assert.match(m, /href="https:\/\/github\.com\/Caio-Martin\/Automate_winget_deploy"/);
    assert.match(m, /SECURITY\.md/);
    assert.match(m, /href="\/\.well-known\/security\.txt"/);
    assert.ok(fs.existsSync(path.join(RAIZ, ".well-known/security.txt")));
    assert.ok(fs.existsSync(path.join(RAIZ, "SECURITY.md")));
    assert.match(tx, /SmartScreen/);
    assert.match(tx, /não tem assinatura digital/);
    // sem o indice, nao promete numero nem link do /winget/; com ele, o link aponta para a lista gerada
    const temIndice = fs.existsSync(path.join(site.dir, "winget", "index.html"));
    assert.equal(/href="\/winget\/"/.test(m), temIndice);
    // links internos existem
    for (const [, u] of m.matchAll(/href="(\/[^"#?]*)"/g)) {
        if (u.startsWith("/.well-known/")) continue;
        assert.ok(fs.existsSync(path.join(site.dir, u, "index.html")), u);
    }
});

test("x7 privacidade: o codigo do site so pede arquivos do proprio site (a lista nao sai)", () => {
    for (const arq of ["src/js/app.js", "src/js/pagina.js"]) {
        const js = fs.readFileSync(path.join(RAIZ, arq), "utf8");
        assert.ok(!/sendBeacon|XMLHttpRequest|WebSocket|document\.cookie/.test(js), arq);
        for (const [, alvo] of js.matchAll(/fetch\(([^,)]+)/g)) assert.ok(!/https?:/.test(alvo), `${arq}: fetch(${alvo})`);
    }
    assert.match(fs.readFileSync(path.join(RAIZ, "src/js/app.js"), "utf8"), /const STUB_URL = "\/src\//);
    assert.match(fs.readFileSync(path.join(RAIZ, "src/js/app.js"), "utf8"), /const INDICE_URL = "\/src\//);
});

test("x7 rodape: coluna Projeto linka /sobre/ em todas as paginas", () => {
    const { ler } = montar();
    const slug = CAT.slugDoApp(CAT.APPS[0]);
    for (const u of ["/", "/sobre/", `/apps/${slug}/`, "/guias/", "/pacotes/", "404.html"]) {
        const h = u === "/" ? fs.readFileSync(path.join(site.dir, "index.html"), "utf8") : ler(u);
        const col = h.match(/<h2>Projeto<\/h2>\s*<ul>([\s\S]*?)<\/ul>/);
        assert.ok(col && col[1].includes('<a href="/sobre/">'), u);
    }
});

test("x7 404: carrega o pagina.js externo, sem inline; redirecionamento so no proprio site", () => {
    const { ler } = montar();
    const h = ler("404.html");
    assert.match(h, /<script src="\/src\/js\/pagina\.js"><\/script>/);
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(h), "sem script inline");
    assert.match(h, /script-src 'self'/);
    const js = fs.readFileSync(path.join(RAIZ, "src/js/pagina.js"), "utf8");
    assert.match(js, /location\.replace\(destino/);
    assert.match(js, /\(winget\|apps\)/);
});

const PW = process.env.WGTK_PLAYWRIGHT_PY;
test("x7 S14 (Playwright): /apps/Google-Chrome/ e /winget/Mozilla.Firefox/ vao para minusculas", { skip: PW ? false : "sem WGTK_PLAYWRIGHT_PY" }, () => {
    const { dir } = montar();
    const chrome = CAT.APPS.find((a) => a.id === "Google.Chrome");
    const r = spawnSync(PW, [path.join(__dirname, "navegador", "maiusculas_404.py"), dir, CAT.slugDoApp(chrome)], { encoding: "utf8", timeout: 120000 });
    assert.equal(r.status, 0, r.stdout + r.stderr);
});
