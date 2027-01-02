// Homologacao (Cloudflare Pages) enxuta: com WGTK_SO_ESSENCIAIS=1 so as paginas de
// programa da aba Essencial e nenhuma /winget/ (pedido do Caio, 02/01/2027).
// A producao nao define a variavel e segue com todas as paginas.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
const paginas = require("../scripts/paginas.js");

function montar(env) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-essenciais-"));
    fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
    // indice minimo: sem a variavel ele viraria paginas /winget/
    fs.mkdirSync(path.join(dir, "src/dados"), { recursive: true });
    const principais = JSON.parse(fs.readFileSync(path.join(RAIZ, "scripts/dados/winget-principais.json"), "utf8")).pacotes.slice(0, 5);
    fs.writeFileSync(path.join(dir, "src/dados/winget-indice.json"),
        JSON.stringify({ total: 5, pacotes: principais.map((p) => [p.id, p.id, "1.0", p.pub || ""]) }));
    const antes = process.env.WGTK_SO_ESSENCIAIS;
    if (env) process.env.WGTK_SO_ESSENCIAIS = env; else delete process.env.WGTK_SO_ESSENCIAIS;
    try {
        return { dir, urls: paginas.gerarPaginas(dir, fs.readFileSync(path.join(dir, "index.html"), "utf8"), RAIZ) };
    } finally {
        if (antes === undefined) delete process.env.WGTK_SO_ESSENCIAIS; else process.env.WGTK_SO_ESSENCIAIS = antes;
    }
}

test("homologacao: WGTK_SO_ESSENCIAIS=1 gera so as paginas de programa da aba Essencial", () => {
    const cat = paginas.carregarCatalogo(path.join(RAIZ, "src/js/apps.js"));
    const { dir, urls } = montar("1");
    try {
        const apps = urls.filter((u) => /^\/apps\/[^/]+\/$/.test(u)).sort();
        const esperado = cat.ESSENCIAIS.map((id) => cat.enderecoDe("app", cat.APPS.find((a) => a.id === id))).sort();
        assert.deepEqual(apps, esperado);
        assert.equal(urls.filter((u) => u.startsWith("/winget/")).length, 0);
        assert.ok(!fs.existsSync(path.join(dir, "winget")));
        // o resto do site continua: home, hubs, categorias, pacotes, guias e 404
        for (const u of ["/apps/", "/pacotes/", "/categorias/", "/guias/", "/sobre/"]) assert.ok(urls.includes(u), u);
        assert.ok(fs.existsSync(path.join(dir, "404.html")));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("producao: sem a variavel, todas as paginas /apps/ e as /winget/ do indice", () => {
    const cat = paginas.carregarCatalogo(path.join(RAIZ, "src/js/apps.js"));
    const { dir, urls } = montar(null);
    try {
        assert.equal(urls.filter((u) => /^\/apps\/[^/]+\/$/.test(u)).length, cat.APPS.length);
        assert.ok(urls.some((u) => /^\/winget\/[^/]+\/$/.test(u)));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("homologacao: o workflow liga WGTK_SO_ESSENCIAIS e a producao nao", () => {
    const h = fs.readFileSync(path.join(RAIZ, ".github/workflows/deploy-homologacao.yml"), "utf8");
    const p = fs.readFileSync(path.join(RAIZ, ".github/workflows/deploy-pages.yml"), "utf8");
    assert.equal((h.match(/WGTK_SO_ESSENCIAIS: "1"/g) || []).length, 2);
    assert.doesNotMatch(h, /WGTK_MAX_PAGINAS_WINGET/);
    assert.doesNotMatch(p, /WGTK_SO_ESSENCIAIS|WGTK_MAX_PAGINAS_WINGET/);
});
