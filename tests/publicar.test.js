/**
 * Bateria da publicacao (scripts/publicar.js): versao nos arquivos, para o
 * cache da Cloudflare nunca misturar versoes, e home pre-renderizada, para a
 * pagina nao "pular" ao carregar (CLS).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const pub = require("../scripts/publicar.js");
const lerTexto = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");
const { DESTAQUES, PACKS, CATEGORIES } = new Function(lerTexto("src/js/apps.js") + ";return { DESTAQUES, PACKS, CATEGORIES };")();
const SHA = "0123456789abcdef0123456789abcdef01234567";

let temJsdom = true;
try { require.resolve("jsdom"); } catch { temJsdom = false; }
const SE_TEM_JSDOM = { skip: !temJsdom && "jsdom nao instalado" };

function montarSiteTemp() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-site-"));
    fs.mkdirSync(path.join(dir, "src/js"), { recursive: true });
    fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
    for (const f of ["apps.js", "app.js"]) fs.copyFileSync(path.join(RAIZ, "src/js", f), path.join(dir, "src/js", f));
    return dir;
}

test("publicar: versiona CSS, JS e icones com o commit", () => {
    const r = pub.versionar(lerTexto("index.html"), lerTexto("src/js/app.js"), SHA);
    const v = SHA.slice(0, 12);
    assert.match(r.html, new RegExp(`href="/src/css/style\\.css\\?v=${v}"`));
    assert.match(r.html, new RegExp(`src="/src/js/apps\\.js\\?v=${v}"`));
    assert.match(r.html, new RegExp(`src="/src/js/app\\.js\\?v=${v}"`));
    assert.doesNotMatch(r.html, /src="\/src\/js\/app\.js"/, "sobrou referencia sem versao");
    assert.match(r.appJs, new RegExp(`const VERSAO = "${v}";`));
});

test("publicar: recusa versao invalida e index.html sem as referencias esperadas", () => {
    assert.throws(() => pub.versionar(lerTexto("index.html"), lerTexto("src/js/app.js"), "main"), /versao invalida/);
    assert.throws(() => pub.versionar("<html></html>", lerTexto("src/js/app.js"), SHA), /esperava 1 ocorrencia/);
    assert.throws(() => pub.versionar(lerTexto("index.html"), "// sem VERSAO", SHA), /app\.js/);
});

test("publicar: app.js do repositorio sai com VERSAO = dev (o deploy troca)", () => {
    assert.match(lerTexto("src/js/app.js"), /const VERSAO = "dev";/);
});

test("publicar: home pre-renderizada no index.html (abas, destaques e pacotes)", SE_TEM_JSDOM, () => {
    const dir = montarSiteTemp();
    try {
        const r = pub.publicar(dir, SHA);
        const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
        assert.equal(r.destaques, DESTAQUES.length);
        assert.equal(r.pacotes, PACKS.length);
        assert.equal(r.abas, CATEGORIES.filter((c) => c.menu !== false).length + 2, "abas: categorias do menu + Inicio + Pacotes");
        assert.doesNotMatch(html, /<div class="mini-grid" id="destaqueGrid"><\/div>/, "destaques nao entraram");
        // a CSP (style-src 'self') bloqueia atributo style: o pre-render nao pode gerar nenhum
        const corpo = html.slice(html.indexOf("<body"));
        assert.doesNotMatch(corpo, /\sstyle="/, "pre-render gerou atributo style");
        assert.match(html, new RegExp(`icones/Google-Chrome\\.webp\\?v=${SHA.slice(0, 12)}`), "icone sem versao");
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("publicar: pagina publicada abre sem erro e o app.js redesenha sem duplicar", SE_TEM_JSDOM, () => {
    const { JSDOM } = require("jsdom");
    const dir = montarSiteTemp();
    try {
        pub.publicar(dir, SHA);
        const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
        const erros = [];
        const dom = new JSDOM(html, { runScripts: "outside-only", url: "https://winget.caiomartin.dev/" });
        const { window } = dom;
        window.addEventListener("error", (e) => erros.push(e.message));
        window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
        const antes = window.document.querySelectorAll("#destaqueGrid .card-mini").length;
        window.eval(["apps.js", "app.js"].map((f) => fs.readFileSync(path.join(dir, "src/js", f), "utf8")).join("\n;\n"));
        window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
        const d = window.document;
        assert.deepEqual(erros, []);
        assert.equal(antes, DESTAQUES.length, "HTML publicado ja deve trazer os destaques");
        assert.equal(d.querySelectorAll("#destaqueGrid .card-mini").length, DESTAQUES.length, "destaques duplicaram");
        assert.equal(d.querySelectorAll("#packGrid .pack-card").length, PACKS.length, "pacotes duplicaram");
        assert.equal(d.querySelectorAll("#categoryTabs .tab").length, CATEGORIES.filter((c) => c.menu !== false).length + 2, "abas duplicaram");
        // e continua funcionando: clicar num destaque seleciona
        d.querySelector("#destaqueGrid .card-mini").click();
        assert.equal(d.getElementById("selectedCount").textContent, "1");
        window.close();
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("deploy: usa publicar.js e confere o site no ar depois de publicar", () => {
    const wf = lerTexto(".github/workflows/deploy-pages.yml");
    assert.match(wf, /node scripts\/publicar\.js _site "\$\{GITHUB_SHA\}"/);
    assert.doesNotMatch(wf, /jsdelivr|@main\/src\/assets/i, "sobrou passo do CDN de icones");
    assert.match(wf, /conferir:[\s\S]*needs: deploy[\s\S]*src\/js\/app\.js\?v=\$V/);
    assert.match(wf, /site\.webmanifest _site\//, "manifest fora do site publicado");
});
