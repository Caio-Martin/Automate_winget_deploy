/**
 * Busca e selecao (noite de melhorias 26/12):
 * - busca sem acento e sem caixa, nos curados e no catalogo completo;
 * - busca por fabricante, categoria e apelido, com relevancia
 *   (igual > comeca com > contem);
 * - selecao sem ids que nao existem (contador e botao Gerar contam so os validos);
 * - selecao igual entre abas (evento storage) e ao voltar do cache (pageshow);
 * - aviso de que o link da selecao nao leva o catalogo completo;
 * - nome do card do catalogo completo leva para /winget/<id>/ quando ha pagina;
 * - a busca no catalogo completo espera a pessoa parar de digitar.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

let JSDOM;
try {
    ({ JSDOM } = require("jsdom"));
} catch {
    test("busca e selecao: jsdom nao instalado — rode `npm install`", { skip: true }, () => {});
}
const SE_TEM_JSDOM = { skip: !JSDOM };
const RAIZ = path.join(__dirname, "..");
const SELECAO = "winget-toolkit-selection";
const EXTRAS = "winget-toolkit-extras";

// [id, nome, apelido, fabricante, posicao, icone]
const INDICE = {
    gerado: "2026-12-26",
    total: 5,
    pacotes: [
        ["Zzteste.CafePlayer", "Café Player", "cafe"],
        ["Zzteste.Famoso", "Zz Famoso", "", "Zz Corp", 3, 1],
        ["Zzteste.SemIcone", "Zz Sem Icone", "", "Zz Corp", 7, 0],
        ["Microsoft.VisualStudioCode.Insiders", "Microsoft Visual Studio Code Insiders", "code-insiders"],
        ["Zzteste.Acentuação", "Escrituração Zz", ""],
    ],
};

function montarPagina({ selecao, extras } = {}) {
    const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
    const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/", pretendToBeVisual: true });
    const { window } = dom;
    window.localStorage.clear();
    if (selecao) window.localStorage.setItem(SELECAO, JSON.stringify(selecao));
    if (extras) window.localStorage.setItem(EXTRAS, JSON.stringify(extras));
    window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {},
                                 addListener() {}, removeListener() {} });
    window.scrollTo = () => {};
    window.pedidos = [];
    window.fetch = async (url) => {
        window.pedidos.push(String(url));
        return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(INDICE)) };
    };
    const fonte = ["src/js/apps.js", "src/js/app.js"]
        .map((rel) => fs.readFileSync(path.join(RAIZ, rel), "utf8")).join("\n;\n");
    window.eval(fonte);
    window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
    return window;
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function digitar(w, termo) {
    const campo = w.document.getElementById("searchInput");
    campo.value = termo;
    campo.dispatchEvent(new w.Event("input", { bubbles: true }));
}

const curados = (w) => [...w.document.querySelectorAll("#appGrid .card")].map((c) => c.dataset.appId);
const extrasNaTela = (w) => [...w.document.querySelectorAll("#wingetGrid .card")].map((c) => c.dataset.appId);
const contador = (w) => w.document.getElementById("selectedCount").textContent;

// ===== B1: acentos =========================================================

test("busca: ignora acento e caixa nos curados", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    digitar(w, "contabil");
    assert.ok(curados(w).includes("ReceitaFederaldoBrasil.SpedContábil"), "contabil nao achou o Sped Contábil");
    digitar(w, "código");
    assert.ok(curados(w).includes("Microsoft.VisualStudioCode"), "código nao achou o VS Code (Editor de código)");
    digitar(w, "codigo");
    assert.ok(curados(w).includes("Microsoft.VisualStudioCode"), "codigo sem acento nao achou o VS Code");
    digitar(w, "ESCRITURACAO");
    const r = curados(w);
    for (const id of ["ReceitaFederaldoBrasil.SpedContábil", "ReceitaFederaldoBrasil.EscrituraçãoDigitalECF"]) {
        assert.ok(r.includes(id), `ESCRITURACAO nao achou ${id}`);
    }
});

test("busca: ignora acento no catalogo completo", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    digitar(w, "cafe");
    await esperar(250);
    assert.ok(extrasNaTela(w).includes("Zzteste.CafePlayer"), "cafe nao achou Café Player");
    digitar(w, "café");
    await esperar(250);
    assert.ok(extrasNaTela(w).includes("Zzteste.CafePlayer"), "café nao achou Café Player");
    digitar(w, "escrituracao zz");
    await esperar(250);
    assert.deepEqual(extrasNaTela(w), ["Zzteste.Acentuação"]);
});

// ===== B2/U06: fabricante, categoria, apelido e relevancia ==================

test("busca: acha por fabricante e por categoria", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    digitar(w, "Igor Pavlov");
    assert.deepEqual(curados(w), ["7zip.7zip"]);
    digitar(w, "Receita Federal");
    assert.equal(curados(w).filter((id) => id.startsWith("ReceitaFederaldoBrasil.")).length, 5);
    digitar(w, "navegadores");
    const nav = curados(w);
    for (const id of ["Google.Chrome", "Mozilla.Firefox.pt-BR", "Brave.Brave"]) assert.ok(nav.includes(id), id);
    digitar(w, "utilitarios");
    assert.ok(curados(w).includes("7zip.7zip"), "utilitarios (sem acento) nao achou a categoria");
    assert.ok(curados(w).length > 10, "Utilitários deveria trazer a categoria inteira, nao so o PowerToys");
});

test("busca: apelidos e relevancia (igual > comeca com > contem)", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    for (const termo of ["vscode", "vs code", "VS Code", "Visual Studio Code"]) {
        digitar(w, termo);
        assert.equal(curados(w)[0], "Microsoft.VisualStudioCode", `${termo}: VS Code deveria vir primeiro`);
    }
    digitar(w, "obs");
    const obs = curados(w);
    assert.equal(obs[0], "OBSProject.OBSStudio", "obs: OBS Studio primeiro");
    assert.ok(obs.indexOf("Obsidian.Obsidian") > 0, "obs: Obsidian depois do OBS Studio");
    digitar(w, "7zip");
    assert.equal(curados(w)[0], "7zip.7zip");
    // nome que comeca com o termo vem antes de quem so tem o termo na descricao
    digitar(w, "java");
    const java = curados(w);
    assert.ok(java.slice(0, 2).every((id) => /Java|Temurin/.test(id)), java.join(","));
});

test("busca: o card curado vem acima do pacote parecido do catalogo completo", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    digitar(w, "vscode");
    await esperar(250);
    assert.equal(curados(w)[0], "Microsoft.VisualStudioCode");
    // o Insiders aparece so na secao do catalogo completo, nunca na grade curada
    assert.ok(!curados(w).includes("Microsoft.VisualStudioCode.Insiders"));
});

// ===== B4: selecao fantasma ================================================

test("selecao: ids inexistentes saem ao carregar e nao contam", SE_TEM_JSDOM, () => {
    const w = montarPagina({ selecao: ["Google.Chrome", "SumatraPDF.SumatraPDF", "Foo.Bar"] });
    assert.equal(contador(w), "1");
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["Google.Chrome"]);
    w.document.getElementById("generateBtn").click();
    assert.match(w.document.getElementById("selAppsTitle").textContent, /\(1\)/);
});

test("selecao: so ids inexistentes deixa o Gerar desativado", SE_TEM_JSDOM, () => {
    const w = montarPagina({ selecao: ["Foo.Bar"] });
    assert.equal(contador(w), "0");
    assert.equal(w.document.getElementById("generateBtn").disabled, true);
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), []);
});

test("selecao: extra com dados gravados continua valido", SE_TEM_JSDOM, () => {
    const w = montarPagina({
        selecao: ["Zzteste.Famoso", "Zzteste.SemDados"],
        extras: [["Zzteste.Famoso", "Zz Famoso", "", "Zz Corp", 3, 1]],
    });
    assert.equal(contador(w), "1");
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["Zzteste.Famoso"]);
    assert.equal(w.document.getElementById("generateBtn").disabled, false);
});

// ===== B3: outra aba e volta do cache ======================================

test("selecao: mudanca feita em outra aba aparece aqui e nao e apagada", SE_TEM_JSDOM, () => {
    const w = montarPagina({ selecao: ["Google.Chrome"] });
    const d = w.document;
    // outra aba (ou a pagina do VLC) grava Chrome + VLC
    w.localStorage.setItem(SELECAO, JSON.stringify(["Google.Chrome", "VideoLAN.VLC"]));
    w.dispatchEvent(new w.StorageEvent("storage", { key: SELECAO }));
    assert.equal(contador(w), "2");
    assert.ok(d.querySelector('#destaqueGrid [data-app-id="VideoLAN.VLC"]').classList.contains("selected"));
    // marcar o 7-Zip aqui nao pode apagar o VLC
    d.querySelector('#destaqueGrid [data-app-id="7zip.7zip"]').click();
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)).sort(),
        ["7zip.7zip", "Google.Chrome", "VideoLAN.VLC"]);
});

test("selecao: extra marcado em outra aba chega com os dados", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    // a lista chega antes dos extras: nao pode podar e gravar por cima
    w.localStorage.setItem(SELECAO, JSON.stringify(["Zzteste.Famoso"]));
    w.dispatchEvent(new w.StorageEvent("storage", { key: SELECAO }));
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["Zzteste.Famoso"], "gravou a poda antes dos extras");
    w.localStorage.setItem(EXTRAS, JSON.stringify([["Zzteste.Famoso", "Zz Famoso", "", "Zz Corp", 3, 1]]));
    w.dispatchEvent(new w.StorageEvent("storage", { key: EXTRAS }));
    assert.equal(contador(w), "1");
});

test("selecao: voltar do cache do navegador (pageshow persisted) relê a selecao", SE_TEM_JSDOM, () => {
    const w = montarPagina({ selecao: ["Google.Chrome"] });
    w.localStorage.setItem(SELECAO, JSON.stringify(["Google.Chrome", "VideoLAN.VLC", "Foo.Bar"]));
    const ev = new w.Event("pageshow");
    Object.defineProperty(ev, "persisted", { value: true });
    w.dispatchEvent(ev);
    assert.equal(contador(w), "2");
    assert.deepEqual(JSON.parse(w.localStorage.getItem(SELECAO)), ["Google.Chrome", "VideoLAN.VLC"]);
    // pageshow normal (primeira carga) nao mexe em nada
    w.localStorage.setItem(SELECAO, JSON.stringify([]));
    w.dispatchEvent(new w.Event("pageshow"));
    assert.equal(contador(w), "2");
});

// ===== B5: link da selecao =================================================

const EXTRA_FAMOSO = [["Zzteste.Famoso", "Zz Famoso", "", "Zz Corp", 3, 1]];

// x5: um aviso so no painel (#exeAvisoExtras) diz tambem o que fica fora do link.
test("link da selecao: avisa quantos do catalogo completo ficam de fora", SE_TEM_JSDOM, () => {
    const w = montarPagina({ selecao: ["Google.Chrome", "Zzteste.Famoso"], extras: EXTRA_FAMOSO });
    const d = w.document;
    d.getElementById("generateBtn").click();
    assert.equal(d.getElementById("shareAviso"), null, "segundo aviso no painel");
    const aviso = d.getElementById("exeAvisoExtras");
    assert.equal(aviso.hidden, false);
    assert.match(aviso.textContent, /1 programa do catálogo completo não vai no link da lista/);
    assert.equal(d.getElementById("shareBtn").disabled, false);
    assert.equal(d.getElementById("compartilharBtn").disabled, false);
});

test("link da selecao: so com extras o botao fica desativado", SE_TEM_JSDOM, () => {
    const w = montarPagina({ selecao: ["Zzteste.Famoso"], extras: EXTRA_FAMOSO });
    const d = w.document;
    d.getElementById("generateBtn").click();
    for (const id of ["shareBtn", "compartilharBtn"]) {
        assert.equal(d.getElementById(id).disabled, true, id);
        assert.ok(d.getElementById(id).title.length > 0, `${id} desativado sem explicar o motivo`);
    }
    assert.equal(d.getElementById("exeAvisoExtras").hidden, false);
    assert.match(d.getElementById("exeAvisoExtras").textContent, /não vão no link da lista/);
});

test("link da selecao: sem extras, sem aviso", SE_TEM_JSDOM, () => {
    const w = montarPagina({ selecao: ["Google.Chrome"] });
    const d = w.document;
    d.getElementById("generateBtn").click();
    assert.equal(d.getElementById("exeAvisoExtras").hidden, true);
    assert.equal(d.getElementById("shareBtn").disabled, false);
});

// ===== S02: nome do card extra vira link da pagina ==========================

test("catalogo completo: nome com pagina /winget/ e link; o resto do card seleciona", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    digitar(w, "zz");
    await esperar(250);
    const famoso = d.querySelector('#wingetGrid [data-app-id="Zzteste.Famoso"]');
    const link = famoso.querySelector("a.card-name");
    assert.ok(link, "pacote com icone deveria ter link no nome");
    assert.equal(link.getAttribute("href"), "/winget/zzteste.famoso/");
    const sem = d.querySelector('#wingetGrid [data-app-id="Zzteste.SemIcone"]');
    assert.equal(sem.querySelector("a.card-name"), null, "sem icone nao tem pagina: sem link");
    assert.ok(sem.querySelector("span.card-name"));
    // clicar no link nao marca o programa (jsdom nao navega)
    link.click();
    assert.equal(famoso.classList.contains("selected"), false);
    famoso.querySelector(".card-desc").click();
    assert.equal(famoso.classList.contains("selected"), true);
});

// ===== U14: espera ao digitar ==============================================

test("busca: catalogo completo so roda quando a pessoa para de digitar", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    digitar(w, "z");
    const abaAntes = d.querySelector("#categoryTabs .tab");
    digitar(w, "zz");
    digitar(w, "zz f");
    // os curados aparecem na hora; as abas nao sao refeitas a cada tecla
    assert.equal(d.querySelector("#categoryTabs .tab"), abaAntes, "abas recriadas a cada tecla");
    assert.deepEqual(extrasNaTela(w), [], "catalogo completo rodou antes da espera");
    await esperar(60);
    assert.deepEqual(extrasNaTela(w), [], "catalogo completo rodou antes da espera");
    await esperar(200);
    assert.deepEqual(extrasNaTela(w), ["Zzteste.Famoso"], "so o ultimo termo conta");
    // sair da busca refaz as abas
    digitar(w, "");
    assert.notEqual(d.querySelector("#categoryTabs .tab"), abaAntes);
});

test("busca: mesma lista da tecla anterior nao refaz os cards", SE_TEM_JSDOM, () => {
    const w = montarPagina();
    const d = w.document;
    digitar(w, "visual studio");
    const card = d.querySelector('#appGrid [data-app-id="Microsoft.VisualStudioCode"]');
    digitar(w, "Visual Studio");
    assert.equal(d.querySelector('#appGrid [data-app-id="Microsoft.VisualStudioCode"]'), card);
    // marcar continua refletindo no card que ficou
    card.click();
    assert.ok(card.classList.contains("selected"));
    digitar(w, "visual studio code");
    assert.deepEqual(curados(w), ["Microsoft.VisualStudioCode"]);
    assert.ok(d.querySelector('#appGrid [data-app-id="Microsoft.VisualStudioCode"]').classList.contains("selected"));
});
