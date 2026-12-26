#!/usr/bin/env node
// Gera os artefatos de SEO no site montado (_site), a partir do catalogo:
//   - sitemap.xml: indice de sitemaps (sitemap-site.xml com a data do commit e
//     sitemap-winget-N.xml com as paginas do catalogo completo, sem lastmod)
//   - lista estatica dos apps no HTML (no lugar do marcador SEO:CATALOGO),
//     para o buscador ler os nomes sem depender do JavaScript
//
// Uso: node scripts/seo.js <dir-do-site> [AAAA-MM-DD]
"use strict";

const fs = require("fs");
const path = require("path");

const SITE_URL = "https://winget.caiomartin.dev/";
const MARCADOR = "<!-- SEO:CATALOGO -->";

function carregarCatalogo(arquivo) {
    const fonte = fs.readFileSync(arquivo, "utf8");
    // apps.js declara const globais (feito para <script>); avaliar isolado.
    return new Function(`${fonte}\n;return { APPS, CATEGORIES, DESTAQUES, slugDoApp };`)();
}

function esc(s) {
    return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

// enderecos: caminhos ("/pacotes/") alem da home, que sempre entra primeiro.
// As paginas /winget/<id>/ saem sem lastmod: elas so mudam quando o indice
// muda, e a data do build em todas faria o buscador ignorar o campo.
const semLastmod = (u) => /^\/winget\/.+/.test(u);

function gerarSitemap(data, enderecos = [], { home = true } = {}) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error(`data invalida: ${data}`);
    const urls = home ? ["/", ...enderecos.filter((e) => e !== "/")] : enderecos;
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.flatMap((u) => ["  <url>", `    <loc>${SITE_URL}${u.slice(1)}</loc>`,
            ...(semLastmod(u) ? [] : [`    <lastmod>${data}</lastmod>`]), "  </url>"]),
        "</urlset>",
        "",
    ].join("\n");
}

// sitemap.xml vira um indice: sitemap-site.xml (home, curados, pacotes,
// categorias, guias e a lista /winget/) e sitemap-winget-N.xml com as paginas
// do catalogo completo, POR_ARQUIVO_WINGET por arquivo na ordem de uso. Assim o
// Search Console mostra a indexacao de cada parte separada.
const POR_ARQUIVO_WINGET = 5000;

function gerarSitemaps(data, enderecos = []) {
    const site = enderecos.filter((e) => !semLastmod(e));
    const winget = enderecos.filter(semLastmod);
    const arquivos = { "sitemap-site.xml": gerarSitemap(data, site) };
    for (let i = 0; i * POR_ARQUIVO_WINGET < winget.length; i++) {
        arquivos[`sitemap-winget-${i + 1}.xml`] = gerarSitemap(data, winget.slice(i * POR_ARQUIVO_WINGET, (i + 1) * POR_ARQUIVO_WINGET), { home: false });
    }
    const indice = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...Object.keys(arquivos).flatMap((f) => ["  <sitemap>", `    <loc>${SITE_URL}${f}</loc>`,
            ...(f === "sitemap-site.xml" ? [`    <lastmod>${data}</lastmod>`] : []), "  </sitemap>"]),
        "</sitemapindex>",
        "",
    ].join("\n");
    return { "sitemap.xml": indice, ...arquivos };
}

function gerarCatalogoHtml({ APPS, CATEGORIES, slugDoApp }) {
    const enderecoDoApp = (a) => `/apps/${slugDoApp(a)}/`;
    const partes = ['<noscript><section class="seo-catalogo" aria-label="Programas disponíveis">',
        `<h2>${APPS.length} programas para instalar via winget</h2>`];
    // cada app uma vez, na categoria real (a aba Essencial so repete apps)
    for (const cat of CATEGORIES.filter((c) => c.key !== "all" && c.key !== "essential")) {
        const apps = APPS.filter((a) => a.category === cat.key);
        if (!apps.length) continue;
        partes.push(`<h3>${esc(cat.label)}</h3><ul>`);
        for (const a of apps) partes.push(`<li><a href="${enderecoDoApp(a)}">${esc(a.name)}</a>: ${esc(a.desc)}</li>`);
        partes.push("</ul>");
    }
    partes.push("</section></noscript>");
    return partes.join("\n");
}

// JSON-LD ItemList dos recomendados, com o endereco da pagina de cada um.
function gerarListaHome({ APPS, DESTAQUES, slugDoApp }) {
    const porId = new Map(APPS.map((a) => [a.id, a]));
    const lista = {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "Programas recomendados",
        itemListElement: DESTAQUES.map((id, i) => ({
            "@type": "ListItem", position: i + 1, name: porId.get(id).name,
            url: `${SITE_URL}apps/${slugDoApp(porId.get(id))}/`,
        })),
    };
    // WebSite: nome do site no resultado da busca (a home so tinha WebApplication).
    const site = {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "WinGet Toolkit",
        alternateName: "winget.caiomartin.dev",
        url: SITE_URL,
        inLanguage: "pt-BR",
    };
    return [lista, site].map((b) => `    <script type="application/ld+json">\n${JSON.stringify(b, null, 1).replace(/<\//g, "<\\/")}\n    </script>\n`).join("");
}

function aplicar(dirSite, data, raizRepo = path.join(__dirname, "..")) {
    const cat = carregarCatalogo(path.join(raizRepo, "src/js/apps.js"));
    const indexPath = path.join(dirSite, "index.html");
    const html = fs.readFileSync(indexPath, "utf8");
    if (html.split(MARCADOR).length !== 2) {
        throw new Error(`index.html precisa ter exatamente um ${MARCADOR}`);
    }
    // Paginas de pacote, categoria e programa (e a 404) saem do index.html
    // ainda com o marcador: cada uma poe no lugar dele a lista dela.
    const paginas = require("./paginas.js");
    const enderecos = paginas.gerarPaginas(dirSite, html, raizRepo);
    let home = html.replace(MARCADOR, gerarCatalogoHtml(cat)).replace("</head>", () => gerarListaHome(cat) + "</head>");
    if (!enderecos.includes("/winget/")) home = paginas.semLinkWinget(home);
    fs.writeFileSync(indexPath, home);
    for (const [arq, xml] of Object.entries(gerarSitemaps(data, enderecos))) fs.writeFileSync(path.join(dirSite, arq), xml);
    return { apps: cat.APPS.length, paginas: enderecos.length };
}

module.exports = { gerarSitemap, gerarSitemaps, gerarCatalogoHtml, gerarListaHome, carregarCatalogo, aplicar, SITE_URL, MARCADOR, POR_ARQUIVO_WINGET };

if (require.main === module) {
    const [dir, data = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
    if (!dir) {
        console.error("uso: node scripts/seo.js <dir-do-site> [AAAA-MM-DD]");
        process.exit(2);
    }
    const r = aplicar(dir, data);
    console.log(`SEO ok: sitemap (${data}) com ${r.paginas + 1} enderecos, ${r.paginas} paginas geradas e catalogo estatico com ${r.apps} apps em ${dir}`);
}
