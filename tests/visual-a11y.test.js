/**
 * Contraste, celular e acessibilidade visual (auditoria de UI/UX, U01, U04, U07,
 * U10-U13 e a lista de /winget/). O jsdom nao calcula cascata nem contraste:
 * aqui se confere o que da para ler do CSS; o resto foi medido com Playwright.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const ler = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");
const CSS = ler("src/css/style.css");

function luminancia(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function razao(a, b) {
    const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
}
function tokens(bloco) {
    const t = {};
    for (const m of bloco.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)) t[m[1]] = m[2].toLowerCase();
    return t;
}

const CLARO = tokens(CSS.match(/:root \{([\s\S]*?)\n\}/)[1]);
const ESCURO = { ...CLARO, ...tokens(CSS.match(/:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/)[1]) };

test("visual: texto passa AA (4,5:1) nos dois temas", () => {
    for (const [nome, t] of [["claro", CLARO], ["escuro", ESCURO]]) {
        const pares = [
            ["accent", "bg"], ["accent", "surface"], ["accent", "surface-hover"],
            ["accent-contrast", "accent"], ["accent-contrast", "accent-hover"],
            ["text-muted", "bg"], ["text-muted", "surface"], ["text-muted", "surface-hover"],
            ["danger-text", "bg"], ["danger-text", "surface"],
            ["text", "bg"], ["footer-bar-text", "footer-bar"],
        ];
        for (const [f, b] of pares) {
            const r = razao(t[f], t[b]);
            assert.ok(r >= 4.5, `${nome}: --${f} ${t[f]} sobre --${b} ${t[b]} = ${r.toFixed(2)}`);
        }
    }
    // borda do campo de busca sobre o cabecalho escuro (1.4.11, 3:1)
    assert.ok(razao(CLARO["header-border-campo"], CLARO["header-bg"]) >= 3);
});

test("visual: o escuro tem as mesmas cores com e sem data-theme (prefers-color-scheme)", () => {
    const auto = tokens(CSS.match(/:root:not\(\[data-theme="light"\]\) \{([\s\S]*?)\n {4}\}/)[1]);
    const escuro = tokens(CSS.match(/:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/)[1]);
    assert.deepEqual(auto, escuro);
});

test("visual: Limpar tudo vermelho, iniciais e selo legiveis", () => {
    // mesma especificidade que .link-btn nao basta: a regra de .link-btn vem depois
    assert.match(CSS, /\.link-btn\.link-perigo[^{]*\{[^}]*color:\s*var\(--danger-text\)/);
    assert.match(CSS, /\.card-icon-fallback \{[^}]*color:\s*var\(--accent-contrast\)/);
    assert.match(CSS, /\.pack-badge \{[^}]*color:\s*var\(--accent-hover\)/);
});

test("visual: celular (cabecalho, alvos de toque, reflow) e movimento reduzido", () => {
    assert.match(CSS, /html \{\s*scroll-padding-top:/);
    assert.match(CSS, /@media \(max-height: 500px\) \{\s*header\.topbar \{ position: static; \}/);
    assert.match(CSS, /@media \(max-width: 560px\) \{[^}]*\}[^@]*\.brand-tagline \{ display: none; \}/);
    assert.match(CSS, /\.sel-tray-x \{[^}]*width: 44px;[^}]*height: 44px;/);
    assert.match(CSS, /\.theme-toggle \{ width: 44px; height: 44px; \}/);
    assert.match(CSS, /\.icon-btn \{[^}]*flex-shrink: 0;/);
    assert.doesNotMatch(CSS, /grid-template-columns: 1fr;/, "use minmax(0, 1fr): 1fr deixa o conteudo alargar a coluna");
    // Cursor do PS> pisca sempre (pedido do Caio, 02/01/2027); reduced-motion desliga.
    assert.match(CSS, /animation: blink [^;]*infinite;/);
    assert.match(CSS, /@media \(prefers-reduced-motion: reduce\)/);
});

test("visual: lista de /winget/ em colunas de linhas simples, sem cartao", () => {
    const bloco = CSS.match(/\.app-vizinhos\.winget-lista \{([^}]*)\}/)[1];
    assert.match(bloco, /grid-template-columns: repeat\(auto-fill, minmax\(220px, 1fr\)\)/);
    assert.match(CSS, /\.app-vizinhos\.winget-lista a \{[^}]*border: 0;[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis;/);
    // multicolunas com 11.915 itens: ordem ilegivel e carga 2x mais lenta (medido)
    assert.doesNotMatch(CSS, /\.winget-lista[^{]*\{[^}]*[\s;{]columns:/);
});

test("visual: tema salvo aplicado no <head>, antes do CSS, sem script inline", () => {
    const tema = ler("src/js/tema.js");
    assert.match(tema, /localStorage\.getItem\("winget-toolkit-theme"\)/);
    assert.match(ler("src/js/app.js"), /THEME_KEY = "winget-toolkit-theme"/);
    const paginas = ler("scripts/paginas.js");
    for (const [nome, html] of [["index.html", ler("index.html")], ["paginas.js", paginas]]) {
        const head = html.slice(0, html.indexOf("</head>"));
        assert.match(head, /<script src="\/src\/js\/tema\.js"><\/script>\s*<link rel="stylesheet" href="\/src\/css\/style\.css"/, nome);
        assert.match(html, /script-src 'self'/, `${nome}: CSP sem 'unsafe-inline'`);
        assert.doesNotMatch(html, /unsafe-inline/);
    }
    // roda de verdade: com tema salvo poe data-theme; sem, nao mexe (o CSS segue o sistema)
    for (const [salvo, esperado] of [["dark", "dark"], ["light", "light"], [null, null], ["xx", null]]) {
        const attrs = {};
        const documentElement = { setAttribute: (k, v) => { attrs[k] = v; } };
        new Function("localStorage", "document", tema)({ getItem: () => salvo }, { documentElement });
        assert.equal(attrs["data-theme"] ?? null, esperado);
    }
    // sem localStorage (modo privado antigo) nao quebra
    new Function("localStorage", "document", tema)({ getItem: () => { throw new Error("x"); } }, { documentElement: {} });
});
