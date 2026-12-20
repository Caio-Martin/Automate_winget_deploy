/**
 * Essencial como vitrine, pacotes revisados e o instalador .exe com janela de
 * progresso (sem console).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const ler = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");
const CAT = new Function(ler("src/js/apps.js") +
    ";return { APPS, CATEGORIES, PACKS, DESTAQUES, ESSENCIAIS, appsDaCategoria };")();
const { APPS, PACKS, ESSENCIAIS, appsDaCategoria } = CAT;
const app = (id) => APPS.find((a) => a.id === id);

let JSDOM = null;
try { ({ JSDOM } = require("jsdom")); } catch { /* sem jsdom */ }
const SE_TEM_JSDOM = { skip: !JSDOM && "jsdom nao instalado" };

function montarPagina(url = "http://localhost/") {
    const w = new JSDOM(ler("index.html"), { runScripts: "outside-only", url, pretendToBeVisual: true }).window;
    w.localStorage.clear();
    w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
    w.scrollTo = () => {};
    w.eval(["src/js/apps.js", "src/js/app.js"].map(ler).join("\n;\n"));
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    return w;
}
const idsDaGrade = (w) => [...w.document.querySelectorAll("#appGrid .card")].map((c) => c.dataset.appId);
function abrirAba(w, chave) {
    w.document.querySelector(`#categoryTabs .tab[data-cat="${chave}"]`).click();
}

// ===== Essencial ============================================================

test("essencial: os apps da vitrine tambem moram na categoria real deles", () => {
    assert.ok(ESSENCIAIS.length >= 6);
    for (const id of ESSENCIAIS) {
        const a = app(id);
        assert.ok(a, `${id} nao existe no catalogo`);
        assert.notEqual(a.category, "essential", id);
        assert.ok(appsDaCategoria(a.category).includes(a), `${id} fora da categoria ${a.category}`);
    }
    assert.equal(app("Google.Chrome").category, "browsers");
    assert.equal(app("9NKSQGP7F2NH").category, "comm");
    assert.deepEqual(appsDaCategoria("essential").map((a) => a.id), ESSENCIAIS);
});

test("essencial: 'Todos' lista cada app uma vez", () => {
    const ids = appsDaCategoria("all").map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(ids.length, APPS.length);
});

test("grade: Chrome aparece em Navegadores e em Essencial", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    abrirAba(w, "browsers");
    assert.ok(idsDaGrade(w).includes("Google.Chrome"));
    abrirAba(w, "essential");
    assert.deepEqual(idsDaGrade(w), ESSENCIAIS);
});

test("busca: app da vitrine nao aparece duplicado", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const busca = w.document.getElementById("searchInput");
    for (const termo of ["chrome", "whatsapp", "java", "o"]) {
        busca.value = termo;
        busca.dispatchEvent(new w.Event("input"));
        const ids = idsDaGrade(w);
        assert.ok(ids.length > 0, termo);
        assert.equal(new Set(ids).size, ids.length, `duplicado na busca por ${termo}`);
    }
    busca.value = "chrome";
    busca.dispatchEvent(new w.Event("input"));
    assert.deepEqual(idsDaGrade(w), ["Google.Chrome"]);
});

test("selecao: marcar o Chrome no Essencial marca o card dele em Navegadores", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    abrirAba(w, "essential");
    w.document.querySelector('#appGrid .card[data-app-id="Google.Chrome"] button, #appGrid .card[data-app-id="Google.Chrome"]').click();
    abrirAba(w, "browsers");
    const card = w.document.querySelector('#appGrid .card[data-app-id="Google.Chrome"]');
    assert.ok(card.classList.contains("selected") || card.querySelector('[aria-pressed="true"]'), "Chrome desmarcado em Navegadores");
});

test("paginas: categoria Navegadores (estatica) inclui o Chrome", () => {
    const { gerarPaginas } = require("../scripts/paginas.js");
    assert.equal(typeof gerarPaginas, "function");
    assert.match(ler("scripts/paginas.js"), /cat\.appsDaCategoria\(item\.key\)/);
});

// ===== Pacotes ==============================================================

test("pacotes: ids existem, sem repeticao, tamanho razoavel", () => {
    for (const p of PACKS) {
        assert.equal(new Set(p.apps).size, p.apps.length, `${p.key} repete app`);
        // limite subiu para 14 (20/12/2026): o Caio pediu mais apps no Essencial do Windows (12) e no de TI (13)
        assert.ok(p.apps.length >= 4 && p.apps.length <= 14, `${p.key} com ${p.apps.length} apps`);
        for (const id of p.apps) assert.ok(app(id), `${p.key}: ${id} nao existe`);
    }
});

test("pacotes: cada um com apps do proprio tema", () => {
    const pack = (k) => PACKS.find((p) => p.key === k).apps;
    // Essencial do Windows e para qualquer pessoa: nada de ferramenta de dev. Exceção pedida pelo
    // Caio (20/12/2026): os assistentes de IA de uso geral (Claude e ChatGPT).
    const IA_DE_USO_GERAL = ["Anthropic.Claude", "OpenAI.ChatGPT"];
    for (const id of pack("windows-essentials")) {
        if (IA_DE_USO_GERAL.includes(id)) continue;
        assert.ok(!["dev"].includes(app(id).category), `${id} nao e essencial para qualquer pessoa`);
    }
    assert.ok(!pack("windows-essentials").includes("Microsoft.PowerToys"));
    assert.ok(pack("windows-essentials").includes("9NKSQGP7F2NH"), "WhatsApp no basico");
    assert.ok(pack("work").includes("Microsoft.Office"));
    assert.ok(pack("it-admin").includes("EclipseAdoptium.Temurin.8.JRE"), "Java livre no pacote de TI");
    assert.ok(!pack("it-admin").includes("Ubiquiti.WiFimanDesktop"), "ferramenta de um fabricante so");
    assert.ok(pack("dev-essentials").includes("Git.Git"));
    assert.ok(pack("gaming").includes("Valve.Steam"));
});

test("pacotes: enderecos antigos continuam existindo", () => {
    const slugs = PACKS.map((p) => p.slug);
    for (const s of ["essencial-do-windows", "essencial-de-dev", "essencial-de-ti", "essencial-de-ia", "receita-federal", "jogos", "midia-e-criacao"]) {
        assert.ok(slugs.includes(s), s);
    }
});

// ===== Instalador .exe com janela de progresso ===============================

test("exe: compilado como app de janela, com manifesto de interface", () => {
    const build = ler("scripts/build-stub.sh");
    assert.match(build, /--manifest gui/);
    assert.match(build, /-H=windowsgui/);
});

test("exe: winget roda sem abrir console e a janela usa o progresso nativo", () => {
    const main = ler("stub/main.go");
    assert.match(main, /CREATE_NO_WINDOW/);
    const ui = ler("stub/janela_windows.go");
    assert.match(ui, /TaskDialogIndirect/);
    assert.match(ui, /TDF_SHOW_PROGRESS_BAR/);
    assert.doesNotMatch(main, /fmt\.Print/, "nada de saida em console");
});
