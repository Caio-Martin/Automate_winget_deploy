#!/usr/bin/env node
// Gera os artefatos de SEO no site montado (_site), a partir do catalogo:
//   - sitemap.xml com a data do commit publicado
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
function gerarSitemap(data, enderecos = []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error(`data invalida: ${data}`);
    const urls = ["/", ...enderecos.filter((e) => e !== "/")];
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.flatMap((u) => ["  <url>", `    <loc>${SITE_URL}${u.slice(1)}</loc>`, `    <lastmod>${data}</lastmod>`, "  </url>"]),
        "</urlset>",
        "",
    ].join("\n");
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
    return `    <script type="application/ld+json">\n${JSON.stringify(lista, null, 1).replace(/<\//g, "<\\/")}\n    </script>\n`;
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
    const enderecos = require("./paginas.js").gerarPaginas(dirSite, html, raizRepo);
    const home = html.replace(MARCADOR, gerarCatalogoHtml(cat)).replace("</head>", () => gerarListaHome(cat) + "</head>");
    fs.writeFileSync(indexPath, home);
    fs.writeFileSync(path.join(dirSite, "sitemap.xml"), gerarSitemap(data, enderecos));
    return { apps: cat.APPS.length, paginas: enderecos.length };
}

module.exports = { gerarSitemap, gerarCatalogoHtml, gerarListaHome, carregarCatalogo, aplicar, SITE_URL, MARCADOR };

if (require.main === module) {
    const [dir, data = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
    if (!dir) {
        console.error("uso: node scripts/seo.js <dir-do-site> [AAAA-MM-DD]");
        process.exit(2);
    }
    const r = aplicar(dir, data);
    console.log(`SEO ok: sitemap (${data}) com ${r.paginas + 1} enderecos, ${r.paginas} paginas geradas e catalogo estatico com ${r.apps} apps em ${dir}`);
}
