/**
 * Opcoes por programa, versao especifica e Importar lista (2027-01-02):
 * - funcoes puras de apps.js: versao, pasta, link ?s=&o=, leitura do winget export;
 * - scripts gerados (.ps1/.bat) com cada opcao e tentativas de injecao;
 * - winget import (so a versao) e aviso do que o formato ignora;
 * - .exe: bloco WGTKOPT1 no fim do arquivo;
 * - link novo e antigo, localStorage, modo Atualizar;
 * - painel (engrenagem) e importador no jsdom.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

let JSDOM;
try {
    ({ JSDOM } = require("jsdom"));
} catch {
    test("opcoes: jsdom nao instalado", { skip: true }, () => {});
}
const SE = { skip: !JSDOM };
const RAIZ = path.join(__dirname, "..");
const ler = (r) => fs.readFileSync(path.join(RAIZ, r), "utf8");
const FONTE = ["src/js/apps.js", "src/js/app.js"].map(ler).join("\n;\n");
const P = new Function(ler("src/js/apps.js") + `
;return { APPS, versaoValida, normalizarLocal, normalizarOpcoes, opcoesVazias, codificarOpcoes, decodificarOpcoes,
          argsDasOpcoes, lerImportacao, textoDeBytes };`)();
const SELECAO = "winget-toolkit-selection";
const EXTRAS = "winget-toolkit-extras";
const OPCOES = "winget-toolkit-opcoes";
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (w, id) => w.document.getElementById(id);

const INDICE = {
    gerado: "x", total: 3,
    pacotes: [["7zip.7zip", "7-Zip", "7zip"], ["Zzteste.Editor", "Zz Editor", "zzeditor", "Zz Corp", 5, 1], ["Zzteste.Outro", "Zz Outro"]],
    versoes: ["26.07", "3.0.0", ""],
};

async function montarPagina({ selecao, extras, opcoes, url = "http://localhost/", indice = INDICE, exe } = {}) {
    const dom = new JSDOM(ler("index.html"), { runScripts: "outside-only", url, pretendToBeVisual: true });
    const { window } = dom;
    window.localStorage.clear();
    if (selecao) window.localStorage.setItem(SELECAO, JSON.stringify(selecao));
    if (extras) window.localStorage.setItem(EXTRAS, JSON.stringify(extras));
    if (opcoes) window.localStorage.setItem(OPCOES, JSON.stringify(opcoes));
    window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    window.scrollTo = () => {};
    window.fetch = async (u) => {
        if (String(u).includes("winget-indice") && indice) return { ok: true, status: 200, json: async () => indice };
        if (String(u).includes("winget-toolkit-stub.exe") && exe) return { ok: true, status: 200, arrayBuffer: async () => exe.buffer.slice(exe.byteOffset, exe.byteOffset + exe.byteLength) };
        return { ok: false, status: 404, json: async () => ({}) };
    };
    window.__blobs = [];
    window.URL.createObjectURL = (b) => { window.__blobs.push(b); return "blob:x"; };
    window.URL.revokeObjectURL = () => {};
    window.HTMLAnchorElement.prototype.click = function () { window.__baixado = this.download; };
    window.eval(FONTE);
    await new Promise((ok) => window.document.addEventListener("DOMContentLoaded", ok, { once: true }));
    return window;
}

async function abrirPainel(selecao, extra = {}) {
    const w = await montarPagina({ selecao, ...extra });
    $(w, "generateBtn").click();
    assert.equal($(w, "scriptPanel").hidden, false);
    return w;
}

function digitar(w, campo, valor) {
    campo.value = valor;
    campo.dispatchEvent(new w.Event("input", { bubbles: true }));
}

function abrirOpcoes(w, idApp) {
    const bloco = w.document.querySelector(`.opc-bloco[data-app-id="${idApp}"]`);
    assert.ok(bloco, "bloco de opcoes de " + idApp);
    const card = bloco.closest(".sel-app");
    card.querySelector("[data-opc-abrir]").click();
    assert.equal(bloco.hidden, false);
    return bloco;
}

const script = (w) => $(w, "scriptOutput").value;
const lerBlob = (w, b) => new Promise((ok) => { const r = new w.FileReader(); r.onload = () => ok(r.result); r.readAsText(b); });
const bytesBlob = (w, b) => new Promise((ok) => { const r = new w.FileReader(); r.onload = () => ok(Buffer.from(r.result)); r.readAsArrayBuffer(b); });

// ===== funcoes puras =========================================================

test("versao: so [0-9A-Za-z._+-], ate 40, comecando por letra ou numero", () => {
    for (const v of ["23.01", "1.2.3-beta+4", "2024_01", "v1", "9"]) assert.equal(P.versaoValida(v), true, v);
    for (const v of ["", " 1", "1 2", "1;2", "--force", "-1", "1\"", "1'", "1$x", "1`x", "1&x", "1|x", "1%", "1^", "1<", "1>", "a".repeat(41), "é", "1\n2", null, undefined, 3])
        assert.equal(P.versaoValida(v), false, JSON.stringify(v));
    assert.equal(P.versaoValida("a".repeat(40)), true);
});

test("pasta: caminho simples de disco; rejeita aspas, %, ^, &, |, <, >, crase e $", () => {
    assert.equal(P.normalizarLocal("C:\\Teste\\App"), "C:\\Teste\\App");
    assert.equal(P.normalizarLocal("  D:\\Meus Programas\\7-Zip (x64)\\ "), "D:\\Meus Programas\\7-Zip (x64)");
    assert.equal(P.normalizarLocal("c:\\Usuário\\Programação"), "c:\\Usuário\\Programação");
    const ruins = ['C:\\A"B', "C:\\A'B", "C:\\%TEMP%\\x", "C:\\a^b", "C:\\a&calc", "C:\\a|b", "C:\\a<b", "C:\\a>b", "C:\\a`b", "C:\\$env",
        "C:\\a;b", "C:\\a,b", "C:\\a!b", "C:\\a*b", "C:\\a?b", "C:\\a:b", "C:\\a\\..\\b", "C:\\..", "a\\b", "\\\\srv\\x", "C:/a", "C:\\", "C:",
        "C:\\nul", "C:\\a.\\b", "C:\\ a", "C:\\a\\\\b", "C:\\a\nb", "C:\\a\tb", "C:\\" + "a".repeat(250), "C:\\\u201cx\u201d", "", null, 5];
    for (const r of ruins) assert.equal(P.normalizarLocal(r), "", JSON.stringify(r));
});

test("opcoes: normalizar descarta o que nao vale e nunca deixa lixo passar", () => {
    assert.deepEqual(P.normalizarOpcoes({ escopo: "root", local: "C:\\a&b", versao: "--x", forcar: "sim", interativo: 1 }),
        { escopo: "", local: "", forcar: false, interativo: false, versao: "" });
    assert.equal(P.opcoesVazias(undefined), true);
    assert.equal(P.opcoesVazias({ escopo: "user" }), false);
    assert.deepEqual(P.argsDasOpcoes({ versao: "23.01", escopo: "user", local: "C:\\T", forcar: true }),
        ["--version", "23.01", "--scope", "user", "--location", "C:\\T", "--force"]);
    assert.deepEqual(P.argsDasOpcoes({ interativo: true }), ["--interactive"]);
});

test("link: opcoes vao em &o= e voltam iguais; entrada ruim e ignorada", () => {
    const pares = [[3, { escopo: "machine", forcar: true, versao: "1.2", local: "C:\\Teste\\App" }], [7, { interativo: true }], [9, {}]];
    const txt = P.codificarOpcoes(pares);
    assert.equal(txt, "3;mf;1.2;C:\\Teste\\App|7;i;;");
    const m = P.decodificarOpcoes(txt);
    assert.deepEqual([...m.keys()], [3, 7]);
    assert.deepEqual(m.get(3), { escopo: "machine", local: "C:\\Teste\\App", forcar: true, interativo: false, versao: "1.2" });
    const hostil = P.decodificarOpcoes("3;u;--force;C:\\a&b|x;u|4;;1 2;|5;u|abc;u|6;f;9;");
    assert.deepEqual([...hostil.keys()].sort(), [3, 5, 6]);
    assert.equal(hostil.get(3).versao, "");
    assert.equal(hostil.get(3).local, "");
    assert.equal(P.decodificarOpcoes("x".repeat(30000)).size, 0);
    assert.equal(P.decodificarOpcoes(undefined).size, 0);
});

test("importar: winget export real, IDs colados, lixo e limites", () => {
    const real = P.lerImportacao(ler("tests/fixtures/winget-export.json"));
    assert.equal(real.erro, "");
    assert.equal(real.itens.length, 6);
    assert.deepEqual(real.itens[0], { id: "7zip.7zip", versao: "23.01" });
    assert.deepEqual(real.itens[2], { id: "Git.Git", versao: "" });
    const colado = P.lerImportacao("7zip.7zip\r\nGit.Git, VideoLAN.VLC;Zz.App   Outro.Id\n\n");
    assert.deepEqual(colado.itens.map((i) => i.id), ["7zip.7zip", "Git.Git", "VideoLAN.VLC", "Zz.App", "Outro.Id"]);
    assert.match(P.lerImportacao("{nao json").erro, /JSON/);
    assert.match(P.lerImportacao('{"a":1}').erro, /Sources/);
    assert.deepEqual(P.lerImportacao("   ").itens, []);
    assert.deepEqual(P.lerImportacao(JSON.stringify({ Sources: [{ Packages: [{ PackageIdentifier: 5 }, null, { Version: "1" }] }, null] })).itens, []);
    assert.match(P.lerImportacao(Array.from({ length: 2001 }, (_, i) => "A.B" + i).join("\n")).erro, /demais/);
    assert.match(P.lerImportacao("x".repeat(3 * 1024 * 1024)).erro, /grande/);
    // BOM e UTF-16 (o que o PowerShell 5 grava)
    assert.equal(P.lerImportacao("\ufeff" + ler("tests/fixtures/winget-export.json")).itens.length, 6);
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(ler("tests/fixtures/winget-export.json"), "utf16le")]);
    assert.equal(P.lerImportacao(P.textoDeBytes(new Uint8Array(utf16))).itens.length, 6);
});

// ===== scripts gerados =======================================================

test("script: sem opcoes a linha do winget e a de sempre (nada de @modo/@extra)", SE, async () => {
    const w = await abrirPainel(["7zip.7zip"]);
    const ps = script(w);
    assert.match(ps, /winget install --id \$\(\$app\.Id\) --source \$\(\$app\.Source\) -e --accept-source-agreements --accept-package-agreements --disable-interactivity --silent @idioma$/m);
    assert.doesNotMatch(ps, /@modo|@extra|@escopo|Versao =/);
});

test("script: cada opcao vira o argumento certo, so no programa que a tem", SE, async () => {
    const w = await abrirPainel(["7zip.7zip", "Git.Git"], { opcoes: {
        "7zip.7zip": { versao: "23.01", escopo: "user", local: "C:\\Teste\\App", forcar: true },
        "Git.Git": { interativo: true } } });
    const ps = script(w);
    assert.match(ps, /Id = '7zip\.7zip'; Source = 'winget'; Versao = '23\.01'; Escopo = 'user'; Local = 'C:\\Teste\\App'; Forcar = \$true \}/);
    assert.match(ps, /Id = 'Git\.Git'; Source = 'winget'; Interativo = \$true \}/);
    assert.match(ps, /-e --accept-source-agreements --accept-package-agreements @modo @idioma @extra @escopo$/m);
    assert.match(ps, /if \(\$app\.Interativo\) \{ \$modo = @\('--interactive'\) \} else \{ \$modo = @\('--disable-interactivity', '--silent'\) \}/);
    assert.match(ps, /\$extra \+= @\('--version', \$app\.Versao\)/);
    assert.match(ps, /\$extra \+= @\('--location', \$app\.Local\)/);
    assert.match(ps, /\$extra \+= '--force'/);
    assert.match(ps, /\$escopo = @\(\); if \(\$app\.Escopo\) \{ \$escopo = @\('--scope', \$app\.Escopo\) \}/);
    // interativo nao leva --silent nem --disable-interactivity (so no @modo dele)
    assert.doesNotMatch(ps.split("\n").filter((l) => l.includes("winget install")).join("\n"), /--silent|--disable-interactivity/);
});

test("script: toggle silencioso desligado tira --silent so do @modo padrao", SE, async () => {
    const w = await abrirPainel(["7zip.7zip"], { opcoes: { "7zip.7zip": { forcar: true } } });
    $(w, "silentToggle").checked = false;
    $(w, "silentToggle").dispatchEvent(new w.Event("change", { bubbles: true }));
    assert.match(script(w), /\$modo = @\('--disable-interactivity'\) \}/);
});

test("script: re-tentativa com --scope machine (PR #23) continua, e respeita o escopo escolhido", SE, async () => {
    let w = await abrirPainel(["7zip.7zip"]);
    assert.match(script(w), /if \(\$rc -eq -1978335107\) \{\n.*\n\s+winget install .* @idioma --scope machine/);
    w = await abrirPainel(["7zip.7zip"], { opcoes: { "7zip.7zip": { versao: "23.01" } } });
    assert.match(script(w), /if \(\$rc -eq -1978335107 -and -not \$app\.Escopo\) \{/);
    assert.match(script(w), /winget install .* @idioma @extra --scope machine/);
    assert.equal((script(w).match(/--scope machine/g) || []).length, 1, "so a re-tentativa usa --scope machine");
});

test("script: escopo 'so este usuario' recusado como Administrador explica o motivo", SE, async () => {
    const w = await abrirPainel(["7zip.7zip"], { opcoes: { "7zip.7zip": { escopo: "user" } } });
    assert.match(script(w), /if \(\$rc -eq -1978335107 -and \$app\.Escopo -eq 'user'\) \{ \$msg = "o winget recusou instalar so para o usuario como Administrador; escolha Padrao ou Todos os usuarios" \}/);
    assert.match(ler("stub/main.go"), /o winget recusou instalar só para o usuário como Administrador/);
});

test("script: opcoes hostis no localStorage e no painel nunca chegam ao script", SE, async () => {
    const hostis = { "7zip.7zip": { versao: "1'; calc; '", escopo: "machine\"", local: "C:\\a&calc|b>c^d%e`f$g\"h'i", forcar: true } };
    const w = await abrirPainel(["7zip.7zip"], { opcoes: hostis });
    const ps = script(w);
    const linhaApp = ps.split("\n").find((l) => l.includes("PSCustomObject]@{ Nome"));
    assert.doesNotMatch(linhaApp, /calc|Versao|Local =|Escopo/);
    assert.match(linhaApp, /Forcar = \$true/);
    // digitado no painel
    const bloco = abrirOpcoes(w, "7zip.7zip");
    digitar(w, bloco.querySelector("[data-opc=local]"), "C:\\x\"; calc; \"");
    digitar(w, bloco.querySelector("[data-opc=versao]"), "1 --force");
    assert.doesNotMatch(script(w).split("\n").find((l) => l.includes("PSCustomObject]@{ Nome")), /Versao =|Local =|calc/);
    assert.equal(bloco.querySelector("[data-opc-erro]").hidden, false);
    assert.equal(bloco.querySelector("[data-opc=local]").getAttribute("aria-invalid"), "true");
    // pasta valida com espaco: literal de aspas simples
    digitar(w, bloco.querySelector("[data-opc=local]"), "D:\\Meus Programas\\7-Zip");
    assert.match(script(w), /Local = 'D:\\Meus Programas\\7-Zip'/);
    assert.equal(bloco.querySelector("[data-opc=local]").getAttribute("aria-invalid"), "false");
});

test("script: modo Atualizar ignora as opcoes e avisa", SE, async () => {
    const w = await abrirPainel(["7zip.7zip"], { opcoes: { "7zip.7zip": { versao: "23.01", forcar: true, escopo: "user" } } });
    assert.match(script(w), /Versao = '23\.01'/);
    w.document.querySelector('[data-modo="atualizar"]').click();
    const ps = script(w);
    assert.doesNotMatch(ps, /Versao|@extra|@modo|Escopo|Forcar/);
    assert.match(ps, /winget upgrade --id/);
    assert.match($(w, "exeAvisoExtras").textContent, /No modo Atualizar as opções dos programas .* não se aplicam/);
    const bloco = w.document.querySelector(".opc-bloco");
    assert.match(bloco.querySelector(".opc-aviso").textContent, /não se aplicam/);
    assert.ok([...bloco.querySelectorAll("input")].every((i) => i.disabled));
    // volta para Instalar: as opcoes continuam guardadas
    w.document.querySelector('[data-modo="instalar"]').click();
    assert.match(script(w), /Versao = '23\.01'/);
});

test(".bat leva o mesmo script com as opcoes", SE, async () => {
    const w = await abrirPainel(["7zip.7zip"], { opcoes: { "7zip.7zip": { versao: "23.01", forcar: true } } });
    $(w, "downloadBtn").click();
    const bat = await lerBlob(w, w.__blobs.pop());
    assert.match(bat, /<#WGTK#>/);
    assert.match(bat, /Versao = '23\.01'; Forcar = \$true/);
    assert.equal(w.__baixado, "win-auto.bat");
});

// ===== winget import =========================================================

test("winget import: so a versao, e aviso do que o formato ignora", SE, async () => {
    const w = await abrirPainel(["7zip.7zip", "Git.Git"], { opcoes: {
        "7zip.7zip": { versao: "23.01", escopo: "user", forcar: true }, "Git.Git": { versao: "2.40.0" } } });
    const json = JSON.parse($(w, "jsonOutput").value);
    const pacotes = json.Sources.flatMap((s) => s.Packages);
    assert.deepEqual(pacotes.find((p) => p.PackageIdentifier === "7zip.7zip"), { PackageIdentifier: "7zip.7zip", Version: "23.01" });
    assert.deepEqual(pacotes.find((p) => p.PackageIdentifier === "Git.Git"), { PackageIdentifier: "Git.Git", Version: "2.40.0" });
    assert.doesNotMatch($(w, "jsonOutput").value, /scope|force|location/i);
    w.document.querySelector('.fmt-tab[data-fmt="json"]').click();
    assert.equal($(w, "exeAvisoExtras").hidden, false);
    assert.match($(w, "exeAvisoExtras").textContent, /1 programa tem opções que o winget import não aceita.*só vai a versão/);
    // so versao: sem aviso
    const w2 = await abrirPainel(["7zip.7zip"], { opcoes: { "7zip.7zip": { versao: "23.01" } } });
    w2.document.querySelector('.fmt-tab[data-fmt="json"]').click();
    assert.equal($(w2, "exeAvisoExtras").hidden, true);
    // sem opcoes: o JSON nao ganha Version
    const w3 = await abrirPainel(["7zip.7zip"]);
    assert.doesNotMatch($(w3, "jsonOutput").value, /"Version"/);
});

// ===== .exe ==========================================================================

// Mesmas linhas que stub/opcoes_test.go confere do lado do Go (TestFormatoDoSiteBateComOGo).
const BLOCO_ESPERADO = "7zip.7zip\tuser\tf\t23.01\tC:\\Teste\\App\nGit.Git\t\ti\t\t";

test(".exe: bloco WGTKOPT1 vai no fim, depois do resto; sem opcoes o arquivo e o de sempre", SE, async () => {
    const exe = new Uint8Array([0x4d, 0x5a, 1, 2, 3, 4]);
    let w = await abrirPainel(["7zip.7zip", "Git.Git"], { exe, opcoes: {
        "7zip.7zip": { versao: "23.01", escopo: "user", local: "C:\\Teste\\App", forcar: true }, "Git.Git": { interativo: true } } });
    $(w, "downloadExeBtn").click();
    await esperar(50);
    const bytes = await bytesBlob(w, w.__blobs.pop());
    const corpo = Buffer.from(BLOCO_ESPERADO);
    const fim = Buffer.alloc(4); fim.writeUInt32LE(corpo.length);
    assert.deepEqual(bytes.subarray(0, 6), Buffer.from(exe));
    assert.deepEqual(bytes.subarray(6), Buffer.concat([corpo, fim, Buffer.from("WGTKOPT1")]));
    assert.match(w.__baixado, /^win-auto_1s.*\.exe$/);
    // sem opcoes: identico ao stub
    w = await abrirPainel(["7zip.7zip"], { exe });
    $(w, "downloadExeBtn").click();
    await esperar(50);
    assert.deepEqual(await bytesBlob(w, w.__blobs.pop()), Buffer.from(exe));
});

test(".exe: opcoes e lista longa de extras (WGTKEXT1) convivem, com o bloco de opcoes por ultimo", SE, async () => {
    const exe = new Uint8Array([0x4d, 0x5a]);
    const extras = Array.from({ length: 40 }, (_, i) => [`Zzteste.Pacote${i}Comnomebemlongoparaestourar`, `Pacote ${i}`, "", "Zz", 0, 0]);
    const indice = { pacotes: extras.map((e) => [e[0], e[1]]), versoes: extras.map(() => "1.0") };
    const w = await abrirPainel(["7zip.7zip", ...extras.map((e) => e[0])], { exe, extras, indice,
        opcoes: { "7zip.7zip": { forcar: true } } });
    $(w, "downloadExeBtn").click();
    await esperar(50);
    const bytes = await bytesBlob(w, w.__blobs.pop());
    assert.equal(bytes.subarray(bytes.length - 8).toString(), "WGTKOPT1");
    const n = bytes.readUInt32LE(bytes.length - 12);
    assert.equal(bytes.subarray(bytes.length - 12 - n, bytes.length - 12).toString(), "7zip.7zip\t\tf\t\t");
    const antes = bytes.subarray(0, bytes.length - 12 - n);
    assert.equal(antes.subarray(antes.length - 8).toString(), "WGTKEXT1");
});

// ===== selecao, armazenamento e link ======================================================

test("armazenamento: opcoes ficam em winget-toolkit-opcoes e somem com o programa", SE, async () => {
    const w = await abrirPainel(["7zip.7zip", "Git.Git"]);
    const bloco = abrirOpcoes(w, "7zip.7zip");
    digitar(w, bloco.querySelector("[data-opc=versao]"), "23.01");
    bloco.querySelector("[data-opc=forcar]").checked = true;
    bloco.querySelector("[data-opc=forcar]").dispatchEvent(new w.Event("change", { bubbles: true }));
    const radio = bloco.querySelector('[data-opc=escopo][value="machine"]');
    radio.checked = true;
    radio.dispatchEvent(new w.Event("change", { bubbles: true }));
    assert.deepEqual(JSON.parse(w.localStorage.getItem(OPCOES)), {
        "7zip.7zip": { escopo: "machine", local: "", forcar: true, interativo: false, versao: "23.01" } });
    assert.match(script(w), /Versao = '23\.01'; Escopo = 'machine'; Forcar = \$true/);
    // botao da engrenagem mostra que ha opcoes em uso
    const btn = w.document.querySelector('.opc-bloco[data-app-id="7zip.7zip"]').closest(".sel-app").querySelector("[data-opc-abrir]");
    assert.match(btn.getAttribute("aria-label"), /em uso/);
    assert.equal(btn.getAttribute("aria-expanded"), "true");
    // remover o programa tira as opcoes
    w.document.querySelector(".sel-app .sel-tray-x").click();
    assert.equal(w.localStorage.getItem(OPCOES), "{}");
    // "Voltar ao padrao"
    const w2 = await abrirPainel(["7zip.7zip"], { opcoes: { "7zip.7zip": { versao: "1.0", forcar: true } } });
    abrirOpcoes(w2, "7zip.7zip").querySelector("[data-opc-limpar]").click();
    assert.equal(w2.localStorage.getItem(OPCOES), "{}");
    assert.doesNotMatch(script(w2), /Versao/);
});

test("limpar selecao e desfazer devolvem tambem as opcoes", SE, async () => {
    const w = await abrirPainel(["7zip.7zip"], { opcoes: { "7zip.7zip": { versao: "23.01" } } });
    $(w, "clearBtn").click();
    assert.equal(w.localStorage.getItem(OPCOES), "{}");
    w.document.querySelector("#avisoDesfazer button").click();
    assert.match(w.localStorage.getItem(OPCOES), /23\.01/);
});

test("link novo: &o= leva as opcoes dos programas da lista testada", SE, async () => {
    const w = await abrirPainel(["7zip.7zip", "Git.Git"], { opcoes: { "7zip.7zip": { versao: "23.01", local: "C:\\Teste\\App", escopo: "user" } } });
    let copiado = "";
    Object.defineProperty(w.navigator, "clipboard", { value: { writeText: async (t) => { copiado = t; } }, configurable: true });
    $(w, "shareBtn").click();
    await esperar(20);
    const url = new URL(copiado);
    const n7 = P.APPS.find((a) => a.id === "7zip.7zip").n;
    assert.equal(url.searchParams.get("o"), `${n7};u;23.01;C:\\Teste\\App`);
    assert.ok(url.searchParams.get("s"));
    // sem opcoes: o link e o de sempre
    const w2 = await abrirPainel(["7zip.7zip"]);
    Object.defineProperty(w2.navigator, "clipboard", { value: { writeText: async (t) => { copiado = t; } }, configurable: true });
    $(w2, "shareBtn").click();
    await esperar(20);
    assert.doesNotMatch(copiado, /[?&]o=/);
});

test("link novo aberto: aplica as opcoes; link antigo (so ?s= ou ?apps=) segue igual", SE, async () => {
    const n7 = P.APPS.find((a) => a.id === "7zip.7zip").n;
    const nGit = P.APPS.find((a) => a.id === "Git.Git").n;
    const bits = []; bits[n7] = 1; bits[nGit] = 1;
    let cod = "";
    for (let i = 0; i * 5 < bits.length; i++) { let v = 0; for (let b = 0; b < 5; b++) if (bits[i * 5 + b]) v |= 1 << b; cod += "0123456789abcdefghijklmnopqrstuv"[v]; }
    const o = encodeURIComponent(`${n7};mf;23.01;C:\\Teste\\App|${nGit};;1 --force;C:\\a&b`);
    const novo = await montarPagina({ url: `http://localhost/?s=${cod}&o=${o}` });
    assert.equal($(novo, "scriptPanel").hidden, false);
    assert.match(script(novo), /Id = '7zip\.7zip'; Source = 'winget'; Versao = '23\.01'; Escopo = 'machine'; Local = 'C:\\Teste\\App'; Forcar = \$true/);
    assert.doesNotMatch(script(novo), /calc|1 --force|C:\\a&b/);
    assert.deepEqual(Object.keys(JSON.parse(novo.localStorage.getItem(OPCOES))), ["7zip.7zip"]);
    for (const param of ["s", "apps"]) {
        const velho = await montarPagina({ url: `http://localhost/?${param}=${cod}` });
        assert.equal($(velho, "scriptPanel").hidden, false);
        assert.match(script(velho), /Id = '7zip\.7zip'; Source = 'winget' \}/);
        assert.doesNotMatch(script(velho), /@extra|Versao/);
    }
    // com selecao diferente ja feita: a faixa pergunta e "Juntar" aplica as opcoes
    const w = await montarPagina({ selecao: ["VideoLAN.VLC"], url: `http://localhost/?s=${cod}&o=${o}` });
    assert.ok($(w, "faixaLink"));
    $(w, "faixaLink").querySelector('[data-escolha="juntar"]').click();
    assert.match(script(w), /Versao = '23\.01'/);
});

// ===== painel =========================================================================

test("painel: engrenagem discreta, campos rotulados, sugestao da versao mais nova do indice", SE, async () => {
    const w = await abrirPainel(["7zip.7zip"]);
    const card = w.document.querySelector(".sel-app");
    const gear = card.querySelector("[data-opc-abrir]");
    assert.equal(gear.getAttribute("aria-expanded"), "false");
    assert.match(gear.getAttribute("aria-label"), /^Opções de /);
    assert.equal(card.querySelector(".opc-bloco").hidden, true);
    gear.click();
    await esperar(60);
    const bloco = card.querySelector(".opc-bloco");
    assert.equal(bloco.hidden, false);
    assert.equal(gear.getAttribute("aria-controls"), bloco.id);
    const versao = bloco.querySelector("[data-opc=versao]");
    assert.equal(versao.placeholder, "Mais nova: 26.07");
    assert.match(bloco.querySelector("[data-versao-dica]").textContent, /hoje 26\.07/);
    assert.equal(versao.maxLength, 40);
    // todo campo tem rotulo
    for (const campo of bloco.querySelectorAll("input[type=text]")) assert.ok(bloco.querySelector(`label[for="${campo.id}"]`), campo.id);
    assert.deepEqual([...bloco.querySelectorAll("legend")].map((l) => l.textContent), ["Instalar para"]);
    assert.deepEqual([...bloco.querySelectorAll("[data-opc=escopo]")].map((r) => r.value), ["", "user", "machine"]);
    // o teclado: digitar nao refaz a lista (o campo segue no documento)
    digitar(w, versao, "23.01");
    assert.ok(versao.isConnected);
});

// ===== importar ======================================================================

async function importar(w, { texto, arquivo, manterVersoes = false, nome = "winget-export.json", soCarregar = false, espera = 60 }) {
    $(w, "importarBtn").click();
    assert.equal($(w, "importarDialog").hasAttribute("open"), true);
    if (texto) $(w, "importarTexto").value = texto;
    if (arquivo) {
        const input = $(w, "importarArquivo");
        const file = new w.File([arquivo], nome, { type: "application/json" });
        Object.defineProperty(input, "files", { value: [file], configurable: true });
        input.dispatchEvent(new w.Event("change", { bubbles: true }));
        await esperar(60);
    }
    $(w, "importarVersoes").checked = manterVersoes;
    if (soCarregar) return $(w, "importarResumo").textContent;
    $(w, "importarIr").click();
    await esperar(espera);
    return $(w, "importarResumo").textContent;
}

test("importar: IDs colados casam com o curado e com o indice; invalidos e desconhecidos sao listados", SE, async () => {
    const w = await montarPagina({});
    const resumo = await importar(w, { texto: "7zip.7zip\nzzteste.editor, Nao.Existe\nx;y $(calc)\n\"quebra\nVideoLAN.VLC" });
    assert.match(resumo, /3 adicionados, 5 não encontrados: /);
    assert.match(resumo, /Nao\.Existe \(não existe no catálogo do winget\)/);
    assert.match(resumo, /\(calc\) \(ID inválido\)/);
    assert.doesNotMatch(resumo, /\$\(calc\)/, "o texto de fora e mostrado sem os simbolos perigosos");
    assert.match(resumo, /y \(não existe/);
    const sel = JSON.parse(w.localStorage.getItem(SELECAO));
    assert.deepEqual(sel.sort(), ["7zip.7zip", "VideoLAN.VLC", "Zzteste.Editor"].sort());
    assert.equal(JSON.parse(w.localStorage.getItem(EXTRAS)).length, 1);
    assert.equal(w.document.querySelector("#importarResumo button").textContent, "Ver o instalador");
    // de novo: ja estavam
    const de_novo = await importar(w, { texto: "7zip.7zip" });
    assert.match(de_novo, /0 adicionados, 1 já estava na seleção, 0 não encontrados/);
});

test("importar: arquivo do winget export, com e sem 'manter as versoes'", SE, async () => {
    assert.equal(ler("index.html").match(/id="importarVersoes"[^>]*>/)[0].includes("checked"), false, "desmarcada por padrao");
    let w = await montarPagina({});
    let resumo = await importar(w, { arquivo: ler("tests/fixtures/winget-export.json") });
    assert.match(resumo, /3 adicionados, 3 não encontrados: Nao\.Existe\.Mesmo \(não existe/);
    assert.equal(w.localStorage.getItem(OPCOES) || "{}", "{}");
    w = await montarPagina({});
    resumo = await importar(w, { arquivo: ler("tests/fixtures/winget-export.json"), manterVersoes: true });
    assert.match(resumo, /3 adicionados, 3 não encontrados/);
    assert.match(resumo, /Versões do arquivo mantidas em 2 programas/);
    assert.deepEqual(Object.fromEntries(Object.entries(JSON.parse(w.localStorage.getItem(OPCOES))).map(([k, v]) => [k, v.versao])),
        { "7zip.7zip": "23.01", "Zzteste.Editor": "2.5.1" });
    // o ID com versao hostil nao entrou nem levou a versao
    assert.doesNotMatch(w.localStorage.getItem(SELECAO), /Hostil/);
    $(w, "importarResumo").querySelector("button").click();
    assert.equal($(w, "scriptPanel").hidden, false);
    assert.match(script(w), /Id = '7zip\.7zip'; Source = 'winget'; Versao = '23\.01' \}/);
    assert.match(script(w), /Id = 'Zzteste\.Editor'; Source = 'winget'; Versao = '2\.5\.1' \}/);
});

test("importar: arquivo que nao e do winget, vazio, e catalogo completo indisponivel", SE, async () => {
    const w = await montarPagina({ indice: null });
    let resumo = await importar(w, { arquivo: "{isto nao e json", soCarregar: true });
    assert.match(resumo, /JSON válido/);
    assert.equal($(w, "importarResumo").classList.contains("importar-erro"), true);
    $(w, "importarIr").click();
    await esperar(30);
    assert.match($(w, "importarResumo").textContent, /Escolha um arquivo/);
    // sem o indice: so a lista testada e conferida, e o resumo diz o motivo
    resumo = await importar(w, { texto: "7zip.7zip Zzteste.Editor", espera: 2600 });
    assert.match(resumo, /1 adicionado, 1 não encontrado: Zzteste\.Editor \(não está na lista testada e o catálogo completo não carregou\)/);
});

test("importar: dialogo acessivel (titulo, foco, fechar devolve o foco) e nada vai para a rede", SE, async () => {
    const w = await montarPagina({});
    const chamadas = [];
    const f = w.fetch;
    w.fetch = async (u, o) => { chamadas.push([String(u), o]); return f(u, o); };
    const abrir = $(w, "importarBtn");
    abrir.focus();
    abrir.click();
    const dlg = $(w, "importarDialog");
    assert.equal(dlg.getAttribute("aria-labelledby"), "importarTitulo");
    assert.equal(w.document.activeElement, $(w, "importarEscolher"));
    assert.ok(w.document.querySelector('label[for="importarTexto"]'));
    await importar(w, { texto: "7zip.7zip" });
    $(w, "importarCancelar").click();
    assert.equal(dlg.hasAttribute("open"), false);
    assert.equal(w.document.activeElement, abrir);
    assert.ok(chamadas.every(([u, o]) => !o || !o.method || o.method === "GET"), JSON.stringify(chamadas));
    assert.ok(chamadas.every(([u]) => u.startsWith("/src/") || u.includes("localhost")), JSON.stringify(chamadas));
});

test("importar: CSS e HTML — sem estouro, botao do painel tambem abre", SE, async () => {
    const w = await abrirPainel(["7zip.7zip"]);
    $(w, "importarPainelBtn").click();
    assert.equal($(w, "importarDialog").hasAttribute("open"), true);
    assert.match(ler("src/css/style.css"), /\.dialogo-importar \{[^}]*width: min\(560px, calc\(100vw - 24px\)\)/);
});

test("importar: winget export de verdade (gerado na VM com winget 1.30), sem e com --include-versions", SE, async () => {
    const real = P.lerImportacao(ler("tests/fixtures/winget-export-vm.json"));
    assert.equal(real.erro, "");
    assert.equal(real.itens.length, 22);
    assert.ok(real.itens.every((i) => i.versao === ""), "sem --include-versions o export nao traz Version");
    const comV = P.lerImportacao(ler("tests/fixtures/winget-export-vm-versoes.json"));
    assert.equal(comV.itens.length, 22);
    assert.deepEqual(comV.itens[0], { id: "7zip.7zip", versao: "23.01.00.0" });
    assert.equal(comV.itens.find((i) => i.id === "Prog.ProgMediaServer.Large").versao, "Unknown");
    // no site: "Unknown" nao vira --version; as outras viram (winget trata 23.01.00.0 como 23.01)
    const indice = { pacotes: comV.itens.map((i) => [i.id, i.id]), versoes: comV.itens.map(() => "1.0") };
    const w = await montarPagina({ indice });
    const resumo = await importar(w, { arquivo: ler("tests/fixtures/winget-export-vm-versoes.json"), manterVersoes: true });
    assert.match(resumo, /^22 adicionados, 0 não encontrados\./);
    assert.match(resumo, /Versões do arquivo mantidas em 21 programas/);
    const ops = JSON.parse(w.localStorage.getItem(OPCOES));
    assert.equal(ops["7zip.7zip"].versao, "23.01.00.0");
    assert.equal(ops["Prog.ProgMediaServer.Large"], undefined);
});
