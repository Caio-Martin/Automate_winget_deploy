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
    return new Function(`${fonte}\n;return { APPS, CATEGORIES };`)();
}

function esc(s) {
    return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function gerarSitemap(data) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error(`data invalida: ${data}`);
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        "  <url>",
        `    <loc>${SITE_URL}</loc>`,
        `    <lastmod>${data}</lastmod>`,
        "  </url>",
        "</urlset>",
        "",
    ].join("\n");
}

function gerarCatalogoHtml({ APPS, CATEGORIES }) {
    const partes = ['<noscript><section class="seo-catalogo" aria-label="Programas disponíveis">',
        `<h2>${APPS.length} programas para instalar via winget</h2>`];
    for (const cat of CATEGORIES.filter((c) => c.key !== "all")) {
        const apps = APPS.filter((a) => a.category === cat.key);
        if (!apps.length) continue;
        partes.push(`<h3>${esc(cat.label)}</h3><ul>`);
        for (const a of apps) partes.push(`<li><strong>${esc(a.name)}</strong> — ${esc(a.desc)}</li>`);
        partes.push("</ul>");
    }
    partes.push("</section></noscript>");
    return partes.join("\n");
}

function aplicar(dirSite, data, raizRepo = path.join(__dirname, "..")) {
    const cat = carregarCatalogo(path.join(raizRepo, "src/js/apps.js"));
    const indexPath = path.join(dirSite, "index.html");
    const html = fs.readFileSync(indexPath, "utf8");
    if (html.split(MARCADOR).length !== 2) {
        throw new Error(`index.html precisa ter exatamente um ${MARCADOR}`);
    }
    fs.writeFileSync(indexPath, html.replace(MARCADOR, gerarCatalogoHtml(cat)));
    fs.writeFileSync(path.join(dirSite, "sitemap.xml"), gerarSitemap(data));
    return { apps: cat.APPS.length };
}

module.exports = { gerarSitemap, gerarCatalogoHtml, carregarCatalogo, aplicar, SITE_URL, MARCADOR };

if (require.main === module) {
    const [dir, data = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
    if (!dir) {
        console.error("uso: node scripts/seo.js <dir-do-site> [AAAA-MM-DD]");
        process.exit(2);
    }
    const r = aplicar(dir, data);
    console.log(`SEO ok: sitemap (${data}) e catalogo estatico com ${r.apps} apps em ${dir}`);
}
