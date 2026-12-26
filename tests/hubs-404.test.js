/**
 * X6: paginas-hub (/apps/ com os curados por categoria, /categorias/) e a 404
 * com busca e links. Monta o site como o deploy (sem indice do winget).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const { carregarCatalogo, TITULO_MAX, DESCRICAO_MAX } = require("../scripts/paginas.js");
const CAT = carregarCatalogo(path.join(RAIZ, "src/js/apps.js"));
const SITE = "https://winget.caiomartin.dev";

let site = null;
function montar() {
    if (site) return site;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-x6-"));
    fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
    require("../scripts/seo.js").aplicar(dir, "2026-12-26", RAIZ);
    const ler = (u) => fs.readFileSync(path.join(dir, u === "404.html" ? u : path.join(u, "index.html")), "utf8");
    const sitemap = fs.readdirSync(dir).filter((f) => /^sitemap-.+\.xml$/.test(f))
        .map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
    site = { dir, ler, sitemap };
    return site;
}
test.after(() => { if (site) fs.rmSync(site.dir, { recursive: true, force: true }); });

const meta = (h, re) => (h.match(re) || [])[1];
const desescapar = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const titulo = (h) => desescapar(meta(h, /<title>([^<]*)<\/title>/));
const descricao = (h) => desescapar(meta(h, /<meta name="description" content="([^"]*)" \/>/));
const ld = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const main = (h) => h.match(/<main[\s\S]*?<\/main>/)[0];

test("x6 /apps/: lista os 81 curados por categoria, cada link vira uma pagina gerada", () => {
    const { dir, ler } = montar();
    const h = ler("/apps/");
    const m = main(h);
    const links = [...m.matchAll(/<ul class="hub-apps">([\s\S]*?)<\/ul>/g)]
        .flatMap((u) => [...u[1].matchAll(/<a href="(\/apps\/[^"]+\/)">/g)].map((x) => x[1]));
    assert.equal(CAT.APPS.length, 81);
    assert.equal(links.length, CAT.APPS.length);
    assert.equal(new Set(links).size, CAT.APPS.length, "sem repetidos");
    for (const a of CAT.APPS) assert.ok(links.includes(CAT.enderecoDe("app", a)), a.id);
    for (const u of links) assert.ok(fs.existsSync(path.join(dir, u, "index.html")), u);
    // um grupo por categoria real (Essencial e Todos sao selecoes)
    const grupos = [...m.matchAll(/<h2 id="hub-([a-z-]+)">/g)].map((x) => x[1]);
    const esperados = CAT.CATEGORIES.filter((c) => c.key !== "all" && c.key !== "essential" && CAT.APPS.some((a) => a.category === c.key)).map((c) => c.slug);
    assert.deepEqual(grupos, esperados);
    // cada card tem icone que existe e descricao
    for (const a of CAT.APPS) {
        const icone = `/src/assets/icones/${a.id.replace(/[^a-zA-Z0-9]/g, "-")}.webp`;
        assert.ok(m.includes(icone), a.id);
        assert.ok(fs.existsSync(path.join(RAIZ, icone)), icone);
    }
    assert.match(m, /<nav class="migalhas"[^>]*>[\s\S]*?href="\/"[\s\S]*?aria-current="page">Programas testados</);
});

test("x6 /apps/ e /categorias/: titulo, description, canonical, JSON-LD e sitemap", () => {
    const { ler, sitemap } = montar();
    for (const u of ["/apps/", "/categorias/"]) {
        const h = ler(u);
        assert.ok(titulo(h).length <= TITULO_MAX, `${u}: ${titulo(h)}`);
        const d = descricao(h);
        assert.ok(d.length <= DESCRICAO_MAX && d.length >= 50, `${u}: ${d.length}`);
        assert.ok(h.includes(`<link rel="canonical" href="${SITE}${u}" />`), u);
        assert.match(h, /<meta name="robots" content="index, follow/);
        assert.ok(sitemap.includes(`<loc>${SITE}${u}</loc>`), `${u} no sitemap`);
        const blocos = ld(h);
        assert.deepEqual(blocos.map((b) => b["@type"]), ["BreadcrumbList", "CollectionPage"], u);
        assert.equal(blocos[1].url, SITE + u);
        assert.doesNotMatch(JSON.stringify(blocos), /"(aggregateRating|ratingValue|review)"/, "sem inventar avaliacao");
    }
    const lista = ld(ler("/apps/"))[1].mainEntity;
    assert.equal(lista["@type"], "ItemList");
    assert.equal(lista.numberOfItems, 81);
    assert.equal(lista.itemListElement.length, 81);
    const nomes = new Map(CAT.APPS.map((a) => [SITE + CAT.enderecoDe("app", a), a.name]));
    for (const it of lista.itemListElement) assert.equal(nomes.get(it.url), it.name);
    // /categorias/ linka toda categoria (as paginas filhas ja existiam)
    const c = main(ler("/categorias/"));
    for (const cat of CAT.CATEGORIES.filter((x) => x.key !== "all")) assert.ok(c.includes(`href="${CAT.enderecoDe("categoria", cat)}"`), cat.slug);
    // /pacotes/ ja tinha index (SPA pre-renderizada)
    assert.match(ler("/pacotes/"), /<title>Pacotes prontos/);
});

test("x6: rodape e migalha das paginas de programa levam a /apps/", () => {
    const { ler } = montar();
    for (const u of ["/", "/apps/gimp/", "/guias/", "/pacotes/", "/categorias/todos/"]) {
        const rodape = ler(u).match(/<footer class="site-footer">[\s\S]*?<\/footer>/)[0];
        assert.match(rodape, /<li><a href="\/apps\/">Programas testados<\/a><\/li>/, u);
        assert.match(rodape, /href="\/guias\/"/, u);
    }
    for (const a of CAT.APPS) {
        const h = ler(CAT.enderecoDe("app", a));
        const nav = h.match(/<nav class="migalhas"[\s\S]*?<\/nav>/)[0];
        assert.match(nav, /<a href="\/apps\/">Programas testados<\/a>/, a.id);
        const trilha = ld(h)[0].itemListElement.map((i) => i.item);
        assert.equal(trilha[1], `${SITE}/apps/`, a.id);
        assert.equal(trilha[trilha.length - 1], SITE + CAT.enderecoDe("app", a));
    }
});

test("x6 404: busca para /?q=, links uteis, sem script inline e sem /winget/ quando nao ha indice", () => {
    const { ler } = montar();
    const h = ler("404.html");
    assert.match(h, /<meta name="robots" content="noindex" \/>/);
    assert.match(h, /<form class="busca-404" action="\/" method="get" role="search">\s*<input type="search" name="q"/);
    const m = main(h);
    for (const u of ["/apps/", "/pacotes/", "/guias/", "/"]) assert.ok(m.includes(`href="${u}"`), u);
    assert.doesNotMatch(m, /href="\/winget\/"/, "build sem indice nao tem /winget/");
    assert.match(h, /<header class="topbar">/);
    assert.match(h, /<footer class="site-footer">/);
    assert.match(h, /<script src="\/src\/js\/tema\.js"><\/script>/);
    for (const s of h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
        assert.ok(/src="/.test(s[1]) && !s[2].trim(), `script inline: ${s[0].slice(0, 80)}`);
    }
    // a home trata ?q= (a busca do formulario cai na busca do site)
    assert.match(fs.readFileSync(path.join(RAIZ, "src/js/app.js"), "utf8"), /p\.get\("q"\)/);
});

test("x6 404 e /apps/ com indice do winget: linkam /winget/", () => {
    const paginas = require("../scripts/paginas.js");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-x6w-"));
    try {
        // Indice falso no formato do indice-winget.py: [id, nome, apelido, fabricante, posicao, icone]
        const curados = new Set(CAT.APPS.map((a) => a.id));
        const principais = JSON.parse(fs.readFileSync(path.join(RAIZ, "scripts/dados/winget-principais.json"), "utf8")).pacotes
            .filter((p) => !curados.has(p.id)).slice(0, 5);
        fs.mkdirSync(path.join(dir, "src/dados"), { recursive: true });
        fs.writeFileSync(path.join(dir, "src/dados/winget-indice.json"), JSON.stringify({ pacotes: principais.map((p, i) => [p.id, `Nome ${p.id}`, "", p.pub, i + 1, 1]) }));
        paginas.gerarPaginas(dir, fs.readFileSync(path.join(RAIZ, "index.html"), "utf8"), RAIZ);
        assert.ok(fs.existsSync(path.join(dir, "winget/index.html")));
        assert.match(main(fs.readFileSync(path.join(dir, "404.html"), "utf8")), /href="\/winget\/"/);
        assert.match(main(fs.readFileSync(path.join(dir, "apps/index.html"), "utf8")), /href="\/winget\/"/);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
