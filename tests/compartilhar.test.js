/**
 * Compartilhar lista e faixas do ?s= (noite 26/12, x5):
 * - M06/M07 botao "Compartilhar lista": navigator.share quando existe; sem ele,
 *   menu com "Copiar link" e "Enviar pelo WhatsApp" (wa.me, texto pronto),
 *   teclado (setas, Home/End, Esc fecha so o menu), clique fora fecha;
 * - B5 extras nao vao no link: um aviso so no painel; so extras = desativado;
 * - M07 quem abre ?s= sem selecao ve "Lista compartilhada com voce";
 * - U05 ?s= sem codigo valido: "Este link nao tem programas que reconhecemos.";
 * - a faixa do B6 fecha ao navegar e com o Voltar do navegador.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

let JSDOM;
try {
    ({ JSDOM } = require("jsdom"));
} catch {
    test("compartilhar: jsdom nao instalado — rode `npm install`", { skip: true }, () => {});
}
const SE = { skip: !JSDOM };
const RAIZ = path.join(__dirname, "..");
const SELECAO = "winget-toolkit-selection";
const EXTRAS = "winget-toolkit-extras";
const FONTE = ["src/js/apps.js", "src/js/app.js"].map((r) => fs.readFileSync(path.join(RAIZ, r), "utf8")).join("\n;\n");
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// O jsdom dispara o DOMContentLoaded sozinho (assincrono): esperar por ele em vez
// de disparar outro (init() rodaria duas vezes e a segunda fecharia as faixas).
async function montarPagina({ selecao, extras, url = "http://localhost/", share, clip } = {}) {
    const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
    const dom = new JSDOM(html, { runScripts: "outside-only", url, pretendToBeVisual: true });
    const { window } = dom;
    window.localStorage.clear();
    if (selecao) window.localStorage.setItem(SELECAO, JSON.stringify(selecao));
    if (extras) window.localStorage.setItem(EXTRAS, JSON.stringify(extras));
    window.matchMedia = (q) => ({ matches: false, media: q,
        addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    window.scrollTo = () => {};
    window.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
    window.URL.createObjectURL = () => "blob:x";
    window.URL.revokeObjectURL = () => {};
    window.HTMLAnchorElement.prototype.click = function () {};
    if (share) Object.defineProperty(window.navigator, "share", { value: share, configurable: true });
    if (clip) Object.defineProperty(window.navigator, "clipboard", { value: clip, configurable: true });
    window.eval(FONTE);
    await new Promise((ok) => window.document.addEventListener("DOMContentLoaded", ok, { once: true }));
    return window;
}

const $ = (w, id) => w.document.getElementById(id);
const anuncio = (w) => $(w, "anuncio").textContent.trim();
const tecla = (w, alvo, key) => alvo.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const clicar = (w, alvo) => alvo.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const popstate = (w) => new Promise((ok) => w.addEventListener("popstate", ok, { once: true }));
const EXTRA = [["Zzteste.Famoso", "Zz Famoso", "", "Zz Corp", 3, 1]];

async function abrirPainel(opcoes) {
    const w = await montarPagina({ selecao: ["Google.Chrome", "VideoLAN.VLC"], ...opcoes });
    $(w, "generateBtn").click();
    assert.equal($(w, "scriptPanel").hidden, false);
    return w;
}

test("M06: sem navigator.share abre o menu com Copiar link e WhatsApp (texto pronto, sem rastreio)", SE, async () => {
    const w = await abrirPainel();
    const btn = $(w, "compartilharBtn");
    assert.equal(btn.textContent, "Compartilhar lista");
    assert.equal(btn.getAttribute("aria-haspopup"), "menu");
    // fica ao lado do "Copiar link da seleção"
    assert.equal($(w, "shareBtn").nextElementSibling.id, "compartilhar");
    btn.click();
    const menu = $(w, "compartilharMenu");
    assert.equal(menu.hidden, false);
    assert.equal(btn.getAttribute("aria-expanded"), "true");
    const itens = [...menu.querySelectorAll("[role=menuitem]")];
    assert.deepEqual(itens.map((i) => i.textContent), ["Copiar link", "Enviar pelo WhatsApp"]);
    assert.equal(w.document.activeElement, itens[0], "foco não foi para o 1º item");
    const zap = new URL(itens[1].href);
    assert.equal(zap.origin + zap.pathname, "https://wa.me/");
    const texto = zap.searchParams.get("text");
    assert.match(texto, /^Montei uma lista de programas para instalar de uma vez no Windows: http:\/\/localhost\/\?s=[0-9a-v]+$/);
    assert.doesNotMatch(itens[1].href + texto, /utm_|fbclid|ref=/i);
    assert.equal(itens[1].getAttribute("rel"), "noopener noreferrer");
    assert.match(anuncio(w), /Menu de compartilhar aberto/);
});

test("M06: teclado no menu (setas, Home/End, Esc fecha só o menu e devolve o foco)", SE, async () => {
    const w = await abrirPainel();
    const btn = $(w, "compartilharBtn");
    btn.click();
    const [copiar, zap] = $(w, "compartilharMenu").querySelectorAll("[role=menuitem]");
    tecla(w, copiar, "ArrowDown");
    assert.equal(w.document.activeElement, zap);
    tecla(w, zap, "ArrowDown");
    assert.equal(w.document.activeElement, copiar, "seta não dá a volta");
    tecla(w, copiar, "ArrowUp");
    assert.equal(w.document.activeElement, zap);
    tecla(w, zap, "Home");
    assert.equal(w.document.activeElement, copiar);
    tecla(w, copiar, "End");
    assert.equal(w.document.activeElement, zap);
    tecla(w, zap, "Escape");
    assert.equal($(w, "compartilharMenu").hidden, true);
    assert.equal(btn.getAttribute("aria-expanded"), "false");
    assert.equal(w.document.activeElement, btn);
    assert.equal($(w, "scriptPanel").hidden, false, "Esc do menu fechou o painel");
    // Esc de novo (menu fechado) fecha o painel, como antes
    tecla(w, btn, "Escape");
    assert.equal($(w, "scriptPanel").hidden, true);
});

test("M06: Tab e clique fora fecham o menu; clicar de novo no botão também", SE, async () => {
    const w = await abrirPainel();
    const btn = $(w, "compartilharBtn");
    const menu = $(w, "compartilharMenu");
    btn.click();
    tecla(w, w.document.activeElement, "Tab");
    assert.equal(menu.hidden, true);
    btn.click();
    clicar(w, $(w, "selAppsTitle"));
    assert.equal(menu.hidden, true);
    btn.click();
    btn.click();
    assert.equal(menu.hidden, true);
});

test("M06: Copiar link do menu copia o ?s= e anuncia; WhatsApp fecha o menu e anuncia", SE, async () => {
    let copiado = "";
    const w = await abrirPainel({ clip: { writeText: async (t) => { copiado = t; } } });
    const btn = $(w, "compartilharBtn");
    btn.click();
    $(w, "compartilharMenu").querySelector("[data-compartilhar=copiar]").click();
    await esperar(10);
    assert.match(copiado, /^http:\/\/localhost\/\?s=[0-9a-v]+$/);
    assert.equal(btn.textContent, "Link copiado!");
    assert.match(anuncio(w), /Link da seleção copiado/);
    assert.equal(w.document.activeElement, btn);
    btn.click();
    const zap = $(w, "compartilharMenu").querySelector("[data-compartilhar=whatsapp]");
    zap.addEventListener("click", (e) => e.preventDefault()); // jsdom nao abre aba
    clicar(w, zap);
    assert.equal($(w, "compartilharMenu").hidden, true);
    assert.match(anuncio(w), /Abrindo o WhatsApp/);
});

test("M06: com navigator.share usa o menu do sistema (title, text, url); cancelar não abre o menu", SE, async () => {
    const chamadas = [];
    let falha = null;
    const w = await abrirPainel({ share: async (d) => { chamadas.push(d); if (falha) throw falha; } });
    $(w, "compartilharBtn").click();
    await esperar(10);
    assert.equal(chamadas.length, 1);
    assert.equal(chamadas[0].text, "Montei uma lista de programas para instalar de uma vez no Windows:");
    assert.match(chamadas[0].url, /^http:\/\/localhost\/\?s=[0-9a-v]+$/);
    assert.ok(chamadas[0].title);
    assert.equal($(w, "compartilharMenu").hidden, true);
    assert.match(anuncio(w), /Lista compartilhada/);
    falha = Object.assign(new Error("x"), { name: "AbortError" });
    $(w, "compartilharBtn").click();
    await esperar(10);
    assert.equal($(w, "compartilharMenu").hidden, true, "cancelar abriu o menu");
    falha = Object.assign(new Error("x"), { name: "NotAllowedError" });
    $(w, "compartilharBtn").click();
    await esperar(10);
    assert.equal($(w, "compartilharMenu").hidden, false, "erro do share sem o menu de reserva");
});

test("B5: com extras o aviso é um só e o anúncio do compartilhar repete; só extras desativa", SE, async () => {
    let w = await abrirPainel({ selecao: ["Google.Chrome", "Zzteste.Famoso"], extras: EXTRA });
    assert.equal(w.document.querySelectorAll("#scriptPanel .winget-aviso:not([hidden])").length, 1, "mais de um aviso no painel");
    assert.match($(w, "exeAvisoExtras").textContent, /1 programa do catálogo completo não vai no link da lista/);
    $(w, "compartilharBtn").click();
    assert.match(anuncio(w), /1 programa do catálogo completo não vai no link/);
    assert.doesNotMatch($(w, "compartilharMenu").querySelector("a").href, /Famoso/);
    w = await abrirPainel({ selecao: ["Zzteste.Famoso"], extras: EXTRA });
    assert.equal($(w, "compartilharBtn").disabled, true);
    $(w, "compartilharBtn").click();
    assert.equal($(w, "compartilharMenu").hidden, true);
});

test("M07: abrir ?s= sem seleção mostra 'Lista compartilhada com você', fechável", SE, async () => {
    const w = await montarPagina({ url: "http://localhost/?s=6" }); // Chrome + 1
    assert.equal($(w, "scriptPanel").hidden, false);
    const faixa = w.document.querySelector("#faixaCompartilhada");
    assert.ok(faixa, "sem faixa");
    assert.ok(faixa.classList.contains("faixa-link"), "não reaproveitou o estilo do X1");
    assert.match(faixa.textContent, /Lista compartilhada com você: 2 programas já marcados\. Confira a lista abaixo e baixe o instalador\./);
    assert.match(anuncio(w), /Lista compartilhada com você: 2 programas/);
    assert.equal(w.document.querySelector("#faixaLink"), null, "faixa do B6 apareceu sem seleção anterior");
    faixa.querySelector(".faixa-fechar").click();
    assert.equal(w.document.querySelector("#faixaCompartilhada"), null);
    assert.equal(w.document.activeElement, $(w, "panelTitle"));
});

test("M07: a faixa some ao sair do painel; com seleção anterior diferente vale só a do B6", SE, async () => {
    let w = await montarPagina({ url: "http://localhost/?s=2" });
    assert.match(w.document.querySelector("#faixaCompartilhada").textContent, /1 programa já marcado/);
    $(w, "addMoreBtn").click();
    assert.equal(w.document.querySelector("#faixaCompartilhada"), null);
    w = await montarPagina({ selecao: ["VideoLAN.VLC"], url: "http://localhost/?s=2" });
    assert.ok(w.document.querySelector("#faixaLink"));
    assert.equal(w.document.querySelector("#faixaCompartilhada"), null);
    w.document.querySelector('#faixaLink [data-escolha="juntar"]').click();
    assert.equal(w.document.querySelector("#faixaCompartilhada"), null);
});

test("U05: ?s= sem código válido avisa e não mexe na seleção", SE, async () => {
    for (const q of ["?s=", "?s=!!!", "?apps=zz~"]) {
        const w = await montarPagina({ selecao: ["VideoLAN.VLC"], url: `http://localhost/${q}` });
        const faixa = w.document.querySelector("#faixaCompartilhada");
        assert.ok(faixa, `sem aviso em ${q}`);
        assert.match(faixa.textContent, /Este link não tem programas que reconhecemos\./);
        assert.equal($(w, "scriptPanel").hidden, true);
        assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["VideoLAN.VLC"]);
        faixa.querySelector(".faixa-fechar").click();
        assert.equal(w.document.querySelector("#faixaCompartilhada"), null);
    }
    const w = await montarPagina({ url: "http://localhost/" });
    assert.equal(w.document.querySelector("#faixaCompartilhada"), null, "aviso sem link");
});

test("B6/x5: faixa Substituir/Juntar fecha ao trocar de aba e na busca, sem mexer na seleção", SE, async () => {
    let w = await montarPagina({ selecao: ["VideoLAN.VLC"], url: "http://localhost/?s=2" });
    assert.ok(w.document.querySelector("#faixaLink"));
    clicar(w, w.document.querySelector('#categoryTabs .tab[data-cat="packs"]'));
    assert.equal(w.document.querySelector("#faixaLink"), null, "faixa ficou depois de trocar de aba");
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["VideoLAN.VLC"]);
    await esperar(50);
    assert.equal(w.location.pathname, "/pacotes/");
    w = await montarPagina({ selecao: ["VideoLAN.VLC"], url: "http://localhost/?s=2" });
    const busca = $(w, "searchInput");
    busca.value = "chrome";
    busca.dispatchEvent(new w.Event("input", { bubbles: true }));
    assert.equal(w.document.querySelector("#faixaLink"), null, "faixa ficou na busca");
});

test("B6/x5: Voltar do navegador fecha a faixa e fica na mesma tela", SE, async () => {
    const w = await montarPagina({ selecao: ["VideoLAN.VLC"], url: "http://localhost/?s=2" });
    assert.equal(w.history.state && w.history.state.faixa, true);
    const voltou = popstate(w);
    w.history.back();
    await voltou;
    assert.equal(w.document.querySelector("#faixaLink"), null);
    assert.equal(w.location.pathname, "/");
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["VideoLAN.VLC"]);
    assert.match(anuncio(w), /Aviso do link fechado/);
});

test("B6/x5: Substituir reaproveita a entrada da faixa; fechar o painel não deixa entrada órfã", SE, async () => {
    const w = await montarPagina({ selecao: ["VideoLAN.VLC"], url: "http://localhost/?s=2" });
    const antes = w.history.length;
    w.document.querySelector('#faixaLink [data-escolha="substituir"]').click();
    assert.equal($(w, "scriptPanel").hidden, false);
    assert.equal(w.history.length, antes, "abriu uma entrada a mais");
    assert.equal(w.history.state.painel, true);
    const voltou = popstate(w);
    w.history.back();
    await voltou;
    assert.equal($(w, "scriptPanel").hidden, true, "Voltar não fechou o painel");
});
