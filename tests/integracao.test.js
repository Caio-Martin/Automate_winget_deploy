/**
 * Bateria de integracao: carrega index.html num DOM real (jsdom), executa
 * apps.js + app.js como a pagina executaria e interage com a interface.
 *
 * Os testes de toolkit.test.js sao estaticos (analisam texto e dados); estes
 * provam que a pagina REALMENTE monta e responde a clique. Sem isso, um erro
 * de runtime (id errado, funcao faltando) passaria batido.
 *
 * jsdom e dependencia SO de teste e fica em devDependencies: o site publicado
 * continua sem dependencia nenhuma.
 *
 * Rodar: node --test "tests/*.test.js"
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

let JSDOM;
try {
    ({ JSDOM } = require("jsdom"));
} catch {
    // Sem jsdom instalado, estes testes sao pulados em vez de falhar: a suite
    // estatica continua valendo e o CI instala a dependencia.
    test("integracao: jsdom nao instalado — rode `npm install`", { skip: true }, () => {});
}

const RAIZ = path.join(__dirname, "..");

function montarPagina() {
    const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
    const dom = new JSDOM(html, {
        runScripts: "outside-only",
        url: "http://localhost/",       // conta como local -> usa icones do disco
        pretendToBeVisual: true,
    });
    const { window } = dom;

    // localStorage do jsdom existe, mas garantimos estado limpo entre testes.
    window.localStorage.clear();

    // matchMedia nao e implementado pelo jsdom e o app usa para o tema.
    window.matchMedia = (q) => ({
        matches: false, media: q,
        addEventListener() {}, removeEventListener() {},
        addListener() {}, removeListener() {},
    });

    // Em navegador, dois <script> compartilham o escopo de script: o
    // `const CATEGORIES` de apps.js e visivel em app.js. Cada window.eval do
    // jsdom, porem, cria escopo PROPRIO -- avaliar separado da
    // "CATEGORIES is not defined". Por isso concatenamos antes de avaliar.
    const fonte = ["src/js/apps.js", "src/js/app.js"]
        .map((rel) => fs.readFileSync(path.join(RAIZ, rel), "utf8"))
        .join("\n;\n");
    window.eval(fonte);

    // app.js so inicializa no DOMContentLoaded; jsdom ja disparou, entao
    // emitimos de novo para rodar o init.
    window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
    return window;
}

const SE_TEM_JSDOM = { skip: !JSDOM };

// Pega o pacote com mais apps renderizado e devolve quantos itens a lista
// mostra, o total declarado no rodape e o texto do "+N mais".
function PACKS_DO_DOM(d) {
    return [...d.querySelectorAll("#packGrid .pack-card")].map((c) => ({
        itens: c.querySelectorAll(".pack-list li").length,
        total: Number(c.querySelector(".pack-count").textContent.match(/\d+/)[0]),
        mais: (c.querySelector(".pack-more") || {}).textContent || "",
    })).sort((a, b) => b.total - a.total)[0];
}

test("integracao: a home monta packs, destaques e categorias", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;

    assert.equal(d.getElementById("homeView").hidden, false, "home deveria estar visivel");
    assert.equal(d.getElementById("appGrid").hidden, true, "a grade deveria estar oculta na home");

    assert.ok(d.querySelectorAll("#packGrid .pack-card").length >= 5,
        "poucos packs renderizados");
    assert.ok(d.querySelectorAll("#destaqueGrid .card-mini").length >= 10,
        "poucos destaques renderizados");
    assert.ok(d.querySelectorAll("#categoryChips .cat-chip").length >= 6,
        "faltam chips de categoria");

    // Ordem do site de referência: categorias -> destaques -> pacotes; e nada depois.
    const secoes = [...d.querySelectorAll("#homeView .home-section h2")].map((h) => h.textContent);
    assert.deepEqual(secoes, ["Categorias principais", "Mais usados", "Pacotes prontos"]);

    // Pacote lista no maximo 5 apps e indica o resto com "+N mais".
    const maior = PACKS_DO_DOM(d);
    assert.ok(maior.itens <= 5, "pacote listou mais de 5 apps");
    if (maior.total > 5) assert.match(maior.mais, new RegExp(`\\+${maior.total - 5} mais`));

    // Estatisticas preenchidas pelo JS
    assert.match(d.getElementById("catalogStats").textContent, /pacotes prontos/);

    // Chips de categoria mostram so o nome, sem contagem.
    d.querySelectorAll("#categoryChips .cat-chip").forEach((c) => {
        assert.doesNotMatch(c.textContent, /\d/, `chip com numero: "${c.textContent.trim()}"`);
    });
});

test("integracao: aba Inicio existe e e a ativa no primeiro carregamento", SE_TEM_JSDOM, () => {
    const d = montarPagina().document;
    const ativa = d.querySelector("#categoryTabs .tab.active");
    assert.ok(ativa, "nenhuma aba ativa");
    assert.match(ativa.textContent, /Início/);
});

test("integracao: clicar em 'Adicionar' no pack seleciona todos os apps dele", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;

    const card = d.querySelector("#packGrid .pack-card");
    const botao = card.querySelector("button");
    const qtd = Number(card.querySelector(".pack-count").textContent.match(/\d+/)[0]);

    assert.match(botao.textContent, /Adicionar/);
    botao.click();

    assert.equal(d.getElementById("selectedCount").textContent, String(qtd));
    assert.equal(d.getElementById("generateBtn").disabled, false);

    // O card reflete o estado e o botao vira "Remover"
    const cardAtualizado = d.querySelector("#packGrid .pack-card");
    assert.ok(cardAtualizado.classList.contains("selected"));
    assert.match(cardAtualizado.querySelector("button").textContent, /Remover/);
});

test("integracao: clicar num card de 'Mais usados' seleciona o app", SE_TEM_JSDOM, () => {
    const d = montarPagina().document;
    const botao = () => d.querySelector("#destaqueGrid .card-mini .sel-check");
    assert.equal(botao().getAttribute("aria-pressed"), "false");
    botao().click();
    assert.equal(d.getElementById("selectedCount").textContent, "1");
    assert.ok(d.querySelector("#destaqueGrid .card-mini").classList.contains("selected"),
        "card nao ficou marcado");
    assert.equal(botao().getAttribute("aria-pressed"), "true", "botao redondo nao refletiu a selecao");
    assert.match(botao().getAttribute("aria-label"), /^Remover /);
    assert.ok(d.querySelector("#destaqueGrid .card-mini-pub").textContent.length > 0,
        "fabricante vazio");
});

// --- Selecao no padrao do site de referência -------------------------------------------

test("integracao: sem barra flutuante; contagem fica no botao Instalar", SE_TEM_JSDOM, () => {
    const d = montarPagina().document;
    assert.equal(d.getElementById("selectionBar"), null, "barra de selecao deveria ter sido removida");
    const selo = d.getElementById("selectedCount");
    assert.ok(selo.closest("#generateBtn"), "contagem deveria ficar dentro do botao Instalar");
    assert.equal(selo.hidden, true, "selo visivel sem nada selecionado");
    d.querySelector("#destaqueGrid .card-mini").click();
    assert.equal(selo.hidden, false);
    assert.equal(selo.textContent, "1");
    assert.match(d.getElementById("generateBtn").getAttribute("aria-label"), /1 app selecionado/);
    d.querySelectorAll("#destaqueGrid .card-mini").forEach((c, i) => { if (i > 0 && i < 8) c.click(); });
    assert.equal(selo.textContent, "8");
    d.getElementById("clearBtn").click();
    assert.equal(selo.hidden, true, "limpar nao escondeu o selo");
    assert.equal(d.getElementById("generateBtn").disabled, true);
});

test("integracao: campo Categoria vem antes das abas, com opcoes agrupadas", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;
    const btn = d.getElementById("categoryBtn");
    const menu = d.getElementById("categoryMenu");
    assert.ok(d.querySelector(".tabs-wrap").firstElementChild.contains(btn), "campo deveria ser o primeiro da linha");
    assert.equal(menu.hidden, true);
    btn.click();
    assert.equal(menu.hidden, false, "menu nao abriu");
    assert.equal(btn.getAttribute("aria-expanded"), "true");
    const grupos = [...menu.querySelectorAll(".cat-menu-title")].map((t) => t.textContent);
    assert.deepEqual(grupos, ["Navegar", "Dia a dia", "Trabalho", "Lazer"]);
    const chaves = [...menu.querySelectorAll(".cat-menu-item")].map((b) => b.dataset.cat);
    const { CATEGORIES } = new Function(
        fs.readFileSync(path.join(__dirname, "..", "src", "js", "apps.js"), "utf8") + ";return { CATEGORIES };")();
    for (const c of CATEGORIES) assert.ok(chaves.includes(c.key), `${c.key} fora do menu`);
    menu.querySelector('[data-cat="dev"]').click();
    assert.equal(menu.hidden, true, "menu nao fechou ao escolher");
    assert.match(d.querySelector("#categoryTabs .tab.active").textContent, /Desenvolvimento/);
    assert.equal(d.getElementById("categoryBtnValue").textContent, "Desenvolvimento");
    // aba clicada atualiza o campo; Esc e clique fora fecham o menu
    [...d.querySelectorAll("#categoryTabs .tab")].find((t) => /Navegadores/.test(t.textContent)).click();
    assert.equal(d.getElementById("categoryBtnValue").textContent, "Navegadores");
    btn.click();
    d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape" }));
    assert.equal(menu.hidden, true, "Esc nao fechou");
    btn.click();
    d.body.click();
    assert.equal(menu.hidden, true, "clique fora nao fechou");
});

test("integracao: o mesmo app fica marcado na grade e nos destaques", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;
    const chrome = d.querySelector('#destaqueGrid [data-app-id="Google.Chrome"]');
    chrome.click();
    const busca = d.getElementById("searchInput");
    busca.value = "chrome";
    busca.dispatchEvent(new w.Event("input"));
    const naGrade = d.querySelector('#appGrid [data-app-id="Google.Chrome"]');
    assert.ok(naGrade.classList.contains("selected"), "grade nao mostra o app ja selecionado");
    naGrade.querySelector(".sel-check").click();
    assert.equal(d.getElementById("selectedCount").textContent, "0");
});

test("integracao: tela de instalacao troca de formato pelas abas", SE_TEM_JSDOM, () => {
    const d = montarPagina().document;
    d.querySelector("#packGrid .pack-card button").click();
    d.getElementById("generateBtn").click();
    assert.equal(d.getElementById("homeView").hidden, true, "home deveria sumir na tela de instalacao");
    const pane = (f) => d.querySelector(`.fmt-pane[data-pane="${f}"]`);
    assert.equal(pane("exe").hidden, false, "aba padrao deveria ser o instalador .exe (como no site de referência)");
    assert.equal(pane("bat").hidden, true);
    d.querySelector('.fmt-tab[data-fmt="json"]').click();
    assert.equal(pane("json").hidden, false);
    assert.equal(pane("bat").hidden, true);
    assert.ok(JSON.parse(d.getElementById("jsonOutput").value).Sources.length > 0, "JSON vazio na aba");
    assert.match(d.getElementById("selAppsTitle").textContent, /Apps selecionados \(\d+\)/);
});

test("integracao: remover o ultimo app na tela de instalacao volta para a home", SE_TEM_JSDOM, () => {
    const d = montarPagina().document;
    d.querySelector("#destaqueGrid .card-mini").click();
    d.getElementById("generateBtn").click();
    assert.equal(d.getElementById("scriptPanel").hidden, false);
    d.querySelector("#selApps .sel-tray-x").click();
    assert.equal(d.getElementById("scriptPanel").hidden, true, "tela de instalacao ficou vazia aberta");
    assert.equal(d.getElementById("homeView").hidden, false);
});

test("integracao: clicar em 'Remover' desfaz a selecao do pack", SE_TEM_JSDOM, () => {
    const d = montarPagina().document;
    const botao = () => d.querySelector("#packGrid .pack-card button");
    botao().click();
    botao().click();
    assert.equal(d.getElementById("selectedCount").textContent, "0");
    assert.equal(d.getElementById("generateBtn").disabled, true);
});

test("integracao: selecao sobrevive via localStorage", SE_TEM_JSDOM, () => {
    const w1 = montarPagina();
    w1.document.querySelector("#packGrid .pack-card button").click();
    const salvo = w1.localStorage.getItem("winget-toolkit-selection");
    assert.ok(JSON.parse(salvo).length > 0, "nada foi persistido");
});

test("integracao: buscar troca a home pela grade filtrada", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;
    const busca = d.getElementById("searchInput");

    busca.value = "chrome";
    busca.dispatchEvent(new w.Event("input"));

    assert.equal(d.getElementById("homeView").hidden, true, "home deveria sumir na busca");
    assert.equal(d.getElementById("appGrid").hidden, false, "grade deveria aparecer");
    const nomes = [...d.querySelectorAll("#appGrid .card-name")].map((e) => e.textContent);
    assert.ok(nomes.some((n) => /Chrome/i.test(n)), "Chrome nao apareceu na busca");
    assert.ok(nomes.length < 10, "busca nao filtrou (trouxe o catalogo todo)");
});

test("integracao: busca sem resultado mostra estado vazio", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;
    const busca = d.getElementById("searchInput");
    busca.value = "zzzzzznaoexiste";
    busca.dispatchEvent(new w.Event("input"));
    assert.equal(d.getElementById("emptyState").hidden, false);
    assert.equal(d.querySelectorAll("#appGrid .card").length, 0);
});

test("integracao: clicar numa categoria abre a grade daquela categoria", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;

    const cat = [...d.querySelectorAll("#categoryChips .cat-chip")]
        .find((b) => /Navegadores/.test(b.textContent));
    assert.ok(cat, "card da categoria Navegadores nao encontrado");
    cat.click();

    assert.equal(d.getElementById("homeView").hidden, true);
    assert.equal(d.getElementById("appGrid").hidden, false);
    const nomes = [...d.querySelectorAll("#appGrid .card-name")].map((e) => e.textContent);
    assert.ok(nomes.includes("Mozilla Firefox"), "grade nao mostrou os navegadores");
});

test("integracao: gerar script abre o painel com os 3 botoes de download", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;

    d.querySelector("#packGrid .pack-card button").click();
    d.getElementById("generateBtn").click();

    const painel = d.getElementById("scriptPanel");
    assert.equal(painel.hidden, false, "painel nao abriu");

    const script = d.getElementById("scriptOutput").value;
    assert.match(script, /winget install/);
    assert.match(script, /IsInRole/);

    ["downloadBtn", "downloadPs1Btn", "downloadJsonBtn"].forEach((id) => {
        assert.ok(d.getElementById(id), `botao ${id} ausente`);
    });
    // A nota sobre .exe precisa estar visivel no painel, nao escondida.
    assert.match(d.querySelector(".script-footnote").textContent, /\.exe/);
});

test("integracao: alternar 'silenciosa' regenera o script na hora", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;
    d.querySelector("#packGrid .pack-card button").click();
    d.getElementById("generateBtn").click();

    const toggle = d.getElementById("silentToggle");
    assert.match(d.getElementById("scriptOutput").value, /--silent/);

    toggle.checked = false;
    toggle.dispatchEvent(new w.Event("change"));
    assert.doesNotMatch(d.getElementById("scriptOutput").value, /--silent/);
});

test("integracao: os 3 downloads produzem conteudo com o nome certo", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;

    // Intercepta o <a download> que o app cria, sem baixar nada de verdade.
    const baixados = [];
    w.URL.createObjectURL = (blob) => {
        baixados.push(blob);
        return "blob:fake";
    };
    w.URL.revokeObjectURL = () => {};
    const criar = d.createElement.bind(d);
    const nomes = [];
    d.createElement = function (tag) {
        const elemento = criar(tag);
        if (tag === "a") {
            elemento.click = () => nomes.push(elemento.download);
        }
        return elemento;
    };

    d.querySelector("#packGrid .pack-card button").click();
    d.getElementById("generateBtn").click();
    d.getElementById("downloadBtn").click();
    d.getElementById("downloadPs1Btn").click();
    d.getElementById("downloadJsonBtn").click();

    assert.deepEqual(nomes, ["win-auto.bat", "win-auto.ps1", "winget-packages.json"]);
    assert.equal(baixados.length, 3, "nem todo download gerou blob");
});

test("integracao: limpar selecao zera contagem e desmarca os packs", SE_TEM_JSDOM, () => {
    const d = montarPagina().document;
    d.querySelector("#packGrid .pack-card button").click();
    d.getElementById("clearBtn").click();
    assert.equal(d.getElementById("selectedCount").textContent, "0");
});

test("integracao: nenhum erro de console durante o carregamento", SE_TEM_JSDOM, () => {
    // Um id trocado ou funcao faltando aparece aqui antes de chegar em producao.
    const erros = [];
    const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
    const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/" });
    const w = dom.window;
    w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
    w.onerror = (e) => erros.push(String(e));
    const origemErro = w.console.error;
    w.console.error = (...a) => { erros.push(a.join(" ")); origemErro(...a); };

    const fonte = ["src/js/apps.js", "src/js/app.js"]
        .map((rel) => fs.readFileSync(path.join(RAIZ, rel), "utf8"))
        .join("\n;\n");
    w.eval(fonte);
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));

    assert.deepEqual(erros, []);
});
