/**
 * Interacao e acessibilidade (noite 26/12, x1):
 * - U02 foco ao abrir/fechar a tela de instalacao, abrir pacote, Esc e ao
 *   remover o ultimo item;
 * - U03 regiao #anuncio (contador, copiar, falha do .exe, busca, paginas);
 * - U04 "Selecao limpa · Desfazer" por 8 s;
 * - B6 link ?s= com selecao ja montada pergunta (Substituir/Juntar/Manter);
 * - B7 remover um pacote nao tira o que esta em outro pacote marcado ou foi
 *   marcado um a um;
 * - B8 Voltar do navegador fecha a tela de instalacao;
 * - U08 aviso dos nao testados em todo formato; aba ativa != botao principal;
 * - U09 setas nas abas de formato e no Instalar/Atualizar (roving tabindex);
 * - U13 scrollTo respeita prefers-reduced-motion;
 * - M01 bloco do SmartScreen depois de baixar; M02 "Gerar instalador (N)";
 * - B4 pagina.js conta so ids validos.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

let JSDOM;
try {
    ({ JSDOM } = require("jsdom"));
} catch {
    test("interacao: jsdom nao instalado — rode `npm install`", { skip: true }, () => {});
}
const SE = { skip: !JSDOM };
const RAIZ = path.join(__dirname, "..");
const SELECAO = "winget-toolkit-selection";
const EXTRAS = "winget-toolkit-extras";
const CSS = fs.readFileSync(path.join(RAIZ, "src/css/style.css"), "utf8");
const FONTE = ["src/js/apps.js", "src/js/app.js"].map((r) => fs.readFileSync(path.join(RAIZ, r), "utf8")).join("\n;\n");

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function montarPagina({ selecao, url = "http://localhost/", reduzir = false, clip } = {}) {
    const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
    const dom = new JSDOM(html, { runScripts: "outside-only", url, pretendToBeVisual: true });
    const { window } = dom;
    window.localStorage.clear();
    if (selecao) window.localStorage.setItem(SELECAO, JSON.stringify(selecao));
    window.matchMedia = (q) => ({ matches: reduzir && /reduced-motion/.test(q), media: q,
        addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    window.rolagens = [];
    window.scrollTo = (o) => window.rolagens.push(o);
    window.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
    window.URL.createObjectURL = () => "blob:x";
    window.URL.revokeObjectURL = () => {};
    window.HTMLAnchorElement.prototype.click = function () {};
    if (clip) Object.defineProperty(window.navigator, "clipboard", { value: clip, configurable: true });
    window.eval(FONTE);
    window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
    return window;
}

const $ = (w, id) => w.document.getElementById(id);
const anuncio = (w) => $(w, "anuncio").textContent.trim();
const tecla = (w, alvo, key) => alvo.dispatchEvent(new w.KeyboardEvent("keydown", { key, bubbles: true }));
const popstate = (w) => new Promise((ok) => w.addEventListener("popstate", ok, { once: true }));

// ===== U03 =================================================================

test("U03: #anuncio existe no HTML, polite e atomico, invisivel (sr-only)", SE, () => {
    const w = montarPagina();
    const r = $(w, "anuncio");
    assert.equal(r.getAttribute("aria-live"), "polite");
    assert.equal(r.getAttribute("aria-atomic"), "true");
    assert.ok(r.classList.contains("sr-only"));
    assert.match(CSS, /\.sr-only \{[^}]*clip: rect\(0 0 0 0\)/);
});

test("U03: marcar um programa anuncia nome e total", SE, () => {
    const w = montarPagina();
    w.document.querySelector("#featuredGrid .card-mini, #appGrid .card")?.click();
    const cartao = w.document.querySelector("[data-app-id]");
    assert.ok(anuncio(w).length || cartao, "nada para clicar");
    if (!anuncio(w)) cartao.click();
    assert.match(anuncio(w), /adicionado\. 1 selecionado\./);
});

test("U03: copiar o script anuncia; falha do .exe anuncia o .bat", SE, async () => {
    const w = montarPagina({ selecao: ["Google.Chrome"], url: "http://localhost/?instalar=1",
        clip: { writeText: async () => {} } });
    assert.equal($(w, "scriptPanel").hidden, false);
    $(w, "copyBtn").click();
    await esperar(10);
    assert.match(anuncio(w), /Copiado/);
    w.fetch = async () => { throw new Error("sem rede"); };
    $(w, "downloadExeBtn").click();
    await esperar(50);
    assert.match(anuncio(w), /Não deu para baixar o \.exe\. Use o \.bat/);
});

test("U03: busca anuncia quantos programas achou", SE, async () => {
    const w = montarPagina();
    w.fetch = async () => ({ ok: true, status: 200,
        json: async () => ({ gerado: "2026-12-26", total: 1, pacotes: [["Zzteste.Chrome", "Zz Chrome Extra", ""]] }) });
    const campo = $(w, "searchInput");
    campo.value = "chrome";
    campo.dispatchEvent(new w.Event("input", { bubbles: true }));
    await esperar(1200);
    const n = w.document.querySelectorAll("#appGrid .card").length + w.document.querySelectorAll("#wingetGrid .card").length;
    assert.ok(n > 1);
    assert.equal(anuncio(w), `${n} programas encontrados.`);
    campo.value = "xyzqwe123";
    campo.dispatchEvent(new w.Event("input", { bubbles: true }));
    await esperar(1200);
    assert.equal(anuncio(w), "Nada encontrado para xyzqwe123.");
});

// ===== U02 / B8 ============================================================

test("U02/B8: abrir a tela foca o titulo; Esc fecha e devolve o foco ao Gerar", SE, async () => {
    const w = montarPagina({ selecao: ["Google.Chrome", "VideoLAN.VLC"] });
    const gerar = $(w, "generateBtn");
    gerar.focus();
    gerar.click();
    assert.equal($(w, "scriptPanel").hidden, false);
    assert.equal(w.document.activeElement, $(w, "panelTitle"));
    assert.equal($(w, "panelTitle").getAttribute("tabindex"), "-1");
    assert.equal(w.history.state.painel, true, "abrir a tela nao criou entrada no historico");
    tecla(w, w.document.body, "Escape");
    assert.equal($(w, "scriptPanel").hidden, true);
    assert.equal(w.document.activeElement, gerar);
    await esperar(300);
    assert.ok(!(w.history.state && w.history.state.painel), "a entrada do painel ficou no historico");
});

test("B8: Voltar do navegador com a tela aberta so fecha a tela", SE, async () => {
    const w = montarPagina({ selecao: ["Google.Chrome"] });
    $(w, "generateBtn").click();
    assert.equal($(w, "scriptPanel").hidden, false);
    const antes = w.location.pathname;
    const veio = popstate(w);
    w.history.back();
    await veio;
    assert.equal($(w, "scriptPanel").hidden, true);
    assert.equal(w.location.pathname, antes);
    assert.equal($(w, "homeView").hidden, false);
});

test("U02: abrir um pacote foca o h1; remover o ultimo item foca o titulo da tela", SE, async () => {
    const w = montarPagina({ selecao: ["Google.Chrome", "VideoLAN.VLC"] });
    w.document.querySelector("#packGrid .pack-card h3").click();
    assert.equal(w.document.activeElement, $(w, "packDetailTitle"));
    $(w, "generateBtn").click();
    // remove um: o foco fica num X da lista
    w.document.querySelector("#selApps .sel-tray-x").click();
    assert.ok(w.document.activeElement.classList.contains("sel-tray-x"), "foco se perdeu ao remover");
    w.document.querySelector("#selApps .sel-tray-x").click();
    assert.equal($(w, "scriptPanel").hidden, true);
    assert.equal(w.document.activeElement, $(w, "packDetailTitle"));
});

// ===== U04 =================================================================

test("U04: Limpar mostra 'Seleção limpa · Desfazer' e Desfazer devolve tudo", SE, () => {
    const w = montarPagina({ selecao: ["Google.Chrome", "VideoLAN.VLC", "RARLab.WinRAR"] });
    $(w, "clearSelBtn").click();
    assert.equal($(w, "selectedCount").textContent, "0");
    assert.equal($(w, "avisoDesfazer").hidden, false);
    assert.match($(w, "avisoDesfazer").textContent, /Seleção limpa · Desfazer/);
    assert.equal(w.document.activeElement, $(w, "desfazerBtn"));
    assert.match(anuncio(w), /3 programas saíram/);
    $(w, "desfazerBtn").click();
    assert.equal($(w, "selectedCount").textContent, "3");
    assert.equal($(w, "avisoDesfazer").hidden, true);
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)).sort(), ["Google.Chrome", "RARLab.WinRAR", "VideoLAN.VLC"]);
});

test("U04: o Desfazer some em 8 s e some ao mudar a seleção", SE, () => {
    const w = montarPagina({ selecao: ["Google.Chrome"] });
    $(w, "clearSelBtn").click();
    assert.equal($(w, "avisoDesfazer").hidden, false);
    w.document.querySelector("[data-app-id]").click();
    assert.equal($(w, "avisoDesfazer").hidden, true, "desfazer velho continuou depois de outra mudança");
    assert.match(fs.readFileSync(path.join(RAIZ, "src/js/app.js"), "utf8"), /const DESFAZER_MS = 8000;/);
});

// ===== B6 ==================================================================

async function linkDe(ids) {
    let copiado = "";
    const w = montarPagina({ selecao: ids, url: "http://localhost/?instalar=1",
        clip: { writeText: async (t) => { copiado = t; } } });
    $(w, "shareBtn").click();
    await esperar(10);
    assert.match(copiado, /\?s=/);
    return copiado;
}

test("B6: ?s= com seleção diferente pergunta, sem confirm(); Manter não mexe", SE, async () => {
    const link = await linkDe(["Google.Chrome"]);
    const w = montarPagina({ selecao: ["VideoLAN.VLC"], url: link });
    let perguntou = false;
    w.confirm = () => { perguntou = true; return true; };
    const faixa = $(w, "faixaLink");
    assert.ok(faixa, "sem faixa de escolha");
    assert.equal(perguntou, false);
    assert.equal($(w, "scriptPanel").hidden, true);
    assert.match(faixa.textContent, /1 programa/);
    assert.deepEqual([...faixa.querySelectorAll("button")].map((b) => b.textContent), ["Substituir", "Juntar", "Manter a minha"]);
    faixa.querySelector('[data-escolha="manter"]').click();
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["VideoLAN.VLC"]);
    assert.equal($(w, "faixaLink"), null);
});

test("B6: Juntar soma; Substituir troca; link igual/sem seleção nao pergunta", SE, async () => {
    const link = await linkDe(["Google.Chrome"]);
    let w = montarPagina({ selecao: ["VideoLAN.VLC"], url: link });
    $(w, "faixaLink").querySelector('[data-escolha="juntar"]').click();
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)).sort(), ["Google.Chrome", "VideoLAN.VLC"]);
    assert.equal($(w, "scriptPanel").hidden, false);
    w = montarPagina({ selecao: ["VideoLAN.VLC"], url: link });
    $(w, "faixaLink").querySelector('[data-escolha="substituir"]').click();
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["Google.Chrome"]);
    w = montarPagina({ url: link });
    assert.equal($(w, "faixaLink"), null);
    assert.equal($(w, "scriptPanel").hidden, false);
});

// ===== B7 ==================================================================

function abrirPacote(w, chave) {
    w.document.querySelector(`#packGrid .pack-card[data-pack="${chave}"] h3`).click();
}

test("B7: remover um pacote mantém o que está em outro pacote todo marcado", SE, () => {
    const w = montarPagina();
    abrirPacote(w, "windows-essentials");
    $(w, "packAdicionarBtn").click();
    $(w, "packVoltar").click();
    abrirPacote(w, "work");
    $(w, "packAdicionarBtn").click();
    $(w, "packAdicionarBtn").click(); // remover "work"
    const sel = JSON.parse(w.localStorage.getItem(SELECAO));
    for (const fica of ["Microsoft.Office", "Adobe.Acrobat.Reader.64-bit", "AnyDesk.AnyDesk"]) assert.ok(sel.includes(fica), `${fica} saiu`);
    for (const sai of ["Microsoft.Teams", "Zoom.Zoom", "Bitwarden.Bitwarden"]) assert.ok(!sel.includes(sai), `${sai} ficou`);
    assert.match(anuncio(w), /ficaram porque também estão em outro pacote/);
});

test("B7: remover um pacote mantém o que foi marcado um a um", SE, () => {
    const w = montarPagina();
    abrirPacote(w, "work");
    w.document.querySelector('#packDetailGrid [data-app-id="Zoom.Zoom"] .sel-check').click();
    $(w, "packAdicionarBtn").click(); // marca o resto
    $(w, "packAdicionarBtn").click(); // remove o pacote
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["Zoom.Zoom"]);
    // Pedido de novo: o que restou (todo protegido) sai, senao o botao nao faria nada.
    $(w, "packAdicionarBtn").click(); // agora "Adicionar" (marca tudo de novo)
    $(w, "packAdicionarBtn").click();
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["Zoom.Zoom"]);
});

// ===== U08 / U09 ===========================================================

test("U08: aba ativa e modo ativo sem o azul cheio do botão principal", () => {
    const x1 = CSS.slice(CSS.indexOf("/* x1: aba de formato"));
    assert.match(x1, /\.fmt-tab\.active,\s*\.modo-toggle button\[aria-checked="true"\] \{[^}]*color-mix\(in srgb, var\(--accent\) 12%/);
});

test("U08: aviso dos nao testados aparece em todos os formatos", SE, () => {
    const extra = ["Zzteste.Extra", "Zz Extra", ""];
    const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
    assert.ok(html.indexOf('id="exeAvisoExtras"') < html.indexOf('id="fmtTabs"'), "aviso ainda dentro da aba .exe");
    const w = montarPagina({ selecao: ["Google.Chrome"], url: "http://localhost/" });
    w.localStorage.setItem(SELECAO, JSON.stringify(["Google.Chrome", "Zzteste.Extra"]));
    w.localStorage.setItem(EXTRAS, JSON.stringify([extra]));
    w.dispatchEvent(new w.StorageEvent("storage", { key: SELECAO }));
    $(w, "generateBtn").click();
    for (const fmt of ["exe", "bat", "ps1", "json"]) {
        w.document.querySelector(`.fmt-tab[data-fmt="${fmt}"]`).click();
        assert.equal($(w, "exeAvisoExtras").hidden, false, `aviso escondido no ${fmt}`);
        assert.match($(w, "exeAvisoExtras").textContent, /não passou pelos nossos testes/ /* F1: 1 extra, singular */);
    }
});

test("U09: setas, Home e End nas abas de formato (roving tabindex)", SE, () => {
    const w = montarPagina({ selecao: ["Google.Chrome"] });
    $(w, "generateBtn").click();
    const abas = () => [...w.document.querySelectorAll("#fmtTabs .fmt-tab")].filter((t) => !t.hidden);
    assert.deepEqual(abas().map((t) => t.tabIndex), abas().map((t, i) => (i === 0 ? 0 : -1)));
    abas()[0].focus();
    tecla(w, abas()[0], "ArrowRight");
    assert.equal(w.document.activeElement, abas()[1]);
    assert.equal(abas()[1].getAttribute("aria-selected"), "true");
    assert.equal(abas()[1].tabIndex, 0);
    assert.equal(abas()[0].tabIndex, -1);
    tecla(w, abas()[1], "End");
    assert.equal(w.document.activeElement, abas()[abas().length - 1]);
    tecla(w, w.document.activeElement, "ArrowRight");
    assert.equal(w.document.activeElement, abas()[0], "seta nao deu a volta");
    tecla(w, abas()[0], "ArrowLeft");
    assert.equal(w.document.activeElement, abas()[abas().length - 1]);
});

test("U09: setas no Instalar/Atualizar", SE, () => {
    const w = montarPagina({ selecao: ["Google.Chrome"] });
    $(w, "generateBtn").click();
    const [inst, atu] = w.document.querySelectorAll("#modoToggle [data-modo]");
    assert.equal(inst.tabIndex, 0);
    assert.equal(atu.tabIndex, -1);
    inst.focus();
    tecla(w, inst, "ArrowRight");
    assert.equal(w.document.activeElement, atu);
    assert.equal(atu.getAttribute("aria-checked"), "true");
    assert.equal(atu.tabIndex, 0);
    assert.equal(inst.tabIndex, -1);
});

// ===== U13 =================================================================

test("U13: rolagem suave so sem prefers-reduced-motion", SE, () => {
    let w = montarPagina({ selecao: ["Google.Chrome"] });
    $(w, "generateBtn").click();
    assert.equal(w.rolagens.at(-1).behavior, "smooth");
    w = montarPagina({ selecao: ["Google.Chrome"], reduzir: true });
    $(w, "generateBtn").click();
    assert.equal(w.rolagens.at(-1).behavior, "auto");
    assert.doesNotMatch(fs.readFileSync(path.join(RAIZ, "src/js/app.js"), "utf8"), /behavior: "smooth"/);
});

// ===== M01 / M02 ===========================================================

test("M02: Gerar mostra a contagem; vazio, dica de Clique/Toque", SE, () => {
    const w = montarPagina({ selecao: ["Google.Chrome", "VideoLAN.VLC"] });
    assert.equal($(w, "generateBtn").textContent, "Gerar instalador (2)");
    $(w, "clearSelBtn").click();
    assert.equal($(w, "generateBtn").textContent, "Gerar instalador");
    assert.equal($(w, "generateBtn").disabled, true);
    assert.match($(w, "actionDica").textContent, /^(Clique|Toque) nos programas que você quer\. Depois, gere o instalador\.$/);
});

test("M01: baixar o .bat mostra o que fazer no aviso do Windows e a origem", SE, () => {
    const w = montarPagina({ selecao: ["Google.Chrome"], url: "http://localhost/?instalar=1" });
    w.document.querySelector('.fmt-tab[data-fmt="bat"]').click();
    $(w, "downloadBtn").click();
    const caixa = $(w, "posDownload-bat");
    assert.ok(caixa && !caixa.hidden, "sem bloco depois do download");
    assert.match(caixa.textContent, /winget\.caiomartin\.dev/);
    assert.match(caixa.textContent, /Executar/);
    assert.match(anuncio(w), /Download iniciado/);
    // some ao mudar a selecao (o arquivo baixado ficou velho)
    $(w, "addMoreBtn").click();
    w.document.querySelector("[data-app-id]:not(.selected)")?.click();
    assert.equal(caixa.hidden, true);
});

test("M01: texto do .exe fala de Mais informações → Executar assim mesmo", () => {
    const app = fs.readFileSync(path.join(RAIZ, "src/js/app.js"), "utf8");
    assert.match(app, /"Mais informações"\], \["", " e depois em "\], \["strong", "Executar assim mesmo"\]/);
    assert.match(app, /Só abra se ele veio de winget\.caiomartin\.dev/);
});

// ===== B4 (pagina.js) ======================================================

function montarPaginaDoPrograma(selecao) {
    const html = `<!doctype html><html><body>
        <button id="appSelBtn" data-app-id="Google.Chrome">Adicionar à seleção</button>
        <a id="appGerarLink" href="/?instalar=1">Gerar instalador</a></body></html>`;
    const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/google-chrome/" });
    const w = dom.window;
    w.matchMedia = () => ({ matches: false });
    w.localStorage.setItem(SELECAO, JSON.stringify(selecao));
    // Num eval so: const do apps.js fica visivel como entre <script> do navegador.
    w.eval(["src/js/apps.js", "src/js/pagina.js"].map((r) => fs.readFileSync(path.join(RAIZ, r), "utf8")).join("\n;\n"));
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    return w;
}

test("B4: pagina do programa conta so ids validos e anuncia ao adicionar", SE, () => {
    const w = montarPaginaDoPrograma(["VideoLAN.VLC", "Nao.Existe", "Outro.Sumiu"]);
    assert.equal($(w, "appGerarLink").textContent, "Gerar instalador (1)");
    $(w, "appSelBtn").click();
    assert.equal($(w, "appGerarLink").textContent, "Gerar instalador (2)");
    assert.match(anuncio(w), /Adicionado à seleção\. 2 selecionados\./);
    assert.deepEqual(JSON.parse(w.localStorage.getItem("winget-toolkit-avulsos")), ["Google.Chrome"]);
});

test("B4: sem o apps.js (sem rede) vale a contagem gravada", SE, () => {
    const html = `<!doctype html><html><body>
        <button id="appSelBtn" data-app-id="Google.Chrome">Adicionar à seleção</button>
        <a id="appGerarLink" href="/?instalar=1">Gerar instalador</a></body></html>`;
    const w = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/google-chrome/" }).window;
    w.localStorage.setItem(SELECAO, JSON.stringify(["Nao.Existe"]));
    w.eval(fs.readFileSync(path.join(RAIZ, "src/js/pagina.js"), "utf8"));
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    assert.equal($(w, "appGerarLink").textContent, "Gerar instalador (1)");
    const pedido = [...w.document.querySelectorAll("script[src]")].map((s) => s.getAttribute("src"));
    assert.deepEqual(pedido, ["/src/js/apps.js"], "nao pediu o apps.js para validar");
});

test("B4: so ids invalidos = vazio; Gerar leva este programa", SE, () => {
    const w = montarPaginaDoPrograma(["Nao.Existe"]);
    assert.equal($(w, "appGerarLink").textContent, "Gerar instalador");
    $(w, "appGerarLink").dispatchEvent(new w.Event("click"));
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["Google.Chrome"]);
});
