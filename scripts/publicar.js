#!/usr/bin/env node
// Prepara o site montado (_site) para publicar. Roda no deploy, depois do seo.js.
//
// 1. Versiona os arquivos: index.html passa a pedir style.css, apps.js e
//    app.js com "?v=<commit>", e o app.js recebe a mesma versao para as URLs
//    dos icones. Sem isso, a Cloudflare (max-age de 4 h) chegou a entregar o
//    index.html novo com o app.js antigo e a home abriu vazia (07/12/2026).
//
// 2. Pre-renderiza a home: monta a pagina num DOM (jsdom), copia o HTML de
//    "Mais usados" e "Pacotes prontos" para dentro do index.html. A primeira
//    pintura ja sai com o tamanho final; o app.js redesenha por cima com o
//    mesmo tamanho. Sem isso a home "pulava" (CLS 0,78 no celular).
//
// Uso: node scripts/publicar.js <dir-do-site> <versao>   (versao = SHA do commit)
"use strict";

const fs = require("fs");
const path = require("path");

const REFS = [
    ['href="src/css/style.css"', (v) => `href="src/css/style.css?v=${v}"`],
    ['src="src/js/apps.js"', (v) => `src="src/js/apps.js?v=${v}"`],
    ['src="src/js/app.js"', (v) => `src="src/js/app.js?v=${v}"`],
];
const VERSAO_JS = 'const VERSAO = "dev";';
// Tudo que o app.js desenha acima da dobra: as abas (sem elas o cabecalho
// crescia 32 px depois da primeira pintura), "Mais usados" e "Pacotes prontos".
const GRADES = {
    categoryTabs: '<nav class="tabs" id="categoryTabs"></nav>',
    destaqueGrid: '<div class="mini-grid" id="destaqueGrid"></div>',
    packGrid: '<div class="pack-grid" id="packGrid"></div>',
};

function trocarUmaVez(texto, de, para, onde) {
    const n = texto.split(de).length - 1;
    if (n !== 1) throw new Error(`${onde}: esperava 1 ocorrencia de ${de}, achei ${n}`);
    return texto.replace(de, para);
}

function versionar(html, appJs, versao) {
    if (!/^[0-9a-f]{7,40}$/.test(versao)) throw new Error(`versao invalida: ${versao}`);
    const v = versao.slice(0, 12);
    for (const [de, para] of REFS) html = trocarUmaVez(html, de, para(v), "index.html");
    appJs = trocarUmaVez(appJs, VERSAO_JS, `const VERSAO = "${v}";`, "app.js");
    return { html, appJs, v };
}

// Renderiza a home com os scripts do proprio site e devolve o HTML das grades.
function renderizarHome(html, appsJs, appJs) {
    const { JSDOM } = require("jsdom");
    const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://winget.caiomartin.dev/" });
    const { window } = dom;
    window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
    window.eval(`${appsJs}\n;\n${appJs}`);
    window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
    const grades = {};
    for (const id of Object.keys(GRADES)) {
        const el = window.document.getElementById(id);
        if (!el || !el.children.length) throw new Error(`pre-render: #${id} ficou vazio`);
        grades[id] = el.innerHTML;
    }
    window.close();
    return grades;
}

function preRenderizar(html, grades) {
    for (const [id, vazio] of Object.entries(GRADES)) {
        const fecha = vazio.slice(vazio.lastIndexOf("</"));
        html = trocarUmaVez(html, vazio, vazio.replace(`>${fecha}`, `>${grades[id]}${fecha}`), "index.html");
    }
    return html;
}

function publicar(dir, versao) {
    const pIndex = path.join(dir, "index.html");
    const pApp = path.join(dir, "src/js/app.js");
    const pApps = path.join(dir, "src/js/apps.js");
    const r = versionar(fs.readFileSync(pIndex, "utf8"), fs.readFileSync(pApp, "utf8"), versao);
    const grades = renderizarHome(r.html, fs.readFileSync(pApps, "utf8"), r.appJs);
    fs.writeFileSync(pIndex, preRenderizar(r.html, grades));
    fs.writeFileSync(pApp, r.appJs);
    return { versao: r.v, destaques: (grades.destaqueGrid.match(/class="card-mini[" ]/g) || []).length,
             pacotes: (grades.packGrid.match(/class="pack-card[" ]/g) || []).length,
             abas: (grades.categoryTabs.match(/class="tab[" ]/g) || []).length };
}

module.exports = { versionar, renderizarHome, preRenderizar, publicar, REFS, GRADES };

if (require.main === module) {
    const [dir, versao] = process.argv.slice(2);
    if (!dir || !versao) {
        console.error("uso: node scripts/publicar.js <dir-do-site> <versao>");
        process.exit(2);
    }
    const r = publicar(dir, versao);
    console.log(`Publicacao ok: versao ${r.versao}, home pre-renderizada com ${r.abas} abas, ${r.destaques} destaques e ${r.pacotes} pacotes`);
}
