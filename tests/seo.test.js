// Bateria de SEO e indexacao: metadados, robots.txt, sitemap, catalogo
// estatico gerado no deploy e arquivos que os buscadores pedem.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const seo = require("../scripts/seo.js");

const RAIZ = path.join(__dirname, "..");
const ler = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");
const HTML = ler("index.html");
const CANONICA = "https://winget.caiomartin.dev/";

function meta(attr, nome) {
    const re = new RegExp(`<meta\\s+${attr}="${nome.replace(/[.:]/g, "\\$&")}"\\s+content="([^"]*)"`, "i");
    const m = HTML.match(re);
    return m ? m[1] : null;
}

function dimensoesPng(arquivo) {
    const b = fs.readFileSync(path.join(RAIZ, arquivo));
    assert.equal(b.subarray(1, 4).toString("latin1"), "PNG", `${arquivo} nao e PNG`);
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

// ===== Metadados da pagina =================================================

test("seo: titulo cabe no resultado do Google (<= 70) e cita winget/Windows", () => {
    const t = HTML.match(/<title>([^<]+)<\/title>/)[1];
    assert.ok(t.length <= 70, `titulo com ${t.length} caracteres`);
    assert.match(t, /Windows/);
    assert.match(t, /WinGet/i);
});

test("seo: description entre 110 e 170 caracteres e fala dos formatos", () => {
    const d = meta("name", "description");
    assert.ok(d, "sem meta description");
    assert.ok(d.length >= 110 && d.length <= 170, `description com ${d.length} caracteres`);
    for (const f of [".exe", ".bat", "PowerShell", "winget"]) assert.ok(d.includes(f), `description sem ${f}`);
});

test("seo: canonical unica apontando para o dominio proprio", () => {
    const c = HTML.match(/<link rel="canonical" href="([^"]+)"/g) || [];
    assert.equal(c.length, 1, "deve haver exatamente uma canonical");
    assert.ok(c[0].includes(`href="${CANONICA}"`));
});

test("seo: nada aponta mais para o endereco antigo do github.io", () => {
    assert.doesNotMatch(HTML, /(?:href|content|src)="[^"]*github\.io/);
    assert.doesNotMatch(HTML.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/)[0], /github\.io/);
});

test("seo: pagina indexavel (sem noindex/nofollow) e com lang pt-BR", () => {
    const r = meta("name", "robots") || "";
    assert.doesNotMatch(r, /noindex|nofollow|none/);
    assert.match(HTML, /<html lang="pt-BR">/);
});

test("seo: o h1 da home e a frase de valor (a marca nao e h1)", () => {
    // Cada tela (home, pacotes, pacote, grade) tem o seu h1; as telas ocultas
    // ficam com hidden. tests/fases.test.js confere um h1 visivel por tela.
    const primeiro = HTML.match(/<h1[^>]*>([^<]*)<\/h1>/);
    assert.equal(primeiro[1], "Instale todos os programas do PC novo de uma vez");
    assert.doesNotMatch(HTML, /<h1[^>]*>[^<]*WinGet Toolkit/);
});

test("seo: Open Graph e Twitter completos e coerentes com a canonical", () => {
    assert.equal(meta("property", "og:url"), CANONICA);
    assert.equal(meta("property", "og:locale"), "pt_BR");
    assert.ok(meta("property", "og:title"));
    assert.ok(meta("property", "og:description"));
    assert.ok(meta("property", "og:image:alt"));
    assert.equal(meta("name", "twitter:card"), "summary_large_image");
    assert.equal(meta("name", "twitter:image"), meta("property", "og:image"));
});

// Largura e altura de um JPEG: primeiro marcador SOF (C0..C3).
function dimensoesJpeg(arquivo) {
    const b = fs.readFileSync(path.join(RAIZ, arquivo));
    assert.deepEqual([b[0], b[1]], [0xff, 0xd8], `${arquivo} nao e JPEG`);
    for (let i = 2; i < b.length;) {
        const marcador = b[i + 1];
        if (marcador >= 0xc0 && marcador <= 0xc3) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
        i += 2 + b.readUInt16BE(i + 2);
    }
    throw new Error(`${arquivo}: sem SOF`);
}

test("seo: og:image e JPEG 1200x630 leve que existe no repositorio", () => {
    const url = meta("property", "og:image");
    assert.ok(url.startsWith(CANONICA), "og:image deve ser URL absoluta do dominio");
    assert.match(url, /\.jpg$/, "redes sociais nao exibem SVG");
    const arq = url.slice(CANONICA.length);
    const { w, h } = dimensoesJpeg(arq);
    assert.deepEqual([w, h], [1200, 630]);
    assert.ok(fs.statSync(path.join(RAIZ, arq)).size < 100 * 1024, "og:image acima de 100 KB");
    assert.equal(meta("property", "og:image:width"), "1200");
    assert.equal(meta("property", "og:image:height"), "630");
});

const BLOCOS_LD = [...HTML.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1]));

test("seo: JSON-LD valido, WebApplication gratuita, url = canonical", () => {
    assert.deepEqual(BLOCOS_LD.map((b) => b["@type"]), ["WebApplication", "FAQPage"]);
    const ld = BLOCOS_LD[0];
    assert.equal(ld["@context"], "https://schema.org");
    assert.equal(ld["@type"], "WebApplication");
    assert.equal(ld.url, CANONICA);
    assert.equal(ld.offers.price, "0");
    assert.match(ld.operatingSystem, /Windows/);
});

test("seo: FAQ visivel e FAQPage do JSON-LD com as mesmas perguntas e respostas", () => {
    const faq = BLOCOS_LD.find((b) => b["@type"] === "FAQPage");
    const visiveis = [...HTML.matchAll(/<summary>([^<]+)<\/summary>\s*<p>([^<]+)<\/p>/g)].map((m) => [m[1], m[2]]);
    // 3 perguntas desde 20/12/2026: o Caio tirou aviso do Windows, administrador, idioma e atualizacao
    assert.ok(visiveis.length >= 3, "FAQ com poucas perguntas");
    assert.deepEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), visiveis);
    // fato que ja esteve errado no site
    assert.match(faq.mainEntity.map((q) => q.acceptedAnswer.text).join(" "), /1809/);
});

test("seo: manifest valido, linkado e liberado na CSP", () => {
    const man = JSON.parse(fs.readFileSync(path.join(RAIZ, "site.webmanifest"), "utf8"));
    assert.equal(man.name, "WinGet Toolkit");
    assert.equal(man.start_url, "/");
    assert.ok(man.icons.some((i) => i.purpose === "maskable" && i.sizes === "512x512"), "falta icone maskable");
    for (const i of man.icons) assert.ok(fs.existsSync(path.join(RAIZ, i.src.replace(/^\//, ""))), `icone ausente: ${i.src}`);
    assert.match(HTML, /<link rel="manifest" href="\/site\.webmanifest" \/>/);
    assert.match(HTML, /manifest-src 'self'/);
});

test("seo: o unico <script> com codigo e o do proprio site (CSP intacta)", () => {
    const scripts = [...HTML.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1]);
    for (const attrs of scripts) {
        const ehDados = /type="application\/ld\+json"/.test(attrs);
        const ehLocal = /src="\/src\/js\//.test(attrs);
        assert.ok(ehDados || ehLocal, `script inesperado: <script${attrs}>`);
    }
});

test("seo: favicon.ico e icones PNG existem", () => {
    const ico = fs.readFileSync(path.join(RAIZ, "favicon.ico"));
    assert.deepEqual([...ico.subarray(0, 4)], [0, 0, 1, 0], "favicon.ico invalido");
    assert.ok(ico.readUInt16LE(4) >= 2, "favicon.ico deve ter mais de um tamanho");
    // icones de "fixar o site": fundo solido (PNG sem alfa, tipo de cor 2),
    // senao barras laterais e celular poem margem e o logo fica pequeno
    for (const [arq, lado] of [["apple-touch-icon.png", 180], ["icon-app-192.png", 192],
                               ["icon-app-512.png", 512], ["icon-maskable-512.png", 512]]) {
        const p = `src/assets/brand/${arq}`;
        assert.deepEqual(dimensoesPng(p), { w: lado, h: lado }, p);
        assert.equal(fs.readFileSync(path.join(RAIZ, p))[25], 2, `${p} deveria ser opaco (RGB)`);
    }
    assert.match(HTML, /<link rel="apple-touch-icon" sizes="180x180" href="\/src\/assets\/brand\/apple-touch-icon\.png" \/>/);
    for (const m of HTML.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)) {
        assert.ok(fs.existsSync(path.join(RAIZ, m[1])), `icone ausente: ${m[1]}`);
    }
});

// ===== robots.txt ==========================================================

test("robots: libera tudo para todos, aponta o sitemap absoluto", () => {
    const r = ler("robots.txt");
    assert.match(r, /^User-agent: \*$/m);
    assert.match(r, /^Allow: \/$/m);
    assert.match(r, new RegExp(`^Sitemap: ${CANONICA}sitemap\\.xml$`, "m"));
});

test("robots: nao bloqueia CSS, JS nem a raiz (o Google precisa renderizar)", () => {
    const disallows = [...ler("robots.txt").matchAll(/^Disallow:\s*(\S*)/gm)].map((m) => m[1]);
    for (const d of disallows) {
        assert.notEqual(d, "/", "Disallow: / tiraria o site do indice");
        for (const essencial of ["/src/js/app.js", "/src/css/style.css", "/index.html"]) {
            assert.ok(!essencial.startsWith(d), `${d} bloqueia ${essencial}`);
        }
    }
    assert.ok(disallows.includes("/src/assets/bin/"), "binario do .exe deveria ficar fora do indice");
});

// ===== sitemap e catalogo estatico (scripts/seo.js) ========================

test("sitemap: XML valido com a canonical e lastmod no formato W3C", () => {
    const xml = seo.gerarSitemap("2026-12-06");
    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.match(xml, /xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
    assert.match(xml, new RegExp(`<loc>${CANONICA}</loc>`));
    assert.match(xml, /<lastmod>2026-12-06<\/lastmod>/);
    assert.equal((xml.match(/<url>/g) || []).length, 1, "site de uma pagina: uma URL");
    // fragmentos (#) nao sao URLs indexaveis e nao podem ir para o sitemap
    assert.doesNotMatch(xml, /#/);
});

test("sitemap: recusa data fora do formato", () => {
    assert.throws(() => seo.gerarSitemap("06/12/2026"));
    assert.throws(() => seo.gerarSitemap(""));
});

test("seo.js: aplica no site montado: sitemap + todos os apps no HTML", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "seo-"));
    fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
    const r = seo.aplicar(dir, "2026-12-06", RAIZ);

    const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
    const { APPS } = seo.carregarCatalogo(path.join(RAIZ, "src/js/apps.js"));
    assert.equal(r.apps, APPS.length);
    assert.ok(!html.includes(seo.MARCADOR), "marcador nao foi substituido");
    const bloco = html.match(/<noscript><section class="seo-catalogo"[\s\S]*?<\/noscript>/);
    assert.ok(bloco, "catalogo estatico ausente");
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    for (const a of APPS) assert.ok(bloco[0].includes(esc(a.name)), `${a.name} fora do catalogo estatico`);
    assert.ok(bloco[0].includes("Mídia &amp; Jogos"), "& deveria ser escapado");
    assert.ok(fs.existsSync(path.join(dir, "sitemap.xml")));
    fs.rmSync(dir, { recursive: true });
});

test("seo.js: falha alto se o marcador sumir do index.html", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "seo-"));
    fs.writeFileSync(path.join(dir, "index.html"), "<html><body>sem marcador</body></html>");
    assert.throws(() => seo.aplicar(dir, "2026-12-06", RAIZ), /SEO:CATALOGO/);
    fs.rmSync(dir, { recursive: true });
});

test("seo.js: catalogo estatico escapa HTML vindo do catalogo", () => {
    const out = seo.gerarCatalogoHtml({
        CATEGORIES: [{ key: "x", label: "A & B" }],
        APPS: [{ id: "a.b", name: "<img src=x onerror=alert(1)>", desc: '"aspas"', category: "x" }],
        slugDoApp: () => "x",
    });
    assert.doesNotMatch(out, /<img/);
    assert.match(out, /&lt;img/);
    assert.match(out, /&quot;aspas&quot;/);
});

// ===== Deploy ==============================================================

test("deploy: publica robots.txt e favicon.ico e roda o seo.js", () => {
    const wf = ler(".github/workflows/deploy-pages.yml");
    assert.match(wf, /cp index\.html robots\.txt favicon\.ico site\.webmanifest _site\//);
    assert.match(wf, /node scripts\/seo\.js _site/);
    assert.ok(
        wf.indexOf("node scripts/seo.js") > wf.indexOf("cp -r src _site/"),
        "seo.js tem de rodar depois de montar o _site",
    );
});

// ===== Catalogo: clientes OpenVPN ==========================================

test("catalogo: OpenVPN, AnyDesk e TeamViewer presentes, em Utilitarios, com icone", () => {
    const { APPS } = seo.carregarCatalogo(path.join(RAIZ, "src/js/apps.js"));
    for (const id of ["OpenVPNTechnologies.OpenVPNConnect", "OpenVPNTechnologies.OpenVPN", "AnyDesk.AnyDesk", "TeamViewer.TeamViewer"]) {
        const a = APPS.find((x) => x.id === id);
        assert.ok(a, `${id} ausente`);
        assert.equal(a.category, "utilities");
        assert.ok(!a.source || a.source === "winget");
        const icone = `src/assets/apps/${id.replace(/\./g, "-")}.png`;
        assert.ok(fs.existsSync(path.join(RAIZ, icone)), `icone ausente: ${icone}`);
    }
});
