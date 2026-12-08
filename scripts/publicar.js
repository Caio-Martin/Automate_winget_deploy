#!/usr/bin/env node
// Prepara o site montado (_site) para publicar. Roda no deploy, depois do seo.js
// (que gera as paginas de pacote, categoria, programa e a 404).
//
// 1. Versiona os arquivos: toda pagina passa a pedir style.css, apps.js,
//    app.js, pagina.js e os icones com "?v=<commit>", e o app.js recebe a
//    mesma versao para as URLs dos icones que ele monta. Sem isso, a
//    Cloudflare (max-age de 4 h) chegou a entregar o index.html novo com o
//    app.js antigo e a home abriu vazia (07/12/2026).
//
// 2. Pre-renderiza as paginas do app (home, pacotes, categorias): monta cada
//    uma num DOM (jsdom) no endereco dela e copia para o HTML as abas e o
//    <main> ja desenhados. A primeira pintura sai com o tamanho final e o
//    app.js redesenha por cima com o mesmo tamanho. Sem isso a pagina "pulava"
//    (CLS 0,78 no celular).
//
// Uso: node scripts/publicar.js <dir-do-site> <versao>   (versao = SHA do commit)
"use strict";

const fs = require("fs");
const path = require("path");

const SITE = "https://winget.caiomartin.dev";
// Referencias que o index.html precisa ter (exatamente uma de cada).
const REFS = [
    ['href="/src/css/style.css"', (v) => `href="/src/css/style.css?v=${v}"`],
    ['src="/src/js/apps.js"', (v) => `src="/src/js/apps.js?v=${v}"`],
    ['src="/src/js/app.js"', (v) => `src="/src/js/app.js?v=${v}"`],
];
const VERSAO_JS = 'const VERSAO = "dev";';
const MARCA_HASH = "<!-- HASH:STUB -->";
const STUB = "src/assets/bin/winget-toolkit-stub.exe";

// SHA-256 do .exe publicado (o mesmo arquivo para todo mundo; so o nome muda).
// Com vt=true (o deploy conseguiu enviar o arquivo ao VirusTotal), linka a analise.
function blocoHash(sha, vt) {
    if (!/^[0-9a-f]{64}$/.test(sha)) throw new Error(`sha256 invalido: ${sha}`);
    const link = vt
        ? ` <a href="https://www.virustotal.com/gui/file/${sha}" target="_blank" rel="noopener">Ver a análise no VirusTotal</a>.`
        : "";
    return `<p class="script-footnote hash-stub">Para conferir o arquivo baixado, o SHA-256 desta versão é
                    <code>${sha}</code>.${link}</p>`;
}

function aplicarHash(dir, html, vt) {
    const exe = path.join(dir, STUB);
    if (!fs.existsSync(exe)) return html.replace(MARCA_HASH, "");
    const sha = require("crypto").createHash("sha256").update(fs.readFileSync(exe)).digest("hex");
    fs.writeFileSync(`${exe}.sha256`, `${sha}  winget-toolkit-stub.exe\n`);
    return trocarUmaVez(html, MARCA_HASH, blocoHash(sha, vt), "index.html");
}
const TABS_VAZIAS = '<nav class="tabs" id="categoryTabs"></nav>';

function trocarUmaVez(texto, de, para, onde) {
    const n = texto.split(de).length - 1;
    if (n !== 1) throw new Error(`${onde}: esperava 1 ocorrencia de ${de}, achei ${n}`);
    return texto.replace(de, () => para);
}

function validarVersao(versao) {
    if (!/^[0-9a-f]{7,40}$/.test(versao)) throw new Error(`versao invalida: ${versao}`);
    return versao.slice(0, 12);
}

// Qualquer pagina: CSS, scripts e icones locais ganham ?v=.
function versionarPagina(html, v) {
    return html
        .replace(/(href|src)="(\/src\/(?:css\/style\.css|js\/(?:apps|app|pagina)\.js))"/g, `$1="$2?v=${v}"`)
        .replace(/src="(\/src\/assets\/icones\/[A-Za-z0-9-]+\.webp)"/g, `src="$1?v=${v}"`);
}

function versionar(html, appJs, versao) {
    const v = validarVersao(versao);
    for (const [de] of REFS) trocarUmaVez(html, de, "", "index.html");
    html = versionarPagina(html, v);
    appJs = trocarUmaVez(appJs, VERSAO_JS, `const VERSAO = "${v}";`, "app.js");
    return { html, appJs, v };
}

// Renderiza a pagina com os scripts do proprio site, no endereco dela.
function renderizarPagina(html, appsJs, appJs, caminho = "/") {
    const { JSDOM } = require("jsdom");
    const dom = new JSDOM(html, { runScripts: "outside-only", url: SITE + caminho });
    const { window } = dom;
    window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
    window.scrollTo = () => {};
    window.eval(`${appsJs}\n;\n${appJs}`);
    window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
    const d = window.document;
    const tabs = d.getElementById("categoryTabs");
    const main = d.querySelector("main");
    if (!tabs || !tabs.children.length) throw new Error(`pre-render ${caminho}: abas vazias`);
    const r = { tabs: tabs.innerHTML, main: main.innerHTML };
    window.close();
    return r;
}

// Compatibilidade com a primeira versao (so a home).
function renderizarHome(html, appsJs, appJs) {
    return renderizarPagina(html, appsJs, appJs, "/");
}

function preRenderizar(html, r) {
    html = trocarUmaVez(html, TABS_VAZIAS, TABS_VAZIAS.replace("></nav>", `>${r.tabs}</nav>`), "pagina");
    const ini = html.indexOf("<main>");
    const fim = html.indexOf("</main>");
    if (ini < 0 || fim < ini || html.indexOf("<main>", ini + 1) >= 0) throw new Error("pagina sem um <main> unico");
    return html.slice(0, ini + "<main>".length) + r.main + html.slice(fim);
}

function listarPaginas(dir) {
    const saida = [];
    (function andar(sub) {
        for (const nome of fs.readdirSync(path.join(dir, sub))) {
            const rel = path.join(sub, nome);
            const abs = path.join(dir, rel);
            if (fs.statSync(abs).isDirectory()) {
                if (rel !== "src") andar(rel);
            } else if (nome.endsWith(".html")) saida.push(rel);
        }
    })("");
    return saida.sort();
}

// "pacotes/jogos/index.html" -> "/pacotes/jogos/"
function caminhoDaPagina(rel) {
    return "/" + rel.replace(/index\.html$/, "").split(path.sep).join("/");
}

function publicar(dir, versao) {
    const pIndex = path.join(dir, "index.html");
    const pApp = path.join(dir, "src/js/app.js");
    const pApps = path.join(dir, "src/js/apps.js");
    const r = versionar(fs.readFileSync(pIndex, "utf8"), fs.readFileSync(pApp, "utf8"), versao);
    const appsJs = fs.readFileSync(pApps, "utf8");
    fs.writeFileSync(pApp, r.appJs);

    let preRenderizadas = 0;
    let home = null;
    for (const rel of listarPaginas(dir)) {
        const p = path.join(dir, rel);
        let html = rel === "index.html" ? r.html : versionarPagina(fs.readFileSync(p, "utf8"), r.v);
        if (html.includes(MARCA_HASH)) html = aplicarHash(dir, html, process.env.VT_ENVIADO === "1");
        // So as paginas do app (com o app.js) sao pre-renderizadas.
        if (html.includes(`src="/src/js/app.js?v=${r.v}"`)) {
            const render = renderizarPagina(html, appsJs, r.appJs, caminhoDaPagina(rel));
            if (rel === "index.html") home = render;
            html = preRenderizar(html, render);
            preRenderizadas++;
        }
        fs.writeFileSync(p, html);
    }
    const conta = (re) => (home.main.match(re) || []).length;
    return {
        versao: r.v,
        paginas: preRenderizadas,
        destaques: conta(/class="card-mini[" ]/g),
        // Na home so a grade "Pacotes prontos" tem cards (a aba Pacotes fica vazia).
        pacotes: conta(/class="pack-card[" ]/g),
        abas: (home.tabs.match(/class="tab[" ]/g) || []).length,
    };
}

module.exports = { blocoHash, aplicarHash, versionar, versionarPagina, renderizarPagina, renderizarHome, preRenderizar, publicar, listarPaginas, caminhoDaPagina, REFS };

if (require.main === module) {
    const [dir, versao] = process.argv.slice(2);
    if (!dir || !versao) {
        console.error("uso: node scripts/publicar.js <dir-do-site> <versao>");
        process.exit(2);
    }
    const r = publicar(dir, versao);
    console.log(`Publicacao ok: versao ${r.versao}, ${r.paginas} paginas pre-renderizadas; home com ${r.abas} abas, ${r.destaques} destaques e ${r.pacotes} pacotes`);
}
