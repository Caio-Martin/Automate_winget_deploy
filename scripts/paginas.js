#!/usr/bin/env node
// Gera as paginas estaticas do site a partir do catalogo (src/js/apps.js) e
// dos dados do winget (scripts/dados/winget.json). Chamado pelo seo.js no deploy.
//
//   /pacotes/                 lista de pacotes          (mesma pagina do site,
//   /pacotes/<slug>/          um pacote                  com titulo, descricao,
//   /categorias/<slug>/       uma categoria              canonical e JSON-LD proprios)
//   /apps/<slug>/             um programa: comando pronto,
//                             pacotes e programas relacionados
//   /404.html                 pagina de erro com busca
//
// As paginas de pacote e categoria sao copias do index.html: o app.js le o
// endereco e abre a tela certa, e o publicar.js pre-renderiza cada uma.
"use strict";

const fs = require("fs");
const path = require("path");

const SITE = "https://winget.caiomartin.dev";
const MARCADOR = "<!-- SEO:CATALOGO -->";

function esc(s) {
    return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

// JSON-LD dentro de <script>: "</" fecharia a tag antes da hora.
function jsonLd(obj) {
    return `<script type="application/ld+json">\n${JSON.stringify(obj, null, 1).replace(/<\//g, "<\\/")}\n</script>`;
}

function carregarCatalogo(arquivo) {
    const fonte = fs.readFileSync(arquivo, "utf8");
    return new Function(`${fonte}\n;return { APPS, CATEGORIES, PACKS, DESTAQUES, ESSENCIAIS, appsDaCategoria, slugDoApp, enderecoDe, tituloDe };`)();
}

function nomeArquivoIcone(app) {
    return app.id.replace(/[^a-zA-Z0-9]/g, "-");
}

function trocarUmaVez(texto, de, para, onde) {
    const n = texto.split(de).length - 1;
    if (n !== 1) throw new Error(`${onde}: esperava 1 ocorrencia de ${de.slice(0, 60)}, achei ${n}`);
    return texto.replace(de, () => para);
}

// --- Cabecalho de uma pagina derivada do index.html -------------------------
function trocarCabecalho(html, { titulo, descricao, url, ld, onde }) {
    const tag = (re, novo) => {
        const n = (html.match(re) || []).length;
        if (n !== 1) throw new Error(`${onde}: esperava 1 ${re}, achei ${n}`);
        html = html.replace(re, () => novo);
    };
    tag(/<title>[^<]*<\/title>/, `<title>${esc(titulo)}</title>`);
    tag(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(descricao)}" />`);
    tag(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${SITE}${url}" />`);
    tag(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${SITE}${url}" />`);
    tag(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(titulo)}" />`);
    tag(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(descricao)}" />`);
    tag(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(titulo)}" />`);
    tag(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${esc(descricao)}" />`);
    // O JSON-LD do index (WebApplication + FAQ) e da home; a pagina leva o dela.
    const blocos = html.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || [];
    if (!blocos.length) throw new Error(`${onde}: index.html sem JSON-LD`);
    blocos.forEach((b, i) => { html = html.replace(b, i === 0 ? ld.map(jsonLd).join("\n    ") : ""); });
    return html;
}

function migalhas(itens) {
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: itens.map(([nome, url], i) => ({
            "@type": "ListItem", position: i + 1, name: nome, item: SITE + url,
        })),
    };
}

function listaDeApps(nome, apps, cat) {
    return {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: nome,
        numberOfItems: apps.length,
        itemListElement: apps.map((a, i) => ({
            "@type": "ListItem", position: i + 1, name: a.name, url: SITE + cat.enderecoDe("app", a),
        })),
    };
}

// Lista em <noscript> com links: o buscador acha as paginas dos apps mesmo
// sem rodar JavaScript.
function noscriptApps(titulo, apps, cat) {
    return `<noscript><section class="seo-catalogo" aria-label="${esc(titulo)}"><h2>${esc(titulo)}</h2><ul>\n` +
        apps.map((a) => `<li><a href="${cat.enderecoDe("app", a)}">${esc(a.name)}</a>: ${esc(a.desc)}</li>`).join("\n") +
        "\n</ul></section></noscript>";
}

function nomesResumidos(apps, max = 5) {
    const nomes = apps.slice(0, max).map((a) => a.name);
    return apps.length > max ? `${nomes.join(", ")} e mais ${apps.length - max}` : nomes.join(", ").replace(/, ([^,]*)$/, " e $1");
}

function paginaSpa(indexHtml, cat, tipo, item) {
    const url = cat.enderecoDe(tipo, item);
    const titulo = cat.tituloDe(tipo, item);
    let apps, descricao, trilha, nomeLista;
    if (tipo === "pacote") {
        const porId = new Map(cat.APPS.map((a) => [a.id, a]));
        apps = item.apps.map((id) => porId.get(id));
        descricao = `${item.desc} Inclui ${nomesResumidos(apps)}. Baixe um instalador único para o Windows, grátis e sem cadastro.`;
        trilha = [["Início", "/"], ["Pacotes", "/pacotes/"], [item.label, url]];
        nomeLista = `Programas do pacote ${item.label}`;
    } else if (tipo === "pacotes") {
        apps = [];
        descricao = `Pacotes prontos de programas para o Windows: ${cat.PACKS.map((p) => p.label).join(", ")}. Instale cada pacote de uma vez, grátis e sem cadastro.`;
        trilha = [["Início", "/"], ["Pacotes", url]];
    } else {
        apps = cat.appsDaCategoria(item.key);
        descricao = item.key === "all"
            ? `Os ${apps.length} programas do WinGet Toolkit, testados no Windows 11. Marque os que quiser e instale tudo de uma vez pelo winget.`
            : `${apps.length} programas de ${item.label.toLowerCase()} para instalar no Windows de uma vez: ${nomesResumidos(apps)}. Grátis e sem cadastro.`;
        trilha = [["Início", "/"], [item.label, url]];
        nomeLista = `${item.label}: programas`;
    }
    const ld = [migalhas(trilha)];
    if (apps.length) ld.push(listaDeApps(nomeLista, apps, cat));
    let html = trocarCabecalho(indexHtml, { titulo, descricao, url, ld, onde: url });
    const noscript = tipo === "pacotes"
        ? `<noscript><section class="seo-catalogo"><h2>Pacotes prontos</h2><ul>\n${cat.PACKS.map((p) =>
            `<li><a href="${cat.enderecoDe("pacote", p)}">${esc(p.label)}</a>: ${esc(p.desc)}</li>`).join("\n")}\n</ul></section></noscript>`
        : noscriptApps(nomeLista, apps, cat);
    return { url, html: trocarUmaVez(html, MARCADOR, noscript, url) };
}

// --- Pagina de um programa ---------------------------------------------------
// Cabecalho e rodape vem do index.html, para as paginas nao divergirem dele.
function moldura(indexHtml) {
    const rodape = indexHtml.match(/<footer class="site-footer">[\s\S]*?<\/footer>/);
    const tema = indexHtml.match(/<button class="icon-btn theme-toggle"[\s\S]*?<\/button>/);
    const head = indexHtml.match(/<head>([\s\S]*?)<\/head>/);
    if (!rodape || !tema || !head) throw new Error("index.html sem rodape, botao de tema ou head");
    const icones = head[1].match(/ {4}<link rel="(icon|apple-touch-icon|manifest|preload)"[^>]*>/g).join("\n");
    return { rodape: rodape[0], tema: tema[0], icones };
}

function cabecalhoSimples(m, cat, categoriaAtiva) {
    const abas = [{ key: "home", label: "Início", url: "/" },
        ...cat.CATEGORIES.filter((c) => c.key !== "all" && c.menu !== false).map((c) => ({ key: c.key, label: c.label, url: cat.enderecoDe("categoria", c) })),
        { key: "packs", label: "Pacotes", url: "/pacotes/" },
        ...cat.CATEGORIES.filter((c) => c.key === "all").map((c) => ({ key: c.key, label: c.label, url: cat.enderecoDe("categoria", c) }))];
    return `<header class="topbar">
        <div class="topbar-dark">
            <div class="topbar-inner">
                <a class="brand" href="/">
                    <img class="brand-logo" src="/src/assets/brand/logo.svg" width="77" height="72" alt="" />
                    <div><p class="brand-name"><span class="brand-prompt" aria-hidden="true">PS&gt;</span> WinGet Toolkit</p><p class="brand-tagline">Escolha os programas e instale tudo de uma vez, com o winget.</p></div>
                </a>
                ${m.tema}
            </div>
            <div class="search-row">
                <form class="search-box" action="/" method="get" role="search">
                    <svg class="search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="20.5" y2="20.5"></line></svg>
                    <input type="search" name="q" placeholder="Buscar programa ou categoria..." autocomplete="off" aria-label="Buscar programa ou categoria" />
                </form>
            </div>
        </div>
        <div class="tabs-row">
            <nav class="tabs" aria-label="Categorias">${abas.map((a) =>
                `<a class="tab${a.key === categoriaAtiva ? " active" : ""}" href="${a.url}"><span>${esc(a.label)}</span></a>`).join("")}</nav>
        </div>
    </header>`;
}

// CSP das paginas fora do app: a busca e um formulario GET para a home.
const CSP_PAGINA = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; manifest-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'";

function documento({ titulo, descricao, url, ld, corpo, m, indexar = true }) {
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${esc(titulo)}</title>
    <meta http-equiv="Content-Security-Policy" content="${CSP_PAGINA}" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <meta name="description" content="${esc(descricao)}" />
    <meta name="robots" content="${indexar ? "index, follow, max-image-preview:large" : "noindex"}" />
    <meta name="theme-color" content="#0b0e14" />
${url ? `    <link rel="canonical" href="${SITE}${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="WinGet Toolkit" />
    <meta property="og:locale" content="pt_BR" />
    <meta property="og:title" content="${esc(titulo)}" />
    <meta property="og:description" content="${esc(descricao)}" />
    <meta property="og:url" content="${SITE}${url}" />
    <meta property="og:image" content="${SITE}/src/assets/brand/og-image.jpg" />
    <meta name="twitter:card" content="summary_large_image" />
` : ""}    ${(ld || []).map(jsonLd).join("\n    ")}
${m.icones}
    <script src="/src/js/tema.js"></script>
    <link rel="stylesheet" href="/src/css/style.css" />
</head>
<body>
    ${corpo}
    ${m.rodape}
    <script src="/src/js/pagina.js"></script>
</body>
</html>
`;
}

function paginaApp(app, cat, detalhes, coletadoEm, m) {
    const url = cat.enderecoDe("app", app);
    const categoria = cat.CATEGORIES.find((c) => c.key === app.category);
    const d = detalhes[app.id] || {};
    const fonte = app.source || "winget";
    const sufixoFonte = fonte === "winget" ? "" : ` --source ${fonte}`;
    const cmdInstalar = `winget install -e --id ${app.id}${sufixoFonte}`;
    const cmdAtualizar = `winget upgrade -e --id ${app.id}${sufixoFonte}`;
    const pacotes = cat.PACKS.filter((p) => p.apps.includes(app.id));
    const vizinhos = cat.APPS.filter((a) => a.category === app.category && a.id !== app.id).slice(0, 8);
    const titulo = cat.tituloDe("app", app);
    const descricao = `Instale o ${app.name}${app.pub ? ` (${app.pub})` : ""} no Windows pelo winget: comando pronto ou instalador junto com outros programas. ${app.desc}. Grátis e sem cadastro.`;
    const site = d.site || d.siteFabricante;
    const icone = (a) => `<img src="/src/assets/icones/${nomeArquivoIcone(a)}.webp" alt="" width="96" height="96" loading="lazy" decoding="async" />`;
    const ld = [
        migalhas([["Início", "/"], [categoria.label, cat.enderecoDe("categoria", categoria)], [app.name, url]]),
        {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: app.name,
            description: app.desc,
            operatingSystem: "Windows 10, Windows 11",
            applicationCategory: app.category === "dev" ? "DeveloperApplication" : app.category === "media" ? "MultimediaApplication" : "UtilitiesApplication",
            url: SITE + url,
            image: `${SITE}/src/assets/icones/${nomeArquivoIcone(app)}.webp`,
            ...(d.versao ? { softwareVersion: d.versao } : {}),
            ...(app.pub ? { publisher: { "@type": "Organization", name: d.fabricante || app.pub } } : {}),
            ...(site ? { sameAs: [site] } : {}),
        },
    ];
    const caixaComando = (id, rotulo, cmd) => `
                <div class="cmd-box">
                    <span class="cmd-rotulo">${rotulo}</span>
                    <code id="${id}">${esc(cmd)}</code>
                    <button class="btn btn-sm" type="button" data-copiar="${id}">Copiar</button>
                </div>`;
    const corpo = `${cabecalhoSimples(m, cat, app.category)}

    <main class="app-page">
        <nav class="migalhas" aria-label="Você está em">
            <a href="/">Início</a> <span aria-hidden="true">›</span>
            <a href="${cat.enderecoDe("categoria", categoria)}">${esc(categoria.label)}</a> <span aria-hidden="true">›</span>
            <span aria-current="page">${esc(app.name)}</span>
        </nav>

        <section class="app-hero">
            <span class="card-icon app-hero-icon" aria-hidden="true">${icone(app).replace(' loading="lazy"', "")}</span>
            <div class="app-hero-info">
                <h1>${esc(app.name)}</h1>
                ${app.pub ? `<p class="app-pub">${esc(app.pub)}</p>` : ""}
                <p class="app-desc">${esc(app.desc)}.</p>
            </div>
            <div class="app-hero-acoes">
                <button class="btn btn-primary" id="appSelBtn" type="button" data-app-id="${esc(app.id)}">Adicionar à seleção</button>
                <a class="btn btn-ghost" id="appGerarLink" href="/?instalar=1">Gerar instalador</a>
            </div>
        </section>

        <section class="app-secao">
            <h2>Instalar pelo terminal</h2>
            <p class="app-secao-sub">Cole no PowerShell ou no Prompt de Comando. Para instalar vários programas de uma vez, marque-os no site e baixe um instalador só.</p>
            ${caixaComando("cmdInstalar", "Instalar", cmdInstalar)}
            ${caixaComando("cmdAtualizar", "Atualizar", cmdAtualizar)}
        </section>
${pacotes.length ? `
        <section class="app-secao">
            <h2>Pacotes com o ${esc(app.name)}</h2>
            <ul class="app-links">
                ${pacotes.map((p) => `<li><a href="${cat.enderecoDe("pacote", p)}">${esc(p.label)}</a> <span>${p.apps.length} programas</span></li>`).join("\n                ")}
            </ul>
        </section>
` : ""}
        <section class="app-secao">
            <h2>Mais em ${esc(categoria.label)}</h2>
            <ul class="app-vizinhos">
                ${vizinhos.map((a) => `<li><a href="${cat.enderecoDe("app", a)}"><span class="card-icon" aria-hidden="true">${icone(a)}</span><span>${esc(a.name)}</span></a></li>`).join("\n                ")}
            </ul>
            <p><a class="link-forte" href="${cat.enderecoDe("categoria", categoria)}">Ver todos de ${esc(categoria.label)} →</a></p>
        </section>
    </main>`;
    return { url, html: documento({ titulo, descricao, url, ld, corpo, m }) };
}

// --- Guias -------------------------------------------------------------------
// Conteudo em scripts/dados/guias.js. "app:<ID>" e "pacote:<slug>" viram o
// endereco da pagina; ID ou slug inexistente derruba o build.
function resolverLinks(html, cat, onde) {
    return html.replace(/href="(app|pacote):([^"]+)"/g, (_, tipo, chave) => {
        const item = tipo === "app" ? cat.APPS.find((a) => a.id === chave) : cat.PACKS.find((p) => p.slug === chave);
        if (!item) throw new Error(`${onde}: ${tipo} inexistente no guia: ${chave}`);
        return `href="${cat.enderecoDe(tipo, item)}"`;
    });
}

function paginaGuia(g, cat, m, publicado) {
    const url = `/guias/${g.slug}/`;
    const titulo = `${g.tituloPagina} | WinGet Toolkit`;
    const secoes = g.secoes.map((s) => {
        const partes = [`<h2>${esc(s.h2)}</h2>`];
        if (s.lista) partes.push(`<ul>${s.lista.map((l) => `<li>${l}</li>`).join("")}</ul>`);
        (s.html || []).forEach((h) => partes.push(`<p>${h}</p>`));
        return `<section class="guia-secao">${partes.join("\n")}</section>`;
    }).join("\n        ");
    const ld = [
        migalhas([["Início", "/"], ["Guias", "/guias/"], [g.titulo, url]]),
        {
            "@context": "https://schema.org",
            "@type": "Article",
            headline: g.titulo,
            description: g.descricao,
            inLanguage: "pt-BR",
            datePublished: publicado,
            dateModified: publicado,
            mainEntityOfPage: SITE + url,
            author: { "@type": "Person", name: "Caio Martin do Nascimento", url: "https://caiomartin.dev" },
        },
    ];
    const corpo = `${cabecalhoSimples(m, cat, null)}

    <main class="app-page guia">
        <nav class="migalhas" aria-label="Você está em">
            <a href="/">Início</a> <span aria-hidden="true">›</span>
            <a href="/guias/">Guias</a> <span aria-hidden="true">›</span>
            <span aria-current="page">${esc(g.titulo)}</span>
        </nav>
        <h1>${esc(g.titulo)}</h1>
        <p class="guia-resumo">${esc(g.resumo)}</p>
        ${resolverLinks(secoes, cat, url)}
        <p class="guia-acao"><a class="btn btn-primary" href="/">Escolher os programas</a></p>
    </main>`;
    return { url, html: documento({ titulo, descricao: g.descricao, url, ld, corpo, m }) };
}

function indiceGuias(guias, cat, m) {
    const url = "/guias/";
    const corpo = `${cabecalhoSimples(m, cat, null)}

    <main class="app-page guia">
        <nav class="migalhas" aria-label="Você está em">
            <a href="/">Início</a> <span aria-hidden="true">›</span> <span aria-current="page">Guias</span>
        </nav>
        <h1>Guias</h1>
        <ul class="guia-lista">
            ${guias.map((g) => `<li><a href="/guias/${g.slug}/">${esc(g.titulo)}</a><p>${esc(g.resumo)}</p></li>`).join("\n            ")}
        </ul>
    </main>`;
    return {
        url,
        html: documento({
            titulo: "Guias: formatar o PC e instalar programas no Windows | WinGet Toolkit",
            descricao: "Guias em português para preparar um PC com Windows: o que instalar depois de formatar e como manter tudo atualizado.",
            url, ld: [migalhas([["Início", "/"], ["Guias", url]])], corpo, m,
        }),
    };
}

function pagina404(cat, m) {
    const corpo = `${cabecalhoSimples(m, cat, null)}

    <main class="app-page pagina-404">
        <h1>Página não encontrada</h1>
        <p>O endereço pode ter mudado ou ter sido digitado errado. Busque o programa ou volte para o início.</p>
        <form class="busca-404" action="/" method="get" role="search">
            <input type="search" name="q" placeholder="Nome do programa" aria-label="Nome do programa" />
            <button class="btn btn-primary" type="submit">Buscar</button>
        </form>
        <ul class="app-links">
            <li><a href="/">Início</a></li>
            <li><a href="/pacotes/">Pacotes prontos</a></li>
            <li><a href="${cat.enderecoDe("categoria", cat.CATEGORIES.find((c) => c.key === "all"))}">Todos os programas</a></li>
        </ul>
    </main>`;
    return documento({ titulo: "Página não encontrada | WinGet Toolkit", descricao: "Página não encontrada no WinGet Toolkit.", url: null, ld: [], corpo, m, indexar: false });
}

// --- Catalogo completo: paginas dos pacotes mais usados ------------------------
// Os N primeiros de scripts/dados/winget-principais.json (ordem de uso) ganham
// pagina em /winget/<id em minusculas>/. Nome e fabricante vem do indice do
// winget gerado no build (src/dados/winget-indice.json); sem o indice, nada e
// gerado (os testes locais rodam sem ele).
// Sem limite: todos os principais com icone (fora os curados) ganham pagina.
const MAX_PAGINAS_WINGET = Infinity;
const milhar = (n) => n.toLocaleString("pt-BR");
const enderecoWinget = (id) => `/winget/${id.toLowerCase()}/`;
const cssSafe = (s) => s.replace(/[^a-zA-Z0-9]/g, "-");

function pacotesWinget(dirSite, raizRepo, cat) {
    const arqIndice = path.join(dirSite, "src/dados/winget-indice.json");
    if (!fs.existsSync(arqIndice)) return [];
    const indice = new Map(JSON.parse(fs.readFileSync(arqIndice, "utf8")).pacotes.map((p) => [p[0], p]));
    const curados = new Set(cat.APPS.map((a) => a.id));
    const principais = JSON.parse(fs.readFileSync(path.join(raizRepo, "scripts/dados/winget-principais.json"), "utf8")).pacotes;
    const out = [];
    for (const p of principais) {
        const linha = indice.get(p.id);
        if (!linha || curados.has(p.id)) continue;
        if (!fs.existsSync(path.join(raizRepo, "src/assets/icones-winget", `${cssSafe(p.id)}.webp`))) continue;
        out.push({ id: p.id, name: linha[1], pub: linha[3] || p.pub || "", linha });
        if (out.length === MAX_PAGINAS_WINGET) break;
    }
    return out;
}

function paginaWinget(pk, i, todos, cat, m) {
    const url = enderecoWinget(pk.id);
    const titulo = `${pk.name}: instalar pelo winget no Windows | WinGet Toolkit`;
    const descricao = `Instale o ${pk.name}${pk.pub ? ` (${pk.pub})` : ""} no Windows pelo winget: comando pronto ou instalador junto com outros programas. Grátis e sem cadastro.`;
    const icone = (p, lazy = true) => `<img src="/src/assets/icones-winget/${cssSafe(p.id)}.webp" alt="" width="96" height="96"${lazy ? ' loading="lazy"' : ""} decoding="async" />`;
    const vizinhos = todos.slice(Math.max(0, i - 4), i).concat(todos.slice(i + 1, i + 5));
    const ld = [
        migalhas([["Início", "/"], ["Catálogo do winget", "/winget/"], [pk.name, url]]),
        {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: pk.name,
            operatingSystem: "Windows 10, Windows 11",
            applicationCategory: "UtilitiesApplication",
            url: SITE + url,
            image: `${SITE}/src/assets/icones-winget/${cssSafe(pk.id)}.webp`,
            ...(pk.pub ? { publisher: { "@type": "Organization", name: pk.pub } } : {}),
        },
    ];
    const caixa = (id, rotulo, cmd) => `
                <div class="cmd-box">
                    <span class="cmd-rotulo">${rotulo}</span>
                    <code id="${id}">${esc(cmd)}</code>
                    <button class="btn btn-sm" type="button" data-copiar="${id}">Copiar</button>
                </div>`;
    // Mesma linha do indice que o app guarda em localStorage (extras).
    const extra = JSON.stringify([pk.id, pk.name, "", pk.pub, pk.linha[4] ?? i, 1]);
    const corpo = `${cabecalhoSimples(m, cat, null)}

    <main class="app-page">
        <nav class="migalhas" aria-label="Você está em">
            <a href="/">Início</a> <span aria-hidden="true">›</span>
            <a href="/winget/">Catálogo do winget</a> <span aria-hidden="true">›</span>
            <span aria-current="page">${esc(pk.name)}</span>
        </nav>

        <section class="app-hero">
            <span class="card-icon app-hero-icon" aria-hidden="true">${icone(pk, false)}</span>
            <div class="app-hero-info">
                <h1>${esc(pk.name)}</h1>
                ${pk.pub ? `<p class="app-pub">${esc(pk.pub)}</p>` : ""}
                <p class="app-desc">Pacote <code>${esc(pk.id)}</code> do repositório oficial do winget. Ele não está na nossa lista testada: o instalador mostra no fim se ele instalou.</p>
            </div>
            <div class="app-hero-acoes">
                <button class="btn btn-primary" id="appSelBtn" type="button" data-app-id="${esc(pk.id)}" data-extra="${esc(extra)}">Adicionar à seleção</button>
                <a class="btn btn-ghost" id="appGerarLink" href="/?instalar=1">Gerar instalador</a>
            </div>
        </section>

        <section class="app-secao">
            <h2>Instalar pelo terminal</h2>
            <p class="app-secao-sub">Cole no PowerShell ou no Prompt de Comando. Para instalar vários programas de uma vez, marque-os no site e baixe um instalador só.</p>
            ${caixa("cmdInstalar", "Instalar", `winget install -e --id ${pk.id}`)}
            ${caixa("cmdAtualizar", "Atualizar", `winget upgrade -e --id ${pk.id}`)}
        </section>

        <section class="app-secao">
            <h2>Outros pacotes muito usados</h2>
            <ul class="app-vizinhos">
                ${vizinhos.map((v) => `<li><a href="${enderecoWinget(v.id)}"><span class="card-icon" aria-hidden="true">${icone(v)}</span><span>${esc(v.name)}</span></a></li>`).join("\n                ")}
            </ul>
            <p><a class="link-forte" href="/winget/">Ver os ${milhar(todos.length)} pacotes →</a></p>
        </section>
    </main>`;
    return { url, html: documento({ titulo, descricao, url, ld, corpo, m }) };
}

function indiceWinget(todos, cat, m) {
    const url = "/winget/";
    const corpo = `${cabecalhoSimples(m, cat, null)}

    <main class="app-page">
        <nav class="migalhas" aria-label="Você está em">
            <a href="/">Início</a> <span aria-hidden="true">›</span> <span aria-current="page">Catálogo do winget</span>
        </nav>
        <h1>Os ${milhar(todos.length)} pacotes mais usados do winget</h1>
        <p class="guia-resumo">Do mais para o menos usado. Abra um pacote para copiar o comando ou juntar com outros programas num instalador só.</p>
        <ul class="app-vizinhos winget-lista">
            ${todos.map((v) => `<li><a href="${enderecoWinget(v.id)}"><span>${esc(v.name)}</span></a></li>`).join("\n            ")}
        </ul>
    </main>`;
    return {
        url,
        html: documento({
            titulo: `Os ${milhar(todos.length)} pacotes mais usados do winget | WinGet Toolkit`,
            descricao: `Lista dos ${milhar(todos.length)} pacotes mais usados do catálogo oficial do winget, com o comando de instalação de cada um e instalador junto com outros programas.`,
            url, ld: [migalhas([["Início", "/"], ["Catálogo do winget", url]])], corpo, m,
        }),
    };
}

// Gera tudo dentro de dirSite. indexHtml = index.html ainda com o marcador
// SEO:CATALOGO. Devolve os enderecos gerados (para o sitemap).
function gerarPaginas(dirSite, indexHtml, raizRepo = path.join(__dirname, "..")) {
    const cat = carregarCatalogo(path.join(raizRepo, "src/js/apps.js"));
    const { coletadoEm, pacotes: detalhes } = JSON.parse(fs.readFileSync(path.join(raizRepo, "scripts/dados/winget.json"), "utf8"));
    const m = moldura(indexHtml);
    const paginas = [
        paginaSpa(indexHtml, cat, "pacotes", null),
        ...cat.PACKS.map((p) => paginaSpa(indexHtml, cat, "pacote", p)),
        ...cat.CATEGORIES.map((c) => paginaSpa(indexHtml, cat, "categoria", c)),
        ...cat.APPS.map((a) => paginaApp(a, cat, detalhes, coletadoEm, m)),
    ];
    const { GUIAS, PUBLICADO } = require(path.join(raizRepo, "scripts/dados/guias.js"));
    paginas.push(indiceGuias(GUIAS, cat, m), ...GUIAS.map((g) => paginaGuia(g, cat, m, PUBLICADO)));
    const winget = pacotesWinget(dirSite, raizRepo, cat);
    if (winget.length) paginas.push(indiceWinget(winget, cat, m), ...winget.map((pk, i) => paginaWinget(pk, i, winget, cat, m)));
    const vistos = new Set();
    for (const p of paginas) {
        if (vistos.has(p.url)) throw new Error(`endereco repetido: ${p.url}`);
        vistos.add(p.url);
        const destino = path.join(dirSite, p.url, "index.html");
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        fs.writeFileSync(destino, p.html);
    }
    fs.writeFileSync(path.join(dirSite, "404.html"), pagina404(cat, m));
    return paginas.map((p) => p.url);
}

module.exports = { gerarPaginas, carregarCatalogo, trocarCabecalho, SITE, CSP_PAGINA, MAX_PAGINAS_WINGET, enderecoWinget };
