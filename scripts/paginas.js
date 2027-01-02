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

// JSON-LD dentro de <script>: "</" fecharia a tag antes da hora, e "<!--" ou
// "<script" mudam o jeito do navegador ler o bloco. \u003c e o mesmo "<" em JSON.
function jsonLd(obj) {
    return `<script type="application/ld+json">\n${JSON.stringify(obj, null, 1).replace(/</g, "\\u003c")}\n</script>`;
}

// --- Titulos e descricoes ----------------------------------------------------
// O Google corta o titulo perto de 60 caracteres e a description perto de 155.
const TITULO_MAX = 60;
const DESCRICAO_MAX = 155;
const MARCA = " | WinGet Toolkit";

// Corta em palavra, com reticencias.
function cortarPalavra(s, max) {
    if (s.length <= max) return s;
    let t = s.slice(0, max - 1);
    const espaco = t.lastIndexOf(" ");
    if (espaco > max / 2) t = t.slice(0, espaco);
    return `${t.replace(/[\s,;:.(–—-]+$/, "")}…`;
}

// Frases inteiras enquanto couberem; se nem a primeira cabe, corta em palavra.
function caber(texto, max = DESCRICAO_MAX) {
    if (texto.length <= max) return texto;
    let out = "";
    for (const frase of texto.split(/(?<=[.!?])\s+/)) {
        const prox = out ? `${out} ${frase}` : frase;
        if (prox.length > max) break;
        out = prox;
    }
    return out || cortarPalavra(texto, max);
}

// Primeira opcao que cabe; a ultima e cortada se precisar.
function primeiraQueCabe(opcoes, max) {
    return opcoes.find((o) => o.length <= max) || cortarPalavra(opcoes[opcoes.length - 1], max);
}

// Nome comprido: o trecho antes do primeiro " - ", ": ", " (" etc. Se esse
// trecho nao tem o fim do ID e outro tem ("Kubernetes - Minikube - A Local..."
// com ID Kubernetes.minikube), junta os dois: "Kubernetes Minikube".
const SEPARADOR_NOME = / [-–—|] |: | \(|\) |, /;
const soLetras = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
function nomeCurto(nome, id = "") {
    const partes = nome.split(SEPARADOR_NOME).map((p) => p.replace(/\)$/, "").trim()).filter(Boolean);
    if (partes.length < 2 || partes[0].length < 3) return nome;
    const fim = soLetras(id.split(".").pop() || "");
    if (fim.length >= 3 && !soLetras(partes[0]).includes(fim)) {
        const outra = partes.slice(1).find((p) => soLetras(p).includes(fim) && p.length <= 30);
        if (outra) return `${partes[0]} ${outra}`;
    }
    return partes[0];
}

// "Instalar X no Windows pelo winget", com a marca so se couber. X = nome +
// diferencial (" 3", " (beta)", " (Teradata)").
function tituloPrograma(nome, dif = "", id = "") {
    const modelos = (x) => [`Instalar ${x} no Windows pelo winget${MARCA}`, `Instalar ${x} no Windows pelo winget`, `Instalar ${x} pelo winget`];
    const curto = nomeCurto(nome, id);
    const t = [...modelos(nome + dif), ...modelos(curto + dif)].find((o) => o.length <= TITULO_MAX);
    if (t) return t;
    // Nao cabe nem curto: corta o nome (e o diferencial, se for longo), mas o
    // diferencial continua inteiro entre parenteses.
    const ini = "Instalar ", fim = " pelo winget";
    const espaco = TITULO_MAX - ini.length - fim.length;
    let n = curto, d = dif;
    if (n.length + d.length > espaco) {
        const maxDif = Math.max(14, espaco - Math.min(n.length, 20));
        if (d.length > maxDif) d = ` (${cortarPalavra(d.replace(/^ \(?|\)$/g, ""), maxDif - 3)})`;
        n = cortarPalavra(n, espaco - d.length);
    }
    return `${ini}${n}${d}${fim}`;
}

const chaveNome = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

// Fabricante com o escape do manifesto sem a barra ("u817Eu8BAF...", "Rafau0142"):
// mesma regra do decodificar_escapes de scripts/indice-winget.py (o indice ja
// chega decodificado; isto cobre o pub cru de winget-principais.json). Se nao
// der para decodificar, zera: nunca vai cru para title/h1/diferencial.
const SO_ESCAPE = /^(u[0-9A-Fa-f]{4})+$/;
function decodificarFabricante(texto) {
    let s = String(texto || "");
    if ([...s.matchAll(/u([0-9A-F]{4})/g)].some((m) => parseInt(m[1], 16) >= 0x80)) {
        s = s.replace(/u([0-9A-F]{4})/g, (t, h) => (parseInt(h, 16) >= 0x80 ? String.fromCharCode(parseInt(h, 16)) : t))
            .replace(/x([A-F][0-9A-F])/g, (t, h) => String.fromCharCode(parseInt(h, 16)))
            .replace(/u[0-9A-F]{1,3}$/, "")
            .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
            .replace(/[\u0080-\u009f\u200b-\u200f\u2018-\u201f\u2028-\u202e\u2060-\u206f\ufeff]/g, "")
            .trim();
        if (/[\ud800-\udfff\ufffd]/.test(s)) return "";
    }
    return SO_ESCAPE.test(s) ? "" : s;
}

// Programas com o mesmo nome (curados + /winget/) ganham um diferencial tirado
// do ID: o pedaco que sobra depois do comum ("GIMP 3", "OpenTofu (beta)") ou o
// fabricante quando o ID e de outro dono ("Loom (Teradata)"). O curado fica com
// o nome puro. itens: [{ id, name, pub, curado }] na ordem de uso.
function diferenciais(itens) {
    const grupos = new Map();
    for (const it of itens) {
        const k = chaveNome(it.name);
        if (!grupos.has(k)) grupos.set(k, []);
        grupos.get(k).push(it);
    }
    const dif = new Map();
    const formatar = (segs) => {
        let s = "";
        segs.forEach((g, i) => { s += i === 0 ? g : (/^\d+$/.test(segs[i - 1]) && /^\d+$/.test(g) ? "." : " ") + g; });
        return /^\d/.test(s) ? ` ${s}` : ` (${s})`;
    };
    for (const g of grupos.values()) {
        if (g.length < 2) continue;
        const segs = g.map((it) => it.id.split("."));
        const donos = new Set(segs.map((s) => s[0].toLowerCase()));
        let comum = 0;
        // Numero de versao fica inteiro no diferencial ("9.5", nao "5").
        while (segs.every((s) => s.length > comum && s[comum].toLowerCase() === segs[0][comum].toLowerCase()) && !/^\d+$/.test(segs[0][comum])) comum++;
        const pubs = new Set(g.map((it) => chaveNome(it.pub || "")));
        let puroUsado = g.some((it) => it.curado);
        for (const [i, it] of g.entries()) {
            if (it.curado) { dif.set(it.id, ""); continue; }
            const resto = segs[i].slice(comum);
            if (donos.size === 1 && resto.length) dif.set(it.id, formatar(resto));
            else if (donos.size === 1 && !puroUsado) { dif.set(it.id, ""); puroUsado = true; }
            else if (donos.size > 1 && it.pub && !SO_ESCAPE.test(it.pub) && !/u[0-9A-F]{4}/.test(it.pub) && pubs.size === g.length && chaveNome(it.pub) !== chaveNome(it.name)) dif.set(it.id, ` (${it.pub})`);
            else dif.set(it.id, ` (${it.id})`);
        }
    }
    // Sobrou repetido (ex.: "GIMP 3" ja e o nome de outro): usa o ID.
    const vistos = new Map();
    for (const it of itens) {
        const k = chaveNome(it.name + (dif.get(it.id) || ""));
        if (vistos.has(k) && !it.curado) dif.set(it.id, ` (${it.id})`);
        else vistos.set(k, it.id);
    }
    return dif;
}

// Variacao estavel por ID: as descriptions nao saem todas com o mesmo miolo.
function hashTexto(s) {
    let h = 2166136261;
    for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
    return h;
}

function descricaoWinget(pk) {
    // Fabricante so se ainda nao estiver no nome ("Loom (Loomd)").
    const quem = pk.pub && !chaveNome(pk.rotulo).includes(chaveNome(pk.pub)) ? ` (${pk.pub})` : "";
    const cmd = `winget install -e --id ${pk.id}`;
    const modelos = [
        (n, q) => `Instalar ${n}${q} no Windows: copie ${cmd} ou junte com outros programas num instalador só.`,
        (n, q) => `Comando do winget para instalar ${n}${q}: ${cmd}. Também dá para juntar com outros programas.`,
        (n, q) => `Como instalar ${n}${q} pelo winget: o ID do pacote é ${pk.id}. Copie o comando ou gere um instalador .exe com outros programas.`,
        (n, q) => `${n}${q} no Windows 10 e 11: ${cmd}, pronto para copiar, ou num instalador com vários programas.`,
    ];
    const m = modelos[hashTexto(pk.id) % modelos.length];
    const curto = nomeCurto(pk.name, pk.id) + pk.rotulo.slice(pk.name.length);
    const nomes = curto === pk.rotulo ? [pk.rotulo] : [pk.rotulo, curto];
    return primeiraQueCabe([...nomes.flatMap((n) => [m(n, quem), m(n, "")]), ...modelos.flatMap((f) => [f(curto, quem), f(curto, "")]),
        `Instalar ${curto} no Windows pelo winget: ${cmd}. Também num instalador com outros programas.`,
        `Instalar ${curto} no Windows pelo winget: ${cmd}.`], DESCRICAO_MAX);
}

function carregarCatalogo(arquivo) {
    const fonte = fs.readFileSync(arquivo, "utf8");
    return new Function(`${fonte}\n;return { APPS, CATEGORIES, PACKS, DESTAQUES, ESSENCIAIS, CONHECIDOS, conhecidoDe, SUFIXO_IDIOMA, appsDaCategoria, slugDoApp, enderecoDe, tituloDe };`)();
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
        descricao = primeiraQueCabe([5, 4, 3, 2].flatMap((n) => [
            `${item.desc} Inclui ${nomesResumidos(apps, n)}. Baixe um instalador único para o Windows, grátis e sem cadastro.`,
            `${item.desc} Inclui ${nomesResumidos(apps, n)}. Um instalador só, grátis.`,
        ]).concat([caber(item.desc)]), DESCRICAO_MAX);
        trilha = [["Início", "/"], ["Pacotes", "/pacotes/"], [item.label, url]];
        nomeLista = `Programas do pacote ${item.label}`;
    } else if (tipo === "pacotes") {
        apps = [];
        descricao = primeiraQueCabe([cat.PACKS.length, 6, 5, 4].map((n) => {
            const nomes = cat.PACKS.slice(0, n).map((p) => p.label);
            const lista = n < cat.PACKS.length ? `${nomes.join(", ")} e outros` : nomes.join(", ").replace(/, ([^,]*)$/, " e $1");
            return `Pacotes prontos de programas para o Windows: ${lista}. Instale cada pacote de uma vez, grátis e sem cadastro.`;
        }), DESCRICAO_MAX);
        trilha = [["Início", "/"], ["Pacotes", url]];
    } else {
        apps = cat.appsDaCategoria(item.key);
        descricao = item.key === "all"
            ? `Os ${apps.length} programas do WinGet Toolkit, testados no Windows 11. Marque os que quiser e instale tudo de uma vez pelo winget.`
            : primeiraQueCabe([5, 4, 3, 2].map((n) =>
                `${apps.length} programas de ${item.label.toLowerCase()} para instalar no Windows de uma vez: ${nomesResumidos(apps, n)}. Grátis e sem cadastro.`), DESCRICAO_MAX);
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
// A imagem e a mesma da home (og-image.jpg, 1200x630); o texto alternativo tambem.
const OG_ALT = "WinGet Toolkit: escolha os programas e instale tudo de uma vez no Windows";

// canonica: endereco de outra pagina quando esta e so uma variante dela (S04:
// idiomas do Firefox/Thunderbird). A pagina continua existindo, fora do sitemap.
function documento({ titulo, descricao, url, ld, corpo, m, indexar = true, tipoOg = "website", canonica = null }) {
    const oficial = canonica || url;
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
${url ? `    <link rel="canonical" href="${SITE}${oficial}" />
    <meta property="og:type" content="${tipoOg}" />
    <meta property="og:site_name" content="WinGet Toolkit" />
    <meta property="og:locale" content="pt_BR" />
    <meta property="og:title" content="${esc(titulo)}" />
    <meta property="og:description" content="${esc(descricao)}" />
    <meta property="og:url" content="${SITE}${oficial}" />
    <meta property="og:image" content="${SITE}/src/assets/brand/og-image.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${OG_ALT}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(titulo)}" />
    <meta name="twitter:description" content="${esc(descricao)}" />
    <meta name="twitter:image" content="${SITE}/src/assets/brand/og-image.jpg" />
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

// Categoria do schema.org pela categoria do catalogo (as que tem equivalente).
const CATEGORIA_LD = { dev: "DeveloperApplication", media: "MultimediaApplication", browsers: "BrowserApplication", comm: "CommunicationApplication", gov: "FinanceApplication" };

// Licencas que o winget informa e que sao, de fato, gratuitas.
const LICENCA_LIVRE = /^(freeware|free|mit|apache|gpl|lgpl|agpl|bsd|mpl|isc|unlicense|zlib|cc0|epl|0bsd)\b/i;

function paginaApp(app, cat, detalhes, coletadoEm, m, extra = {}) {
    const url = cat.enderecoDe("app", app);
    const categoria = cat.CATEGORIES.find((c) => c.key === app.category);
    const d = detalhes[app.id] || {};
    const fonte = app.source || "winget";
    const sufixoFonte = fonte === "winget" ? "" : ` --source ${fonte}`;
    const cmdInstalar = `winget install -e --id ${app.id}${sufixoFonte}`;
    const cmdAtualizar = `winget upgrade -e --id ${app.id}${sufixoFonte}`;
    const pacotes = cat.PACKS.filter((p) => p.apps.includes(app.id));
    const vizinhos = cat.APPS.filter((a) => a.category === app.category && a.id !== app.id).slice(0, 8);
    const titulo = extra.titulo || cat.tituloDe("app", app);
    const relacionados = extra.relacionados || [];
    // A descricao do app primeiro: e o que muda de uma pagina para outra.
    const quem = app.pub && chaveNome(app.pub) !== chaveNome(app.name) ? ` (${app.pub})` : "";
    const descricao = primeiraQueCabe([
        `${app.desc}. Instale ${app.name}${quem} no Windows pelo winget: comando pronto ou instalador junto com outros programas.`,
        `${app.desc}. Instale ${app.name} no Windows pelo winget: comando pronto ou instalador junto com outros programas.`,
        `${app.desc}. Instale ${app.name} no Windows pelo winget, sozinho ou junto com outros programas.`,
        `${app.desc}. Instale pelo winget, sozinho ou junto com outros programas.`,
        `${app.desc}.`,
    ], DESCRICAO_MAX);
    const site = d.site || d.siteFabricante;
    const licencaUrl = /^https:\/\//.test(d.urlLicenca || "") ? d.urlLicenca : null;
    const icone = (a) => `<img src="/src/assets/icones/${nomeArquivoIcone(a)}.webp" alt="" width="96" height="96" loading="lazy" decoding="async" />`;
    const ld = [
        migalhas([["Início", "/"], [HUB_APPS.nome, HUB_APPS.url], [categoria.label, cat.enderecoDe("categoria", categoria)], [app.name, url]]),
        {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: app.name,
            description: app.desc,
            operatingSystem: "Windows 10, Windows 11",
            applicationCategory: CATEGORIA_LD[app.category] || "UtilitiesApplication",
            url: SITE + url,
            image: `${SITE}/src/assets/icones/${nomeArquivoIcone(app)}.webp`,
            ...(d.versao ? { softwareVersion: d.versao } : {}),
            ...(licencaUrl ? { license: licencaUrl } : {}),
            // Preco so quando a licenca do winget diz que e gratuito.
            ...(LICENCA_LIVRE.test(d.licenca || "") ? { isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" } } : {}),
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
            <a href="${HUB_APPS.url}">${HUB_APPS.nome}</a> <span aria-hidden="true">›</span>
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
                <a class="btn btn-ghost" id="appGerarLink" href="/?instalar=1" rel="nofollow">Gerar instalador</a>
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
` : ""}${relacionados.length ? `
        <section class="app-secao">
            <h2>No catálogo completo do winget</h2>
            <p class="app-secao-sub">Outros pacotes do winget com este programa. Eles não estão na nossa lista testada.</p>
            <ul class="app-vizinhos">
                ${relacionados.map((v) => `<li><a href="${enderecoWinget(v.id)}"><span class="card-icon" aria-hidden="true"><img src="/src/assets/icones-winget/${cssSafe(v.id)}.webp" alt="" width="96" height="96" loading="lazy" decoding="async" /></span><span>${esc(v.rotulo)}</span></a></li>`).join("\n                ")}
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
    const titulo = g.tituloPagina.length + MARCA.length <= TITULO_MAX ? `${g.tituloPagina}${MARCA}` : cortarPalavra(g.tituloPagina, TITULO_MAX);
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
            datePublished: g.publicado || publicado,
            dateModified: g.publicado || publicado,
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
    return { url, html: documento({ titulo, descricao: caber(g.descricao), url, ld, corpo, m, tipoOg: "article" }) };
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
            titulo: "Guias: formatar o PC e instalar programas no Windows",
            descricao: "Guias em português para o PC com Windows: o que instalar depois de formatar, como usar o winget, atualizar tudo e levar os programas para outro PC.",
            url, ld: [migalhas([["Início", "/"], ["Guias", url]])], corpo, m,
        }),
    };
}

// --- Hubs: /apps/ (os curados por categoria) e /categorias/ -------------------
const HUB_APPS = { url: "/apps/", nome: "Programas testados" };
const HUB_CATEGORIAS = { url: "/categorias/", nome: "Categorias" };
// Categorias de verdade dos curados (Essencial e Todos sao selecoes, nao grupos).
const gruposDeApps = (cat) => cat.CATEGORIES.filter((c) => c.key !== "all" && c.key !== "essential")
    .map((c) => ({ c, apps: cat.APPS.filter((a) => a.category === c.key) })).filter((g) => g.apps.length);

function paginaCatalogo({ url, nome, itens }) {
    return {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: nome,
        url: SITE + url,
        inLanguage: "pt-BR",
        isPartOf: { "@type": "WebSite", name: "WinGet Toolkit", url: SITE + "/" },
        mainEntity: {
            "@type": "ItemList",
            numberOfItems: itens.length,
            itemListElement: itens.map(([n, u], i) => ({ "@type": "ListItem", position: i + 1, name: n, url: SITE + u })),
        },
    };
}

function indiceApps(cat, m, totalWinget) {
    const url = HUB_APPS.url;
    const grupos = gruposDeApps(cat);
    const todos = grupos.flatMap((g) => g.apps);
    const icone = (a) => `<img src="/src/assets/icones/${nomeArquivoIcone(a)}.webp" alt="" width="96" height="96" loading="lazy" decoding="async" />`;
    const secoes = grupos.map(({ c, apps }) => `
        <section class="app-secao hub-grupo" aria-labelledby="hub-${c.slug}">
            <h2 id="hub-${c.slug}">${esc(c.label)} <span class="hub-conta">${apps.length}</span></h2>
            <ul class="hub-apps">
                ${apps.map((a) => `<li><a href="${cat.enderecoDe("app", a)}"><span class="card-icon" aria-hidden="true">${icone(a)}</span><span class="hub-app-texto"><strong>${esc(a.name)}</strong><span>${esc(a.desc)}</span></span></a></li>`).join("\n                ")}
            </ul>
            <p><a class="link-forte" href="${cat.enderecoDe("categoria", c)}">Escolher em ${esc(c.label)} →</a></p>
        </section>`).join("\n");
    const corpo = `${cabecalhoSimples(m, cat, null)}

    <main class="app-page hub">
        <nav class="migalhas" aria-label="Você está em">
            <a href="/">Início</a> <span aria-hidden="true">›</span> <span aria-current="page">${HUB_APPS.nome}</span>
        </nav>
        <h1>${HUB_APPS.nome}</h1>
        <p class="guia-resumo">Os ${todos.length} programas da lista do WinGet Toolkit, instalados e conferidos num Windows 11. Abra um para ver o comando do winget, ou marque vários no início e baixe um instalador só.</p>
${secoes}
${totalWinget ? `
        <p class="hub-mais">Não achou? <a class="link-forte" href="/winget/">Veja os ${milhar(totalWinget)} pacotes do catálogo completo do winget</a>.</p>` : ""}
    </main>`;
    const nomesCat = grupos.map((g) => (g.c.key === "gov" ? g.c.label : g.c.label.toLowerCase()));
    const descricao = primeiraQueCabe([
        `Os ${todos.length} programas testados pelo WinGet Toolkit no Windows 11, por categoria: ${nomesCat.join(", ").replace(/, ([^,]*)$/, " e $1")}. Instale de uma vez.`,
        `Os ${todos.length} programas testados pelo WinGet Toolkit no Windows 11, separados por categoria. Veja o comando de cada um ou instale todos de uma vez.`,
    ], DESCRICAO_MAX);
    return {
        url,
        html: documento({
            titulo: `${todos.length} programas testados no Windows 11${MARCA}`,
            descricao, url, corpo, m,
            ld: [migalhas([["Início", "/"], [HUB_APPS.nome, url]]),
                paginaCatalogo({ url, nome: HUB_APPS.nome, itens: todos.map((a) => [a.name, cat.enderecoDe("app", a)]) })],
        }),
    };
}

function indiceCategorias(cat, m) {
    const url = HUB_CATEGORIAS.url;
    const cats = cat.CATEGORIES.filter((c) => c.key !== "all");
    const corpo = `${cabecalhoSimples(m, cat, null)}

    <main class="app-page hub">
        <nav class="migalhas" aria-label="Você está em">
            <a href="/">Início</a> <span aria-hidden="true">›</span> <span aria-current="page">${HUB_CATEGORIAS.nome}</span>
        </nav>
        <h1>Categorias de programas</h1>
        <p class="guia-resumo">Escolha uma categoria para ver os programas testados dela e marcar os que quiser instalar. O Essencial junta os mais usados das outras categorias.</p>
        <ul class="app-links hub-categorias">
            ${cats.map((c) => `<li><a href="${cat.enderecoDe("categoria", c)}">${esc(c.label)}</a> <span>${cat.appsDaCategoria(c.key).length} programas</span></li>`).join("\n            ")}
        </ul>
        <p class="hub-mais"><a class="link-forte" href="${HUB_APPS.url}">Ver os ${cat.APPS.length} programas testados numa página só →</a></p>
    </main>`;
    return {
        url,
        html: documento({
            titulo: `Categorias de programas para o Windows${MARCA}`,
            descricao: caber(`Programas testados para o Windows por categoria: ${cats.map((c) => (c.key === "gov" ? c.label : c.label.toLowerCase())).join(", ").replace(/, ([^,]*)$/, " e $1")}. Grátis e sem cadastro.`),
            url, corpo, m,
            ld: [migalhas([["Início", "/"], [HUB_CATEGORIAS.nome, url]]),
                paginaCatalogo({ url, nome: "Categorias de programas", itens: cats.map((c) => [c.label, cat.enderecoDe("categoria", c)]) })],
        }),
    };
}

// --- /sobre/ (M12) --------------------------------------------------------------
// Quem faz, como funciona, privacidade, seguranca e limites. Os numeros saem do
// catalogo e do indice do build, para nao ficarem velhos.
const REPO = "https://github.com/Caio-Martin/Automate_winget_deploy";
const SOBRE = { url: "/sobre/", nome: "Sobre" };

function paginaSobre(cat, m, totalWinget) {
    const url = SOBRE.url;
    const testados = cat.APPS.length;
    const catalogo = totalWinget
        ? `Na busca também aparecem os pacotes do <a href="/winget/">catálogo completo do winget</a> (${milhar(totalWinget)} com página própria neste site). Eles vêm do índice oficial do winget e não passaram pela máquina de teste: o site avisa quando um deles está na sua lista.`
        : "Na busca também aparecem os pacotes do catálogo completo do winget. Eles vêm do índice oficial do winget e não passaram pela máquina de teste: o site avisa quando um deles está na sua lista.";
    const secoes = [
        ["O que é", [
            "O WinGet Toolkit é um site grátis para instalar vários programas no Windows de uma vez. Você marca os programas, baixa um arquivo só e ele instala tudo, sem passar de site em site atrás de cada instalador.",
        ]],
        ["Quem faz", [
            `É um projeto pessoal de <a href="https://caiomartin.dev" target="_blank" rel="noopener">Caio Martin</a>, feito para formatar PCs com menos trabalho.`,
        ]],
        ["Como funciona", [
            "O arquivo (.exe, .bat, PowerShell ou a lista do winget import) é montado no seu navegador. Quem instala é o winget, o gerenciador de pacotes oficial da Microsoft. Cada programa vem do fabricante ou da Microsoft Store, não deste site.",
            `Os ${testados} <a href="${HUB_APPS.url}">programas da lista testada</a> foram instalados de verdade numa máquina de teste com Windows 11 antes de entrar no site.`,
            catalogo,
        ]],
        ["Privacidade", [
            "Não tem cadastro e o site não usa cookies. A lista de programas é montada no seu navegador e não é enviada a nenhum servidor. Ela fica guardada só no seu navegador, para você não perder o que marcou.",
            "Se você usar o link de compartilhar, os códigos dos programas vão no próprio endereço do link, como em qualquer link que você manda para alguém.",
        ]],
        ["Segurança", [
            `O código do site e do instalador .exe é aberto e fica no <a href="${REPO}" target="_blank" rel="noopener">GitHub</a>, com licença MIT.`,
            `Achou uma falha de segurança? Veja como relatar no <a href="${REPO}/blob/main/SECURITY.md" target="_blank" rel="noopener">SECURITY.md</a> ou no <a href="/.well-known/security.txt">security.txt</a>. Para outros problemas ou sugestões, <a href="${REPO}/issues" target="_blank" rel="noopener">abra uma issue</a>.`,
        ]],
        ["Limitações", [
            "O .exe não tem assinatura digital. Por isso o Windows pode mostrar o aviso do SmartScreen (\"O Windows protegeu o computador\"). Para seguir, clique em \"Mais informações\" e depois em \"Executar assim mesmo\". Se preferir não rodar o .exe, baixe o .bat ou o script do PowerShell, que você pode abrir e ler antes.",
            "O instalador precisa de permissão de administrador e de internet. Ele funciona no Windows 10 versão 1809 ou mais recente, no Windows 11 e no Windows Server 2025.",
        ]],
    ];
    const html = secoes.map(([h2, ps]) => `<section class="guia-secao sobre-secao">
            <h2>${h2}</h2>
            ${ps.map((p) => `<p>${p}</p>`).join("\n            ")}
        </section>`).join("\n        ");
    const descricao = `Quem faz o WinGet Toolkit, como ele instala os programas pelo winget da Microsoft, o que fica no seu navegador e como relatar um problema.`;
    const corpo = `${cabecalhoSimples(m, cat, null)}

    <main class="app-page guia sobre">
        <nav class="migalhas" aria-label="Você está em">
            <a href="/">Início</a> <span aria-hidden="true">›</span> <span aria-current="page">${SOBRE.nome}</span>
        </nav>
        <h1>Sobre o WinGet Toolkit</h1>
        ${html}
        <p class="guia-acao"><a class="btn btn-primary" href="/">Escolher os programas</a></p>
    </main>`;
    const ld = [
        migalhas([["Início", "/"], [SOBRE.nome, url]]),
        {
            "@context": "https://schema.org",
            "@type": "AboutPage",
            name: "Sobre o WinGet Toolkit",
            description: descricao,
            url: SITE + url,
            inLanguage: "pt-BR",
            isPartOf: { "@type": "WebSite", name: "WinGet Toolkit", url: SITE + "/" },
            author: { "@type": "Person", name: "Caio Martin do Nascimento", url: "https://caiomartin.dev" },
        },
    ];
    return { url, html: documento({ titulo: `Sobre: quem faz e como funciona${MARCA}`, descricao: caber(descricao), url, ld, corpo, m }) };
}

// Sem script inline (CSP): a busca e um formulario GET para a home, que le ?q=.
// S14: o pagina.js tenta a versao em minusculas de /winget/<id>/ e /apps/<slug>/.
function pagina404(cat, m, temWinget) {
    const links = [
        [HUB_APPS.url, HUB_APPS.nome],
        ["/pacotes/", "Pacotes prontos"],
        ["/guias/", "Guias"],
        ...(temWinget ? [["/winget/", "Catálogo completo do winget"]] : []),
        ["/", "Início"],
    ];
    const corpo = `${cabecalhoSimples(m, cat, null)}

    <main class="app-page pagina-404">
        <h1>Página não encontrada</h1>
        <p>O endereço mudou ou foi digitado errado. Busque o programa:</p>
        <form class="busca-404" action="/" method="get" role="search">
            <input type="search" name="q" placeholder="Nome do programa" aria-label="Nome do programa" maxlength="80" required />
            <button class="btn btn-primary" type="submit">Buscar</button>
        </form>
        <nav aria-label="Páginas do site">
            <ul class="app-links">
                ${links.map(([u, n]) => `<li><a href="${u}">${n}</a></li>`).join("\n                ")}
            </ul>
        </nav>
    </main>`;
    return documento({ titulo: "Página não encontrada | WinGet Toolkit", descricao: "Página não encontrada no WinGet Toolkit.", url: null, ld: [], corpo, m, indexar: false });
}

// --- Catalogo completo: paginas dos pacotes mais usados ------------------------
// Os N primeiros de scripts/dados/winget-principais.json (ordem de uso) ganham
// pagina em /winget/<id em minusculas>/. Nome e fabricante vem do indice do
// winget gerado no build (src/dados/winget-indice.json); sem o indice, nada e
// gerado (os testes locais rodam sem ele).
// Sem limite: todos os principais com icone (fora os curados) ganham pagina.
// So o build de homologacao (Cloudflare Pages Free, 20 mil arquivos por deploy)
// usa WGTK_MAX_PAGINAS_WINGET para gerar menos paginas; a producao nao define.
const MAX_PAGINAS_WINGET = Number(process.env.WGTK_MAX_PAGINAS_WINGET) > 0 ? Number(process.env.WGTK_MAX_PAGINAS_WINGET) : Infinity;
// Homologacao (Cloudflare Pages): WGTK_SO_ESSENCIAIS=1 gera pagina de programa so
// para os apps da aba Essencial e nenhuma /winget/ (o resto da 404). Pedido do
// Caio (02/01/2027) para enxugar o Pages. A producao nao define.
const soEssenciais = () => process.env.WGTK_SO_ESSENCIAIS === "1";
const milhar = (n) => n.toLocaleString("pt-BR");
const enderecoWinget = (id) => `/winget/${id.toLowerCase()}/`;
const cssSafe = (s) => s.replace(/[^a-zA-Z0-9]/g, "-");

function pacotesWinget(dirSite, raizRepo, cat) {
    const arqIndice = path.join(dirSite, "src/dados/winget-indice.json");
    if (soEssenciais() || !fs.existsSync(arqIndice)) return [];
    const indice = new Map(JSON.parse(fs.readFileSync(arqIndice, "utf8")).pacotes.map((p) => [p[0], p]));
    const curados = new Set(cat.APPS.map((a) => a.id));
    const principais = JSON.parse(fs.readFileSync(path.join(raizRepo, "scripts/dados/winget-principais.json"), "utf8")).pacotes;
    const out = [];
    for (const p of principais) {
        const linha = indice.get(p.id);
        if (!linha || curados.has(p.id)) continue;
        if (!fs.existsSync(path.join(raizRepo, "src/assets/icones-winget", `${cssSafe(p.id)}.webp`))) continue;
        out.push({ id: p.id, name: linha[1], pub: decodificarFabricante(linha[3] || p.pub || ""), linha });
        if (out.length === MAX_PAGINAS_WINGET) break;
    }
    return out;
}

// Categoria do schema.org pelo ID/nome, so com palavra inequivoca; o resto
// fica como utilitario (o indice do winget nao traz tags).
function categoriaWinget(pk) {
    const t = ` ${`${pk.id} ${pk.name}`.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
    if (/ (sdk|jdk|jre|ide|compiler|python|nodejs|node js|golang|rust|rustup|cmake|git|github cli|devtools|visual studio|vscode|android studio|dotnet sdk) /.test(t)) return "DeveloperApplication";
    if (/ (browser|navegador) /.test(t)) return "BrowserApplication";
    if (/ (game|games|minecraft|steam) /.test(t)) return "GameApplication";
    if (/ (video player|media player|music player|audio player|mp3|video editor|audio editor) /.test(t)) return "MultimediaApplication";
    return "UtilitiesApplication";
}

function paginaWinget(pk, i, todos, cat, m) {
    const url = enderecoWinget(pk.id);
    const titulo = pk.titulo || tituloPrograma(pk.rotulo);
    const descricao = descricaoWinget(pk);
    const icone = (p, lazy = true) => `<img src="/src/assets/icones-winget/${cssSafe(p.id)}.webp" alt="" width="96" height="96"${lazy ? ' loading="lazy"' : ""} decoding="async" />`;
    const vizinhos = todos.slice(Math.max(0, i - 4), i).concat(todos.slice(i + 1, i + 5));
    const curados = pk.curados || [];
    const conhecido = cat.conhecidoDe(pk.id);
    // Duplica ou falha ao lado de um curado (CONHECIDOS em apps.js): o aviso
    // aponta a versao testada no lugar da linha "Na nossa lista testada".
    const linhaTestada = conhecido
        ? `<p class="app-desc aviso-testada"><strong>Use a versão testada:</strong> <a class="link-forte" href="${cat.enderecoDe("app", conhecido.testado)}">${esc(conhecido.testado.name)}</a>. ${esc(conhecido.motivo)}.</p>`
        : curados.length ? `<p class="app-desc">Na nossa lista testada: ${curados.map((a) => `<a class="link-forte" href="${cat.enderecoDe("app", a)}">${esc(a.name)}</a>`).join(", ")}.</p>` : "";
    // Variante de idioma: a nota do idioma entra na mesma linha do "nao testado"
    // (eram 3 notas empilhadas com a do CONHECIDO).
    const notaIdioma = pk.principal
        ? ` Versão em outro idioma (<code>${esc(pk.idioma)}</code>). Página principal: <a class="link-forte" href="${enderecoWinget(pk.principal.id)}">${esc(pk.principal.rotulo)}</a>.`
        : "";
    const ld = [
        migalhas([["Início", "/"], ["Catálogo do winget", "/winget/"], [pk.rotulo, url]]),
        {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: pk.name,
            operatingSystem: "Windows 10, Windows 11",
            applicationCategory: categoriaWinget(pk),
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
            <span aria-current="page">${esc(pk.rotulo)}</span>
        </nav>

        <section class="app-hero">
            <span class="card-icon app-hero-icon" aria-hidden="true">${icone(pk, false)}</span>
            <div class="app-hero-info">
                <h1>${esc(pk.rotulo)}</h1>
                ${pk.pub ? `<p class="app-pub">${esc(pk.pub)}</p>` : ""}
                <p class="app-desc">Pacote <code>${esc(pk.id)}</code> do repositório oficial do winget. Ele não está na nossa lista testada: o instalador mostra no fim se ele instalou.${notaIdioma}</p>
                ${linhaTestada}
            </div>
            <div class="app-hero-acoes">
                <button class="btn btn-primary" id="appSelBtn" type="button" data-app-id="${esc(pk.id)}" data-extra="${esc(extra)}">Adicionar à seleção</button>
                <a class="btn btn-ghost" id="appGerarLink" href="/?instalar=1" rel="nofollow">Gerar instalador</a>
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
                ${vizinhos.map((v) => `<li><a href="${enderecoWinget(v.id)}"><span class="card-icon" aria-hidden="true">${icone(v)}</span><span>${esc(v.rotulo || v.name)}</span></a></li>`).join("\n                ")}
            </ul>
            <p><a class="link-forte" href="/winget/">Ver os ${milhar(todos.length)} pacotes →</a></p>
        </section>
    </main>`;
    const canonica = pk.principal ? enderecoWinget(pk.principal.id) : null;
    return { url, html: documento({ titulo, descricao, url, ld, corpo, m, canonica }), noSitemap: Boolean(canonica) };
}

// S04: familias com muitas variantes so de idioma (Mozilla.Firefox.ko,
// Mozilla.Thunderbird.es-AR...) viram uma pagina principal (a do ID sem o
// idioma). As variantes continuam com pagina (o botao e a busca usam), mas com
// canonical para a principal e fora do sitemap. Familia = base com pagina e
// pelo menos MIN_IDIOMAS_FAMILIA variantes de idioma; menos que isso (um
// "ZWCAD.fr" solto, "netscli.gui") fica como esta.
const MIN_IDIOMAS_FAMILIA = 5;
function marcarVariantesDeIdioma(winget, cat) {
    const porId = new Map(winget.map((pk) => [pk.id.toLowerCase(), pk]));
    const familias = new Map();
    for (const pk of winget) {
        const corte = pk.id.lastIndexOf(".");
        if (corte < 0) continue;
        const idioma = pk.id.slice(corte + 1);
        const base = porId.get(pk.id.slice(0, corte).toLowerCase());
        if (!base || !cat.SUFIXO_IDIOMA.test(idioma)) continue;
        if (!familias.has(base)) familias.set(base, []);
        familias.get(base).push([pk, idioma]);
    }
    let n = 0;
    for (const [base, variantes] of familias) {
        if (variantes.length < MIN_IDIOMAS_FAMILIA) continue;
        for (const [pk, idioma] of variantes) { pk.principal = base; pk.idioma = idioma; n++; }
    }
    return n;
}

// A lista vai em blocos de ITENS_POR_BLOCO: o CSS marca cada bloco com
// content-visibility e o navegador so desenha os que estao perto da tela. Com
// content-visibility em cada <li> (12 mil) a pagina ficava ~7x mais lenta.
const ITENS_POR_BLOCO = 250;
function blocosWinget(todos) {
    const blocos = [];
    for (let i = 0; i < todos.length; i += ITENS_POR_BLOCO) {
        blocos.push(`<ul class="app-vizinhos winget-lista winget-bloco">
            ${todos.slice(i, i + ITENS_POR_BLOCO).map((v) => `<li><a href="${enderecoWinget(v.id)}"><span>${esc(v.rotulo || v.name)}</span></a></li>`).join("\n            ")}
        </ul>`);
    }
    return blocos.join("\n        ");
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
        ${blocosWinget(todos)}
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

// Sem as paginas /winget/ (build sem indice), o link do rodape daria 404.
const LINK_WINGET_RODAPE = /\n?\s*<li><a href="\/winget\/">[^<]*<\/a><\/li>/;
function semLinkWinget(html) {
    return html.replace(LINK_WINGET_RODAPE, "");
}

// Liga curados e /winget/ do mesmo programa: mesmo nome, ou um ID e o comeco
// do outro (Mozilla.Firefox x Mozilla.Firefox.pt-BR, VS Code x VS Code Insiders).
function relacionarCurados(winget, cat) {
    const porNome = new Map();
    const porId = new Map();
    for (const a of cat.APPS) {
        const k = chaveNome(a.name);
        if (!porNome.has(k)) porNome.set(k, []);
        porNome.get(k).push(a);
        porId.set(a.id.toLowerCase(), a);
    }
    const prefixos = new Map();
    for (const a of cat.APPS) {
        const segs = a.id.toLowerCase().split(".");
        for (let n = 2; n < segs.length; n++) {
            const p = segs.slice(0, n).join(".");
            if (!prefixos.has(p)) prefixos.set(p, []);
            prefixos.get(p).push(a);
        }
    }
    const doCurado = new Map(cat.APPS.map((a) => [a.id, []]));
    for (const pk of winget) {
        const achados = new Set(porNome.get(chaveNome(pk.name)) || []);
        const segs = pk.id.toLowerCase().split(".");
        for (let n = 2; n < segs.length; n++) { const a = porId.get(segs.slice(0, n).join(".")); if (a) achados.add(a); }
        for (const a of prefixos.get(pk.id.toLowerCase()) || []) achados.add(a);
        const conhecido = cat.conhecidoDe(pk.id);
        if (conhecido) achados.add(conhecido.testado);
        pk.curados = [...achados];
        for (const a of achados) doCurado.get(a.id).push(pk);
    }
    return doCurado;
}

// Gera tudo dentro de dirSite. indexHtml = index.html ainda com o marcador
// SEO:CATALOGO. Devolve os enderecos gerados (para o sitemap).
function gerarPaginas(dirSite, indexHtml, raizRepo = path.join(__dirname, "..")) {
    const cat = carregarCatalogo(path.join(raizRepo, "src/js/apps.js"));
    const { coletadoEm, pacotes: detalhes } = JSON.parse(fs.readFileSync(path.join(raizRepo, "scripts/dados/winget.json"), "utf8"));
    const winget = pacotesWinget(dirSite, raizRepo, cat);
    // Sem as paginas /winget/ (build sem indice), o rodape nao linka a lista.
    if (!winget.length) indexHtml = semLinkWinget(indexHtml);
    const m = moldura(indexHtml);

    // Nomes e titulos unicos em todo o site (curados + /winget/).
    const dif = diferenciais([...cat.APPS.map((a) => ({ id: a.id, name: a.name, pub: a.pub, curado: true })), ...winget]);
    for (const pk of winget) pk.rotulo = pk.name + (dif.get(pk.id) || "");
    const titulosFixos = new Set([
        cat.tituloDe("pacotes", null), ...cat.PACKS.map((p) => cat.tituloDe("pacote", p)),
        ...cat.CATEGORIES.map((c) => cat.tituloDe("categoria", c)),
    ].map(chaveNome));
    const usados = new Set(titulosFixos);
    const tituloApp = new Map();
    for (const a of cat.APPS) { const t = tituloPrograma(a.name); tituloApp.set(a.id, t); usados.add(chaveNome(t)); }
    for (const pk of winget) {
        let t = tituloPrograma(pk.name, dif.get(pk.id) || "", pk.id);
        if (usados.has(chaveNome(t))) t = tituloPrograma(nomeCurto(pk.name, pk.id), ` (${pk.id})`);
        if (usados.has(chaveNome(t))) t = `Instalar ${cortarPalavra(pk.id, TITULO_MAX - 21)} pelo winget`;
        pk.titulo = t;
        usados.add(chaveNome(t));
    }
    const doCurado = relacionarCurados(winget, cat);
    marcarVariantesDeIdioma(winget, cat);

    const paginas = [
        paginaSpa(indexHtml, cat, "pacotes", null),
        ...cat.PACKS.map((p) => paginaSpa(indexHtml, cat, "pacote", p)),
        ...cat.CATEGORIES.map((c) => paginaSpa(indexHtml, cat, "categoria", c)),
        ...cat.APPS.filter((a) => !soEssenciais() || cat.ESSENCIAIS.includes(a.id)).map((a) => paginaApp(a, cat, detalhes, coletadoEm, m, { titulo: tituloApp.get(a.id), relacionados: doCurado.get(a.id).slice(0, 6) })),
    ];
    const { GUIAS, PUBLICADO } = require(path.join(raizRepo, "scripts/dados/guias.js"));
    paginas.push(indiceApps(cat, m, winget.length), indiceCategorias(cat, m), paginaSobre(cat, m, winget.length));
    paginas.push(indiceGuias(GUIAS, cat, m), ...GUIAS.map((g) => paginaGuia(g, cat, m, PUBLICADO)));
    if (winget.length) paginas.push(indiceWinget(winget, cat, m), ...winget.map((pk, i) => paginaWinget(pk, i, winget, cat, m)));
    const vistos = new Set();
    for (const p of paginas) {
        if (vistos.has(p.url)) throw new Error(`endereco repetido: ${p.url}`);
        vistos.add(p.url);
        const destino = path.join(dirSite, p.url, "index.html");
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        fs.writeFileSync(destino, p.html);
    }
    fs.writeFileSync(path.join(dirSite, "404.html"), pagina404(cat, m, winget.length > 0));
    // Variante com canonical para outra pagina nao vai para o sitemap.
    return paginas.filter((p) => !p.noSitemap).map((p) => p.url);
}

module.exports = { gerarPaginas, decodificarFabricante, carregarCatalogo, marcarVariantesDeIdioma, MIN_IDIOMAS_FAMILIA, trocarCabecalho, SITE, CSP_PAGINA, MAX_PAGINAS_WINGET, enderecoWinget, semLinkWinget, tituloPrograma, diferenciais, caber, TITULO_MAX, DESCRICAO_MAX, HUB_APPS, HUB_CATEGORIAS, SOBRE };
