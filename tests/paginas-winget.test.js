/**
 * Paginas /winget/<id>/ dos pacotes mais usados do catalogo completo (indice do build).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const ler = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");
const { MAX_PAGINAS_WINGET, enderecoWinget } = require("../scripts/paginas.js");
const PRINCIPAIS = JSON.parse(ler("scripts/dados/winget-principais.json")).pacotes;
const CURADOS = new Set([...ler("src/js/apps.js").matchAll(/id: "([^"]+)"/g)].map((m) => m[1]));
const cssSafe = (s) => s.replace(/[^a-zA-Z0-9]/g, "-");

// Indice falso no formato do scripts/indice-winget.py: [id, nome, apelido, fabricante, posicao, icone]
function montar(comIndice = true) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-winget-"));
    fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
    if (comIndice) {
        fs.mkdirSync(path.join(dir, "src/dados"), { recursive: true });
        const pacotes = PRINCIPAIS.map((p, i) => [p.id, `Nome ${p.id}`, "", p.pub, i + 1, 1]);
        fs.writeFileSync(path.join(dir, "src/dados/winget-indice.json"), JSON.stringify({ pacotes }));
    }
    const r = require("../scripts/seo.js").aplicar(dir, "2026-12-20", RAIZ);
    return { dir, r, ler: (u) => fs.readFileSync(path.join(dir, u, "index.html"), "utf8") };
}

test("winget: sem o indice do build nenhuma pagina /winget/ e gerada", () => {
    const { dir } = montar(false);
    try {
        assert.equal(fs.existsSync(path.join(dir, "winget")), false);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("winget: pagina para todos os principais com icone, mais a lista, todas no sitemap", () => {
    const { dir, ler: pagina } = montar();
    try {
        assert.equal(MAX_PAGINAS_WINGET, Infinity);
        const esperados = PRINCIPAIS.filter((p) => !CURADOS.has(p.id) &&
            fs.existsSync(path.join(RAIZ, "src/assets/icones-winget", `${cssSafe(p.id)}.webp`)));
        assert.ok(esperados.length > 11000, `so ${esperados.length} esperados`);
        const pastas = fs.readdirSync(path.join(dir, "winget")).filter((f) => f !== "index.html");
        assert.equal(pastas.length, esperados.length);
        const sitemap = fs.readdirSync(dir).filter((f) => /^sitemap-.+\.xml$/.test(f))
            .map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
        assert.match(sitemap, /<loc>https:\/\/winget\.caiomartin\.dev\/winget\/<\/loc>/);
        for (const p of esperados.slice(0, 50)) {
            const u = enderecoWinget(p.id);
            assert.ok(sitemap.includes(`<loc>https://winget.caiomartin.dev${u}</loc>`), u);
            const h = pagina(u);
            assert.equal(h.match(/<link rel="canonical" href="([^"]+)"/)[1], `https://winget.caiomartin.dev${u}`);
            assert.equal((h.match(/<h1[\s>]/g) || []).length, 1, `${u}: um h1`);
            assert.ok(h.includes(`winget install -e --id ${p.id}`), `${u}: comando`);
            for (const b of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(b[1]);
            // botao leva a linha do indice para o app (extras)
            const extra = JSON.parse(h.match(/data-extra="([^"]+)"/)[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
            assert.equal(extra[0], p.id);
        }
        assert.ok(pagina("/winget/").includes(`<h1>Os ${esperados.length.toLocaleString("pt-BR")} pacotes mais usados do winget</h1>`));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("winget: nenhum pacote curado ganha pagina duplicada em /winget/", () => {
    const { dir } = montar();
    try {
        for (const id of CURADOS) assert.equal(fs.existsSync(path.join(dir, enderecoWinget(id))), false, id);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
