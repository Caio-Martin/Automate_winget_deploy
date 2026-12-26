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
    assert.ok(d.querySelectorAll("#destaqueGrid .card-mini").length >= 5,
        "poucos destaques renderizados");
    // Ordem da home: destaques -> pacotes; sem a secao de categorias (as abas ja fazem isso).
    const secoes = [...d.querySelectorAll("#homeView .home-section h2")].map((h) => h.textContent);
    assert.deepEqual(secoes, ["Recomendados", "Pacotes prontos", "Perguntas frequentes"]);
    assert.equal(d.getElementById("categoryChips"), null, "secao de categorias voltou para a home");

    // Pacote lista no maximo 5 apps e indica o resto com "+N mais".
    const maior = PACKS_DO_DOM(d);
    assert.ok(maior.itens <= 5, "pacote listou mais de 5 apps");
    if (maior.total > 5) assert.match(maior.mais, new RegExp(`\\+${maior.total - 5} mais`));

    // Cabecalho sem contagem de apps, categorias e pacotes
    assert.equal(d.getElementById("catalogStats"), null);
    assert.doesNotMatch(d.querySelector(".brand").textContent, /aplicativos em|pacotes prontos/);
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

// --- Selecao -------------------------------------------------------------------

test("integracao: barra fixa no rodape sempre a vista, com dica sem nada marcado", SE_TEM_JSDOM, () => {
    const d = montarPagina().document;
    const barra = d.getElementById("actionBar");
    // Sem nada marcado: barra a vista com a dica e o botao desativado (proximo passo claro).
    assert.equal(barra.hidden, false, "barra escondida sem nada selecionado");
    assert.equal(d.getElementById("actionDica").hidden, false);
    assert.equal(d.getElementById("actionCount").hidden, true);
    assert.equal(d.getElementById("generateBtn").disabled, true);
    assert.equal(d.getElementById("generateBtn").closest("#actionBar"), barra, "Gerar script fora da barra");
    d.querySelector("#destaqueGrid .card-mini").click();
    assert.equal(barra.hidden, false);
    assert.equal(d.getElementById("actionDica").hidden, true);
    assert.equal(d.getElementById("actionCount").textContent.replace(/\s+/g, " ").trim(), "1 selecionado");
    d.querySelectorAll("#destaqueGrid .card-mini").forEach((c, i) => { if (i > 0 && i < 6) c.click(); });
    assert.equal(d.getElementById("selectedCount").textContent, "6");
    assert.equal(d.getElementById("selectedLabel").textContent, "selecionados");
    // some na tela de instalacao e volta ao fechar
    d.getElementById("generateBtn").click();
    assert.equal(barra.hidden, true, "barra deveria sumir na tela de instalacao");
    d.getElementById("addMoreBtn").click();
    assert.equal(barra.hidden, false);
    d.getElementById("clearSelBtn").click();
    assert.equal(barra.hidden, false, "limpar escondeu a barra");
    assert.equal(d.getElementById("actionDica").hidden, false, "dica nao voltou ao limpar");
    assert.equal(d.getElementById("generateBtn").disabled, true);
});

test("integracao: aba Pacotes fica antes de Todos e mostra os pacotes agrupados", SE_TEM_JSDOM, () => {
    const d = montarPagina().document;
    assert.equal(d.getElementById("categoryMenu"), null, "menu Categoria deveria ter sido removido");
    const nomes = [...d.querySelectorAll("#categoryTabs .tab")].map((t) => t.textContent.trim());
    assert.deepEqual(nomes.slice(-2), ["Pacotes", "Todos"]);
    assert.ok(d.querySelector('#categoryTabs .tab[data-cat="packs"] svg'), "aba sem icone");
    d.querySelector('#categoryTabs .tab[data-cat="packs"]').click();
    assert.equal(d.getElementById("packsView").hidden, false);
    assert.equal(d.getElementById("homeView").hidden, true);
    assert.equal(d.getElementById("appGrid").hidden, true);
    const cards = d.querySelectorAll("#packsViewGrid .pack-card");
    assert.ok(cards.length >= 6, "pacotes nao renderizados");
    const qtd = Number(cards[0].querySelector(".pack-count").textContent.match(/\d+/)[0]);
    cards[0].querySelector("button").click();
    assert.equal(d.getElementById("selectedCount").textContent, String(qtd));
    assert.match(d.querySelector("#packsViewGrid .pack-card button").textContent, /Remover/);
});

test("integracao: nem cabecalho nem linha das abas tem botao de instalar ou limpar", SE_TEM_JSDOM, () => {
    const d = montarPagina().document;
    const topo = d.querySelector(".topbar");
    assert.equal(topo.querySelector("#generateBtn"), null);
    assert.equal(topo.querySelector("#clearSelBtn, #clearBtn"), null);
    // limpar fica na lista da tela de instalacao
    d.querySelector("#destaqueGrid .card-mini").click();
    d.getElementById("generateBtn").click();
    assert.ok(d.getElementById("clearBtn").closest("#scriptPanel"));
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
    assert.equal(pane("exe").hidden, false, "aba padrao deveria ser o instalador .exe");
    assert.equal(pane("bat").hidden, true);
    d.querySelector('.fmt-tab[data-fmt="json"]').click();
    assert.equal(pane("json").hidden, false);
    assert.equal(pane("bat").hidden, true);
    assert.ok(JSON.parse(d.getElementById("jsonOutput").value).Sources.length > 0, "JSON vazio na aba");
    assert.match(d.getElementById("selAppsTitle").textContent, /Programas selecionados \(\d+\)/);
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

test("integracao: busca sem resultado mostra estado vazio", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ gerado: "x", total: 1, pacotes: [["Outro.Programa", "Outro Programa"]] }) });
    const busca = d.getElementById("searchInput");
    busca.value = "zzzzzznaoexiste";
    busca.dispatchEvent(new w.Event("input"));
    await new Promise((r) => setTimeout(r, 300)); // espera da busca + indice carregado e sem resultado
    assert.equal(d.getElementById("emptyState").hidden, false);
    assert.equal(d.querySelectorAll("#appGrid .card").length, 0);
});

test("integracao: clicar numa categoria abre a grade daquela categoria", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;

    const cat = [...d.querySelectorAll("#categoryTabs .tab")]
        .find((b) => /Navegadores/.test(b.textContent));
    assert.ok(cat, "aba Navegadores nao encontrada");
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
    assert.match(d.querySelector('.fmt-pane[data-pane="exe"] .script-footnote').textContent, /\.exe/);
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

test("integracao: clicar no pacote abre a pagina do pacote", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    const card = d.querySelector("#packGrid .pack-card");
    card.querySelector("h3").click();
    const pag = d.getElementById("packDetail");
    assert.equal(pag.hidden, false, "pagina do pacote nao abriu");
    assert.equal(d.getElementById("homeView").hidden, true);
    assert.equal(d.getElementById("packDetailTitle").textContent, card.querySelector("h3").textContent);
    const cards = d.querySelectorAll("#packDetailGrid .pack-app");
    const total = Number(card.querySelector(".pack-count").textContent.match(/\d+/)[0]);
    assert.equal(cards.length, total, "pagina nao lista todos os apps do pacote");
    assert.ok(cards[0].querySelector(".card-icon img") && cards[0].querySelector(".pack-app-meta code"));
    assert.match(d.getElementById("packDetailBadges").textContent, new RegExp(`${total} programas`));
    // nada marcado ao abrir
    assert.equal(d.getElementById("selectedCount").textContent, "0");

    // Adicionar a selecao marca tudo; desmarcar um app pelo card funciona
    d.getElementById("packAdicionarBtn").click();
    assert.equal(d.getElementById("selectedCount").textContent, String(total));
    assert.match(d.getElementById("packAdicionarBtn").textContent, /Remover/);
    cards[0].querySelector(".sel-check").click();
    assert.equal(d.getElementById("selectedCount").textContent, String(total - 1));
    assert.match(d.getElementById("packDetailBadges").textContent, /na seleção/);

    // Instalar marca tudo e abre a tela de instalacao
    d.getElementById("packInstalarBtn").click();
    assert.equal(d.getElementById("scriptPanel").hidden, false);
    assert.equal(pag.hidden, true, "pagina do pacote ficou visivel junto com a tela de instalacao");
    assert.equal(d.getElementById("selectedCount").textContent, String(total));

    // Voltar sai da pagina (volta no historico: o pacote foi aberto de dentro
    // do site); o botao do card continua so marcando, sem abrir
    // (x1: fechar a tela de instalacao tira do historico a entrada que ela
    // criou, com history.back(); por isso pode chegar mais de um popstate.)
    d.getElementById("addMoreBtn").click();
    const voltou = new Promise((ok) => {
        const ver = () => { if (w.location.pathname === "/") { w.removeEventListener("popstate", ver); ok(); } };
        w.addEventListener("popstate", ver);
    });
    d.getElementById("packVoltar").click();
    await voltou;
    assert.equal(pag.hidden, true);
    assert.equal(w.location.pathname, "/");
    d.querySelector('#categoryTabs .tab[data-cat="packs"]').click();
    d.querySelector("#packsViewGrid .pack-card button").click();
    assert.equal(pag.hidden, true, "botao do card nao deveria abrir a pagina");
});
