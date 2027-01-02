/**
 * Bateria de testes do WinGet Toolkit.
 *
 * Roda sem dependencia nenhuma: `node --test tests/`
 * O site e estatico e sem build, entao os testes carregam os fontes como
 * modulo de dados (apps.js) ou analisam o texto (app.js, index.html, style.css).
 *
 * Cobre 6 baterias:
 *   1. Catalogo      - integridade e seguranca dos dados (mesmas regras do CI)
 *   2. Packs/Destaques - referencias validas, sem duplicata, sem pack vazio
 *   3. Script PowerShell - geracao, flags, escaping contra injecao
 *   4. winget import  - JSON valido e aderente ao schema 2.0
 *   5. .bat           - round-trip do base64 UTF-16LE
 *   6. HTML/CSS/CSP   - ids referenciados existem, CSP intacta, sem inline
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const RAIZ = path.join(__dirname, "..");
const lerTexto = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");

// --- carga dos fontes ------------------------------------------------------

// apps.js e um script classico (sem export) carregado por <script>.
// Avaliamos com `new Function` -- e NAO com vm.createContext -- de proposito:
// objetos criados dentro de um contexto vm pertencem a outro realm, e
// assert/strict compara prototipos, entao `deepEqual([], [])` falharia porque
// os dois arrays vazios teriam Array.prototype diferentes. `new Function`
// avalia no realm do teste e devolve objetos comparaveis.
function carregarCatalogo() {
    const src = lerTexto("src/js/apps.js");
    return new Function(src + "\n;return { APPS, CATEGORIES, PACKS, DESTAQUES, PS_ATALHO_PORTATIL, PS_GARANTIR_WINGET, PS_PASTA_PROTEGIDA, OPCOES: { normalizarOpcoes, opcoesVazias, normalizarLocal, versaoValida, codificarOpcoes, decodificarOpcoes, argsDasOpcoes, lerImportacao, textoDeBytes } };")();
}

const { APPS, CATEGORIES, PACKS, DESTAQUES, PS_ATALHO_PORTATIL, PS_GARANTIR_WINGET, PS_PASTA_PROTEGIDA, OPCOES } = carregarCatalogo();
const APP_JS = lerTexto("src/js/app.js");
const HTML = lerTexto("index.html");
const CSS = lerTexto("src/css/style.css");

const idParaArquivo = (id) => id.replace(/[^a-zA-Z0-9]/g, "-");

// app.js e um IIFE que mexe no DOM; para testar as funcoes puras de geracao,
// extraimos o corpo das funcoes que nao tocam o DOM e reavaliamos isoladas.
// Mais honesto que reimplementar a logica no teste (que testaria o teste).
function extrairFuncao(nome) {
    const inicio = APP_JS.indexOf(`function ${nome}(`);
    assert.ok(inicio !== -1, `funcao ${nome} nao encontrada em app.js`);
    let i = APP_JS.indexOf("{", inicio);
    let nivel = 0;
    for (let j = i; j < APP_JS.length; j++) {
        if (APP_JS[j] === "{") nivel++;
        else if (APP_JS[j] === "}") {
            nivel--;
            if (nivel === 0) return APP_JS.slice(inicio, j + 1);
        }
    }
    throw new Error(`nao consegui delimitar ${nome}`);
}

// Ambiente minimo para rodar buildScript/buildWingetImport fora do navegador.
function montarAmbiente(idsSelecionados, { silent = true, modo = "instalar", agendar = false, extras = [], opcoes = {} } = {}) {
    const ctx = {
        ...OPCOES,
        APPS,
        PS_ATALHO_PORTATIL,
        PS_GARANTIR_WINGET,
        PS_PASTA_PROTEGIDA,
        // extras: apps do catalogo completo do winget (fora da lista testada)
        state: { selected: new Set([...idsSelecionados, ...extras.map((a) => a.id)]), modo,
                 extras: new Map(extras.map((a) => [a.id, { extra: true, desc: "", ...a }])),
                 opcoes: new Map(Object.entries(opcoes)) },
        el: { silentToggle: { checked: silent }, agendarToggle: { checked: agendar } },
        console,
        Date,
        JSON,
        Map,
        Set,
        String,
        btoa: (s) => Buffer.from(s, "binary").toString("base64"),
        Uint8Array,
    };
    vm.createContext(ctx);
    vm.runInContext(
        ["psLiteral", "idGeravel", "appsGeraveis", "buildScript", "buildWingetImport", "toBase64Utf16LE", "flagsWinget", "batDoScript",
         "atualizando", "appsSelecionados", "appsTestados", "codificarApps", "decodificarApps", "nomeExe",
         "agendar", "rotinaAgendada", "idParaBase32", "opcoesAtivas", "algumaOpcaoAtiva", "linhasDeOpcoes", "montarOpcoes"]
            .map(extrairFuncao).join("\n") + '\nconst ALFABETO_32 = "0123456789abcdefghijklmnopqrstuv";' +
            '\nconst ALFABETO_B32 = "abcdefghijklmnopqrstuvwxyz234567";' +
            '\nconst TAREFA_AGENDADA = "WinGetToolkit-Atualizar";const MAGICO_OPCOES = "WGTKOPT1";',
        ctx);
    return ctx;
}

// ===== BATERIA 1 — catalogo ===============================================

test("catalogo: todo app tem icone no disco", () => {
    const faltando = APPS.filter(
        (a) => !fs.existsSync(path.join(RAIZ, "src/assets/apps", idParaArquivo(a.id) + ".png")));
    assert.deepEqual(faltando.map((a) => a.id), [], "apps sem .png correspondente");
});

// Largura e altura de um WebP (VP8, VP8L ou VP8X) lidas do cabecalho.
function dimensoesWebp(buf) {
    assert.equal(buf.toString("ascii", 0, 4), "RIFF");
    assert.equal(buf.toString("ascii", 8, 12), "WEBP");
    const tipo = buf.toString("ascii", 12, 16);
    if (tipo === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (tipo === "VP8L") {
        const b = buf.readUInt32LE(21);
        return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 };
    }
    return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
}

test("icones: todo app tem WebP de 96 px e leve (o site so carrega estes)", () => {
    const problemas = [];
    for (const a of APPS) {
        const p = path.join(RAIZ, "src/assets/icones", idParaArquivo(a.id) + ".webp");
        if (!fs.existsSync(p)) { problemas.push(`${a.id}: sem WebP (rode scripts/icones.py)`); continue; }
        const buf = fs.readFileSync(p);
        const { w, h } = dimensoesWebp(buf);
        if (w !== 96 || h !== 96) problemas.push(`${a.id}: ${w}x${h}`);
        if (buf.length > 12 * 1024) problemas.push(`${a.id}: ${Math.round(buf.length / 1024)} KB`);
    }
    assert.deepEqual(problemas, []);
});

test("icones: o site usa os WebP locais, nunca CDN externo", () => {
    assert.match(APP_JS, /const ICON_BASE = "\/src\/assets\/icones\/";/);
    assert.doesNotMatch(APP_JS, /jsdelivr|\.png"/i);
    const csp = HTML.match(/Content-Security-Policy" content="([^"]+)"/)[1];
    assert.equal((csp.match(/img-src ([^;]+)/) || [, ""])[1].trim(), "'self' data:");
});

test("catalogo: ids unicos", () => {
    const ids = APPS.map((a) => a.id);
    const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
    assert.deepEqual([...new Set(dup)], []);
});

test("catalogo: ids no formato de Package Identifier do winget", () => {
    // Letras acentuadas valem: os IDs da Receita Federal no winget tem acento.
    const VALIDO = /^[\p{L}\p{N}][\p{L}\p{N}.+_-]*$/u;
    const ruins = APPS.filter((a) => !VALIDO.test(a.id)).map((a) => a.id);
    assert.deepEqual(ruins, []);
});

test("catalogo: nome e descricao livres de caractere que escapa string/HTML", () => {
    // Estes caracteres sao a porta de entrada tanto para injecao no HTML dos
    // cards quanto para quebrar a string do PowerShell gerado (que roda elevado).
    const PERIGOSO = /[<>"'`$\\\r\n]/;
    const ruins = APPS.filter((a) => PERIGOSO.test(a.name) || PERIGOSO.test(a.desc))
        .map((a) => a.id);
    assert.deepEqual(ruins, []);
});

test("catalogo: categoria existe e nao e pseudo-categoria ('all' ou a vitrine 'essential')", () => {
    const chaves = new Set(CATEGORIES.map((c) => c.key));
    const ruins = APPS.filter((a) => !chaves.has(a.category) || a.category === "all" || a.category === "essential")
        .map((a) => `${a.id}:${a.category}`);
    assert.deepEqual(ruins, []);
});

test("catalogo: source, quando presente, e winget ou msstore", () => {
    const ruins = APPS.filter((a) => a.source && !/^(winget|msstore)$/.test(a.source))
        .map((a) => `${a.id}:${a.source}`);
    assert.deepEqual(ruins, []);
});

test("catalogo: toda categoria declarada tem ao menos um app", () => {
    const vazias = CATEGORIES.filter((c) => c.key !== "all" && c.key !== "essential")
        .filter((c) => !APPS.some((a) => a.category === c.key))
        .map((c) => c.key);
    assert.deepEqual(vazias, []);
});

// ===== BATERIA 2 — packs e destaques ======================================

test("packs: todo id referenciado existe no catalogo", () => {
    const existentes = new Set(APPS.map((a) => a.id));
    const quebrados = [];
    PACKS.forEach((p) => p.apps.forEach((id) => {
        if (!existentes.has(id)) quebrados.push(`${p.key} -> ${id}`);
    }));
    assert.deepEqual(quebrados, [], "pack aponta para app inexistente");
});

test("packs: nenhum pack vazio e nenhum id repetido dentro do mesmo pack", () => {
    PACKS.forEach((p) => {
        assert.ok(p.apps.length > 0, `pack ${p.key} esta vazio`);
        assert.equal(new Set(p.apps).size, p.apps.length, `pack ${p.key} tem id repetido`);
    });
});

test("packs: chaves unicas e metadados preenchidos", () => {
    const chaves = PACKS.map((p) => p.key);
    assert.equal(new Set(chaves).size, chaves.length, "chave de pack duplicada");
    PACKS.forEach((p) => {
        assert.ok(p.label && p.desc, `pack ${p.key} sem label/desc`);
        assert.ok(p.icon, `pack ${p.key} sem icone`);
    });
});

test("packs: icone usado existe no mapa TAB_ICONS de app.js", () => {
    const disponiveis = new Set(
        [...APP_JS.matchAll(/^\s{8}(\w+):\s*'/gm)].map((m) => m[1]));
    const ruins = PACKS.filter((p) => !disponiveis.has(p.icon)).map((p) => `${p.key}:${p.icon}`);
    assert.deepEqual(ruins, [], "pack referencia icone que nao existe (cairia no fallback 'grid')");
});

test("destaques: ids existem, sem duplicata", () => {
    const existentes = new Set(APPS.map((a) => a.id));
    assert.deepEqual(DESTAQUES.filter((id) => !existentes.has(id)), []);
    assert.equal(new Set(DESTAQUES).size, DESTAQUES.length, "destaque duplicado");
});

// ===== BATERIA 3 — script PowerShell ======================================

test("script: inclui exatamente os apps selecionados", () => {
    const ctx = montarAmbiente(["Google.Chrome", "7zip.7zip"]);
    const s = ctx.buildScript();
    assert.match(s, /Id = 'Google\.Chrome'/);
    assert.match(s, /Id = '7zip\.7zip'/);
    assert.match(s, /Instalacao de 2 programa\(s\)/);
    assert.doesNotMatch(s, /Mozilla\.Firefox/);
});

test("script: --silent entra e sai conforme o toggle", () => {
    assert.match(montarAmbiente(["Google.Chrome"], { silent: true }).buildScript(), /--silent/);
    assert.doesNotMatch(montarAmbiente(["Google.Chrome"], { silent: false }).buildScript(), /--silent/);
});

test("script: app de msstore carrega o source correto", () => {
    const s = montarAmbiente(["9NKSQGP7F2NH"]).buildScript();
    assert.match(s, /Source = 'msstore'/);
});

test("script: pede elevacao e usa EncodedCommand (nao quebra em espaco)", () => {
    const s = montarAmbiente(["Google.Chrome"]).buildScript();
    assert.match(s, /IsInRole/);
    assert.match(s, /-EncodedCommand/);
    assert.match(s, /ToBase64String/);
});

// ----- C01/C12: nome e ID hostis nao viram codigo nos scripts ---------------
// O PowerShell trata “ ” „ ‟ (U+201C-U+201F) como aspa dupla e ‘ ’ ‚ ‛
// (U+2018-U+201B) como aspa simples. Os literais saem em aspas simples, com
// toda aspa simples dobrada; controle e quebras de linha saem.
const ASPAS_SIMPLES = "'\u2018\u2019\u201a\u201b";
const CONTROLE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
const NOMES_HOSTIS = [
    "Zz\u201c + (New-Item -ItemType File -Force PWN_dq) + \u201d",
    "Zz\u201e + (New-Item -ItemType File -Force PWN_dq2) + \u201c",
    "Zz\u201f + (New-Item -ItemType File -Force PWN_201f) + \u201f",
    "Zz' + (New-Item -ItemType File -Force PWN_asq) + '",
    "Zz\u2018 + (New-Item -ItemType File -Force PWN_sq) + \u2019",
    "Zz\u201a + (New-Item -ItemType File -Force PWN_sq2) + \u201b",
    "Zz\u2019\u2019 + (New-Item -ItemType File -Force PWN_sq3) + '",
    "Zz $(New-Item -ItemType File -Force PWN_sub) `whoami` ${env:PATH} $env:TEMP",
    "Zz & | ^ % ; ! %PATH% ( ) # <# #> @' '@ \" \"\" ``",
    "Zz\r\n'@\r\nNew-Item -ItemType File -Force PWN_nl\r\n@'",
    "Zz\u2028New-Item -ItemType File -Force PWN_ls\u0085x\u2029y",
    "Zz\u0000\u0001\u0007\t\u001b[31m\u007f\u009bfim",
    "Cap\u2019n Proto",
];

// Le um literal do PowerShell em aspas simples no inicio de `s` (ou null se
// nao for um literal fechado): devolve { valor, resto }.
function lerLiteralPs(s) {
    if (!ASPAS_SIMPLES.includes(s[0])) return null;
    let valor = "";
    for (let i = 1; i < s.length; i++) {
        if (ASPAS_SIMPLES.includes(s[i])) {
            if (ASPAS_SIMPLES.includes(s[i + 1])) { valor += s[i]; i++; continue; }
            return { valor, resto: s.slice(i + 1) };
        }
        valor += s[i];
    }
    return null;
}

test("script: psLiteral gera literal em aspas simples que nada interpreta", () => {
    const { psLiteral } = montarAmbiente([]);
    assert.equal(psLiteral("7-Zip"), "'7-Zip'");
    assert.equal(psLiteral("$(whoami) `x ${y}"), "'$(whoami) `x ${y}'");
    assert.equal(psLiteral("a'b"), "'a''b'");
    assert.equal(psLiteral("Cap\u2019n"), "'Cap\u2019\u2019n'");
    assert.equal(psLiteral("\u2018\u201a\u201b"), "'\u2018\u2018\u201a\u201a\u201b\u201b'");
    // aspas duplas (ASCII ou tipograficas) sao texto comum dentro de aspas simples
    assert.equal(psLiteral('a"b\u201cc\u201dd\u201ee'), "'a\"b\u201cc\u201dd\u201ee'");
    assert.equal(psLiteral("a\r\nb\u2028c\u0085d\u0000e\u007ff"), "'abcdef'");
    for (const nome of NOMES_HOSTIS) {
        const lit = lerLiteralPs(psLiteral(nome));
        assert.ok(lit && lit.resto === "", `literal nao fecha no fim: ${JSON.stringify(nome)}`);
        assert.equal(lit.valor, nome.replace(CONTROLE, ""));
    }
});

test("script: nome hostil (aspas tipograficas, $(), crase, quebra de linha) nao sai do literal", () => {
    for (const modo of ["instalar", "atualizar"]) {
        const ids = NOMES_HOSTIS.map((_, i) => `Zz.Hostil${i}`);
        const ctx = montarAmbiente([], { modo, agendar: modo === "atualizar",
            extras: NOMES_HOSTIS.map((name, i) => ({ id: ids[i], name })) });
        const s = ctx.buildScript();
        const linhas = s.split("\n");
        NOMES_HOSTIS.forEach((nome, i) => {
            const esperado = nome.replace(CONTROLE, "");
            const linha = linhas.find((l) => l.includes(`Id = '${ids[i]}'`));
            assert.ok(linha, `${modo}: app ${i} no script`);
            const pre = "        [PSCustomObject]@{ Nome = ";
            assert.ok(linha.startsWith(pre), linha);
            const lit = lerLiteralPs(linha.slice(pre.length));
            assert.ok(lit, `${modo}: literal do nome ${i} nao fecha`);
            assert.equal(lit.valor, esperado, `${modo}: nome ${i} mudou`);
            assert.equal(lit.resto, `; Id = '${ids[i]}'; Source = 'winget' }`, `${modo}: sobrou codigo apos o nome ${i}`);
            if (modo === "atualizar") {
                const rot = linhas.find((l) => l.startsWith("Anotar (") && l.includes("codigo ") && lerLiteralPs(l.slice(8)) &&
                    lerLiteralPs(l.slice(8)).valor === `${esperado}: codigo `);
                assert.ok(rot, `rotina: linha do nome ${i}`);
                assert.equal(lerLiteralPs(rot.slice(8)).resto, " + $LASTEXITCODE)", `rotina: sobrou codigo apos o nome ${i}`);
            }
        });
        // o here-string da rotina so fecha uma vez, na coluna 0
        if (modo === "atualizar") assert.equal(s.split("\n").filter((l) => /^['\u2018-\u201b]@/.test(l)).length, 1);
    }
});

test("script: nome hostil no catalogo nao escapa da string PowerShell", () => {
    // Simula um app malicioso entrando no catalogo e confirma que o gerador
    // neutraliza, em vez de confiar so na validacao de entrada.
    const ctx = montarAmbiente(["Google.Chrome"]);
    ctx.APPS = [{ id: "Google.Chrome", name: '"; calc.exe; "', category: "essential", desc: "x" }];
    const s = ctx.buildScript();
    assert.match(s, /Nome = '"; calc\.exe; "'; Id = 'Google\.Chrome'/); // aspa dupla dentro de aspas simples = texto
});

test("script: ID do catalogo completo so com [A-Za-z0-9._+-] (C12)", () => {
    const { idGeravel } = montarAmbiente([]);
    for (const id of ["Zz.Teste-1_2+3", "9NKSQGP7F2NH", "Mozilla.Firefox.pt-BR"]) {
        assert.equal(idGeravel({ id, extra: true }), true, id);
    }
    const ruins = ["G\u03bfogle.Chrome", "G\u043e\u043egle.Chrome", "Zz.Cont\u00e1bil", "Zz.Teste\u201dx", "Zz.Teste\u2019x",
                   "Zz.Teste\u200bx", "Zz.Teste\u00a0x", "Zz.Teste\nx", "Zz.Teste&calc", "Zz.Teste|x", "Zz.Teste^x",
                   "Zz.Teste%PATH%", "Zz.Teste$(x)", "Zz.Teste`x", "Zz.Teste'x", "Zz.Teste x", "-Zz.Teste", ".Zz", "",
                   "A".repeat(101)];
    for (const id of ruins) assert.equal(idGeravel({ id, extra: true }), false, JSON.stringify(id));
    // lista testada: acento da Receita continua valendo (conferido na VM)
    assert.equal(idGeravel({ id: "ReceitaFederaldoBrasil.SpedCont\u00e1bil" }), true);
    assert.equal(idGeravel({ id: "Zz.Teste;calc" }), false);
    const ctx = montarAmbiente(["7zip.7zip"], { extras: ruins.slice(0, 5).map((id) => ({ id, name: "Zz Fora" })) });
    assert.doesNotMatch(ctx.buildScript(), /Zz Fora/);
    assert.doesNotMatch(ctx.buildWingetImport(), /Zz\.Cont|G\u03bf|G\u043e/);
    assert.match(ctx.buildScript(), /Id = '7zip\.7zip'/);
});

test("script: filtro do indice tira aspas tipograficas, controle e invisiveis do nome", () => {
    const m = APP_JS.match(/const TEXTO_PERIGOSO = (\/.*\/g);/);
    assert.ok(m, "TEXTO_PERIGOSO em app.js");
    const re = new Function(`return ${m[1]};`)();
    for (let c = 0x2018; c <= 0x201f; c++) assert.equal("a\u0000".replace(re, "") + String.fromCharCode(c).replace(re, ""), "a", c.toString(16));
    for (const ch of ["\u0000", "\u0009", "\r", "\n", "\u001b", "\u007f", "\u0085", "\u2028", "\u2029", "\u200b", "\u202e", "\u2066", "\ufeff",
                      "<", ">", '"', "'", "`", "$", "\\"]) {
        assert.equal(`a${ch}b`.replace(re, ""), "ab", JSON.stringify(ch));
    }
    assert.equal("AT&T Tool (x64) 1.0 + Contábil".replace(re, ""), "AT&T Tool (x64) 1.0 + Contábil");
});

// Com PowerShell na maquina (pwsh no PATH ou WGTK_PWSH; o ubuntu-latest do CI tem):
// gera os scripts com os nomes hostis, confere o AST e EXECUTA a lista de apps e
// a rotina agendada (com winget falso). Nenhum arquivo PWN_* pode aparecer e o
// Nome lido pelo PowerShell tem de ser o texto original.
function acharPwsh() {
    const { spawnSync } = require("node:child_process");
    for (const c of [process.env.WGTK_PWSH, "pwsh"].filter(Boolean)) {
        const r = spawnSync(c, ["-NoProfile", "-Command", "1"], { env: { ...process.env, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: "1" } });
        if (r.status === 0) return c;
    }
    return null;
}
const PWSH = acharPwsh();

test("script (pwsh): AST e execucao com nomes hostis nao rodam codigo injetado", { skip: PWSH ? false : "sem pwsh" }, () => {
    const { spawnSync } = require("node:child_process");
    const os = require("node:os");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wgtk-pwsh-"));
    const nomes = NOMES_HOSTIS.map((n) => n.replace(/PWN_/g, path.join(tmp, "PWN_").replace(/\\/g, "/")));
    const extras = nomes.map((name, i) => ({ id: `Zz.Hostil${i}`, name }));
    const ctx = montarAmbiente([], { modo: "atualizar", agendar: true, extras });
    const script = ctx.buildScript();
    fs.writeFileSync(path.join(tmp, "s.ps1"), "\ufeff" + script);
    fs.writeFileSync(path.join(tmp, "nomes.json"), JSON.stringify(nomes.map((n) => n.replace(CONTROLE, ""))));
    const r = spawnSync(PWSH, ["-NoProfile", "-NonInteractive", "-File", path.join(__dirname, "pwsh", "checar-scripts.ps1"), tmp],
                        { encoding: "utf8", env: { ...process.env, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: "1" } });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout.trim().split("\n").pop());
    const esperados = JSON.parse(fs.readFileSync(path.join(tmp, "nomes.json"), "utf8"));
    assert.equal(out.erros, 0, "erro de parse");
    assert.equal(out.injetados, 0, "New-Item injetado no AST");
    assert.deepEqual(out.criados, [], "codigo injetado rodou");
    assert.deepEqual(out.nomes, esperados, "o PowerShell leu outro nome");
    for (const n of esperados) assert.ok(out.anotado.some((a) => a.startsWith(`${n}: codigo `)), `rotina: ${JSON.stringify(n)}`);
    fs.rmSync(tmp, { recursive: true, force: true });
});

// C13: a tarefa semanal roda como Administrador. A rotina nao pode ficar numa
// pasta que o usuario comum grava (%LOCALAPPDATA%): vai para %ProgramData%,
// com a ACL aplicada e conferida antes de gravar o arquivo.
test("agendar (C13): rotina em %ProgramData% protegida antes de gravar, e migra a antiga", () => {
    const s = montarAmbiente(["7zip.7zip", "RARLab.WinRAR"], { modo: "atualizar", agendar: true }).buildScript();
    const i = (t) => { const k = s.indexOf(t); assert.ok(k >= 0, `falta: ${t}`); return k; };
    // nada da rotina nem do log em pasta do usuario (so a limpeza da antiga)
    const comLocal = s.split("\n").filter((l) => /LOCALAPPDATA/.test(l) && !/Criar-AtalhoPortatil|raizes|Achar-Winget|WindowsApps/.test(l));
    assert.deepEqual(comLocal.map((l) => l.trim()), [
        "$velha = Join-Path $env:LOCALAPPDATA 'WinGetToolkit'",
    ]);
    assert.match(s, /\$log = Join-Path \$env:ProgramData 'WinGetToolkit\\atualizacao\.log'/);
    // ordem: protege a pasta -> apaga o arquivo velho -> grava -> registra -> limpa a antiga
    const ordem = [
        i('$pasta = Preparar-PastaProtegida (Join-Path $env:ProgramData "WinGetToolkit")'),
        i("if (Test-Path -LiteralPath $rotina) { [IO.File]::Delete($rotina) }"),
        i("Set-Content -Path $rotina -Value $conteudo -Encoding UTF8"),
        i('Register-ScheduledTask -TaskName "WinGetToolkit-Atualizar"'),
        i("Remove-Item -LiteralPath (Join-Path $velha 'atualizar.ps1')"),
    ];
    assert.deepEqual([...ordem].sort((a, b) => a - b), ordem, "fora de ordem");
    // tudo isso dentro do try: falha na ACL vira [FALHA] no resumo, sem gravar nada
    assert.ok(i("    try {\n        $pasta = Preparar-PastaProtegida") < ordem[0] + 10);
    // ACL: so Administradores e SYSTEM escrevem; Usuarios so leem (log)
    assert.match(PS_PASTA_PROTEGIDA, /icacls\.exe \$p \/setowner '\*S-1-5-32-544'/);
    assert.match(PS_PASTA_PROTEGIDA, /\/inheritance:r \/grant:r '\*S-1-5-32-544:\(OI\)\(CI\)F' '\*S-1-5-18:\(OI\)\(CI\)F' '\*S-1-5-32-545:\(OI\)\(CI\)RX'/);
    assert.match(PS_PASTA_PROTEGIDA, /ReparsePoint/);
    assert.doesNotMatch(PS_PASTA_PROTEGIDA, /Remove-Item|-Recurse/, "nunca apagar dentro de pasta suspeita (seguiria link)");
    assert.doesNotMatch(PS_PASTA_PROTEGIDA, /[^\x00-\x7f]/, "sem acento: roda colado no console");
    assert.ok(!PS_PASTA_PROTEGIDA.split("\n").some((l) => l.trim() === ""), "sem linha em branco");
    // powershell.exe pelo caminho completo (sem depender do PATH do usuario)
    assert.match(s, /\$ps = Join-Path \$env:SystemRoot 'System32\\WindowsPowerShell\\v1\.0\\powershell\.exe'/);
    assert.match(s, /New-ScheduledTaskAction -Execute \$ps /);
    // instalar nao agenda nem mexe na pasta
    const inst = montarAmbiente(["7zip.7zip"]).buildScript();
    assert.doesNotMatch(inst, /Preparar-PastaProtegida|Register-ScheduledTask/);
});

// C11: atalho de portatil no menu de TODOS os usuarios so para programa em
// %ProgramFiles%; o de %LOCALAPPDATA% vai para o menu do usuario atual.
test("atalho portatil (C11): menu de todos so para %ProgramFiles%", () => {
    assert.match(PS_ATALHO_PORTATIL, /\$menu = Join-Path \$env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs'\n/);
    assert.match(PS_ATALHO_PORTATIL, /if \(\$env:ProgramFiles -and \$alvo\.FullName\.StartsWith\(\$env:ProgramFiles\.TrimEnd\('\\'\) \+ '\\', \[StringComparison\]::OrdinalIgnoreCase\)\) \{ \$menu = Join-Path \$env:ProgramData/);
    const linhas = PS_ATALHO_PORTATIL.split("\n");
    const kMenu = linhas.findIndex((l) => /\$menu = Join-Path \$env:APPDATA/.test(l));
    const kAlvo = linhas.findIndex((l) => /^\s*\$alvo = /.test(l));
    assert.ok(kAlvo >= 0 && kAlvo < kMenu, "decide o menu depois de achar o alvo");
});

test("agendar (pwsh): migracao, pasta plantada, link, corrida e ACL errada", { skip: PWSH ? false : "sem pwsh" }, () => {
    const { spawnSync } = require("node:child_process");
    const os = require("node:os");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wgtk-agenda-"));
    const script = montarAmbiente(["7zip.7zip"], { modo: "atualizar", agendar: true }).buildScript();
    fs.writeFileSync(path.join(tmp, "s.ps1"), "\ufeff" + script);
    const r = spawnSync(PWSH, ["-NoProfile", "-NonInteractive", "-File", path.join(__dirname, "pwsh", "checar-agendamento.ps1"), tmp],
                        { encoding: "utf8", env: { ...process.env, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: "1" } });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const out = JSON.parse(r.stdout.trim().split("\n").pop());
    assert.equal(out.erros, 0, "erro de parse no bloco do agendamento");
    const c = Object.fromEntries(out.cenarios.map((x) => [x.cenario, x]));
    const ok = (x) => x.resultado.length === 1 && x.resultado[0].Ok === true;
    // 1. migracao: tarefa recriada apontando para %ProgramData%, rotina antiga some, log antigo fica
    const m = c.migracao;
    assert.ok(ok(m), JSON.stringify(m.resultado));
    assert.equal(m.rotina, true);
    assert.equal(m.rotinaLog, "$log = Join-Path $env:ProgramData 'WinGetToolkit\\atualizacao.log'");
    assert.equal(m.icaclsAntesDaRotina, true, "ACL depois de gravar a rotina");
    const pasta = path.join("<raiz>", "ProgramData", "WinGetToolkit");
    assert.deepEqual(m.icacls, [
        `${pasta} /setowner *S-1-5-32-544 /Q`,
        `${pasta} /inheritance:r /grant:r *S-1-5-32-544:(OI)(CI)F *S-1-5-18:(OI)(CI)F *S-1-5-32-545:(OI)(CI)RX /Q`,
    ]);
    assert.equal(m.tarefa.Nome, "WinGetToolkit-Atualizar");
    assert.match(m.tarefa.Execute, /System32.WindowsPowerShell.v1\.0.powershell\.exe$/);
    assert.match(m.tarefa.Argument, /-File "<raiz>.ProgramData.WinGetToolkit.atualizar\.ps1"$/);
    assert.equal(m.antigaRotina, false, "rotina antiga continuou em %LOCALAPPDATA%");
    assert.equal(m.antigoLog, true, "o log antigo fica");
    // 2. pasta plantada: vai para .antiga-<data> com o arquivo dentro; a nova nasce so com a rotina
    assert.ok(ok(c.plantada));
    assert.deepEqual(c.plantada.deLado, ["atualizacao.log"]);
    assert.deepEqual(c.plantada.conteudoNovo, ["atualizar.ps1"]);
    // 3. link no lugar da pasta: so o link sai do caminho, o destino fica intacto
    assert.ok(ok(c.link));
    assert.equal(c.link.alvoIntacto, true);
    assert.deepEqual(c.link.conteudoNovo, ["atualizar.ps1"]);
    // 4. pasta ja protegida: reaproveitada, rotina trocada, log mantido
    assert.ok(ok(c.protegida));
    assert.deepEqual(c.protegida.deLado, []);
    assert.deepEqual([...c.protegida.conteudoNovo].sort(), ["atualizacao.log", "atualizar.ps1"]);
    // 5 e 6: aborta antes de gravar e antes de registrar a tarefa
    for (const k of ["corrida", "acl-errada"]) {
        assert.equal(c[k].resultado[0].Ok, false, k);
        assert.match(c[k].resultado[0].Msg, /nao foi possivel agendar/, k);
        assert.equal(c[k].rotina, false, `${k}: gravou a rotina`);
        assert.equal(c[k].tarefa, null, `${k}: registrou a tarefa`);
    }
    assert.match(c.corrida.resultado[0].Msg, /apareceu arquivo/);
    assert.match(c["acl-errada"].resultado[0].Msg, /nao ficou protegida/);
    fs.rmSync(tmp, { recursive: true, force: true });
});

// Filtro na origem do indice (scripts/indice-winget.py): testes em Python.
test("indice-winget.py: testes do filtro na origem (python3 -m unittest)", () => {
    const { spawnSync } = require("node:child_process");
    const r = spawnSync("python3", ["-m", "unittest", "discover", "-s", path.join(RAIZ, "tests", "python")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /Ran \d+ tests[\s\S]*OK/);
});

// ----- Regressoes achadas rodando os arquivos num Windows 11 real -----------

test("script (VM): aceita o termo do pacote — app da Store nao para em prompt", () => {
    // Na VM o WhatsApp (msstore) parou em "[Y] Yes [N] No" e o texto mandava
    // responder 'S', que o winget nao aceita.
    const s = montarAmbiente(["9NKSQGP7F2NH", "7zip.7zip"]).buildScript();
    assert.match(s, /--accept-package-agreements/);
    assert.match(s, /--accept-source-agreements/);
    assert.match(s, /--disable-interactivity/);
    assert.doesNotMatch(s, /responda 'S'/);
});

test("script (VM): registra o resultado de cada app e mostra resumo", () => {
    // Antes terminava sempre com "Instalacao concluida!", mesmo com pacote
    // inexistente no meio.
    const s = montarAmbiente(["Google.Chrome", "7zip.7zip"]).buildScript();
    assert.match(s, /\$rc = \$LASTEXITCODE/);
    assert.match(s, /Resumo/);
    assert.match(s, /\[FALHA\]/);
    assert.match(s, /-1978335212 = "pacote nao encontrado/); // 0x8A150014
    assert.match(s, /-1978335189 = "ja instalado/); // 0x8A15002B
    assert.doesNotMatch(s, /Instalacao concluida!"/);
});

test("script (VM): codigos do winget batem com os do .exe (stub/main.go)", () => {
    const go = fs.readFileSync(path.join(__dirname, "..", "stub", "main.go"), "utf8");
    const s = montarAmbiente(["Google.Chrome"]).buildScript();
    const doScript = [...s.matchAll(/(-\d{10}) = "/g)].map((m) => Number(m[1]));
    assert.ok(doScript.length >= 5);
    for (const n of doScript) {
        const hex = "0x" + (n >>> 0).toString(16).toUpperCase();
        assert.ok(go.includes(hex), `${n} (${hex}) nao existe no stub`);
    }
});

test("script (VM): sai com 1 quando algo falha e repassa o codigo da janela elevada", () => {
    const s = montarAmbiente(["Google.Chrome"]).buildScript();
    assert.match(s, /if \(\$falhas -gt 0\) \{ exit 1 \} else \{ exit 0 \}/);
    assert.match(s, /-PassThru/);
    assert.match(s, /exit \$p\.ExitCode/);
});

test("script (VM): janela elevada espera Enter antes de fechar", () => {
    // Na VM a janela do administrador fechava no fim e o resumo sumia.
    const s = montarAmbiente(["Google.Chrome"]).buildScript();
    assert.match(s, /\$script:JanelaElevada = `\$true/);
    assert.match(s, /if \(\$script:JanelaElevada\) \{ Read-Host/);
});

test("script (VM): orienta como rodar o .ps1 baixado (politica Restricted)", () => {
    const s = montarAmbiente(["Google.Chrome"]).buildScript();
    assert.match(s, /Executar com o PowerShell/);
    assert.match(s, /-ExecutionPolicy Bypass -File/);
});

test("bat (VM): guarda o codigo de saida antes do pause e sai com ele", () => {
    const fonte = fs.readFileSync(path.join(__dirname, "..", "src", "js", "app.js"), "utf8");
    const i = fonte.indexOf("function batDoScript(");
    const corpo = fonte.slice(i, fonte.indexOf("\n    }\n", i));
    assert.match(corpo, /set "RC=%ERRORLEVEL%"\\r\\npause\\r\\nexit \/b %RC%/);
});

test("site (VM): textos de ajuda refletem o que o Windows mostra de verdade", () => {
    const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
    // winget import sem --ignore-unavailable cancelou TUDO por 1 pacote ausente
    assert.match(html, /winget import -i winget-packages\.json --ignore-unavailable --accept-package-agreements/);
    // .bat vindo da internet tambem mostra aviso (Abrir Arquivo - Aviso de Seguranca)
    assert.match(html, /O fornecedor não pôde ser\s+verificado/);
    assert.doesNotMatch(html, /Prefere evitar o aviso\? Use a aba Batch/);
    // .ps1 baixado nao roda com dois cliques nem com -File puro
    assert.match(html, /Executar com o PowerShell/);
});

// ===== BATERIA 4 — winget import ==========================================

test("winget import: JSON valido com schema e versao", () => {
    const j = JSON.parse(montarAmbiente(["Google.Chrome", "Git.Git"]).buildWingetImport());
    assert.match(j["$schema"], /winget-packages\.schema\.2\.0\.json/);
    assert.ok(j.WinGetVersion);
    assert.ok(Array.isArray(j.Sources));
    assert.ok(!Number.isNaN(Date.parse(j.CreationDate)), "CreationDate nao e ISO valido");
});

test("winget import: separa Sources por fonte (winget x msstore)", () => {
    const j = JSON.parse(montarAmbiente(["Google.Chrome", "9NKSQGP7F2NH"]).buildWingetImport());
    const nomes = j.Sources.map((s) => s.SourceDetails.Name).sort();
    assert.deepEqual(nomes, ["msstore", "winget"]);
    const msstore = j.Sources.find((s) => s.SourceDetails.Name === "msstore");
    assert.equal(msstore.SourceDetails.Type, "Microsoft.Rest");
    assert.deepEqual(msstore.Packages, [{ PackageIdentifier: "9NKSQGP7F2NH" }]);
});

test("winget import: todo pacote selecionado aparece uma vez", () => {
    const sel = ["Google.Chrome", "Git.Git", "VideoLAN.VLC"];
    const j = JSON.parse(montarAmbiente(sel).buildWingetImport());
    const ids = j.Sources.flatMap((s) => s.Packages.map((p) => p.PackageIdentifier)).sort();
    assert.deepEqual(ids, [...sel].sort());
});

test("winget import: selecao vazia gera Sources vazio, nao JSON invalido", () => {
    const j = JSON.parse(montarAmbiente([]).buildWingetImport());
    assert.deepEqual(j.Sources, []);
});

// ===== BATERIA 5 — .bat / base64 ==========================================

test("bat: base64 UTF-16LE faz round-trip com acento", () => {
    const { toBase64Utf16LE } = montarAmbiente([]);
    const original = 'Write-Host "instalação concluída"';
    const volta = Buffer.from(toBase64Utf16LE(original), "base64").toString("utf16le");
    assert.equal(volta, original);
});

test("bat: payload codificado nao contem espaco nem aspa (o bug que quebrava o .bat)", () => {
    const ctx = montarAmbiente(["Google.Chrome"]);
    const b64 = ctx.toBase64Utf16LE(ctx.buildScript());
    assert.doesNotMatch(b64, /[ "'\r\n]/);
});

test("bat: script vai em texto depois do exit /b, e as linhas que o cmd executa sao curtas", () => {
    // Em -EncodedCommand numa linha so, com ~55 apps a linha passava de 32767
    // caracteres e o Windows recusava ("O sistema nao pode executar o programa").
    const ctx = montarAmbiente(APPS.slice(0, 90).map((a) => a.id));
    const script = ctx.buildScript();
    const bat = ctx.batDoScript(script);
    const [cabeca, corpo] = bat.split("\r\n<#WGTK#>\r\n");
    assert.ok(cabeca.endsWith("exit /b %RC%"), "nada do cmd depois do exit /b");
    for (const l of cabeca.split("\r\n")) assert.ok(l.length < 300, `linha longa no .bat: ${l.length}`);
    assert.equal(corpo, script.replace(/\n/g, "\r\n"));
    assert.match(cabeca, /set "WGTK_BAT=%~f0"/);
    // o marcador nao aparece inteiro na linha que o procura (senao achava a si mesma)
    assert.equal(bat.indexOf("<#WGTK#>"), cabeca.length + 2);
});

test("script: janela elevada recebe o payload comprimido (cabe na linha de comando com muitos apps)", () => {
    const s = montarAmbiente(["Google.Chrome"]).buildScript();
    assert.match(s, /GZipStream\(\$ms, \[System\.IO\.Compression\.CompressionMode\]::Compress\)/);
    assert.match(s, /CompressionMode\]::Decompress/);
    assert.match(s, /\$bytes = \[System\.Text\.Encoding\]::Unicode\.GetBytes\(\$boot\)/);
});

test("script: garante um winget que funciona antes de instalar (e instala o App Installer se faltar)", () => {
    for (const modo of ["instalar", "atualizar"]) {
        const s = montarAmbiente(["Google.Chrome"], { modo }).buildScript();
        assert.match(s, /function Garantir-Winget/);
        assert.match(s, /\$WingetExe = Garantir-Winget/);
        assert.match(s, /function winget \{ & \$WingetExe @args \}/);
        // a funcao vem antes do primeiro uso do winget
        assert.ok(s.indexOf("function winget {") < s.search(/\n\s+winget (install|upgrade)/), modo);
    }
    // testa rodando, nao so a existencia do apelido (que fica la quebrado)
    assert.match(PS_GARANTIR_WINGET, /& \$w --version/);
    assert.match(PS_GARANTIR_WINGET, /-RegisterByFamilyName -MainPackage Microsoft\.DesktopAppInstaller_8wekyb3d8bbwe/);
    assert.match(PS_GARANTIR_WINGET, /releases\/latest\/download\/Microsoft\.DesktopAppInstaller_8wekyb3d8bbwe\.msixbundle/);
    assert.match(PS_GARANTIR_WINGET, /DesktopAppInstaller_Dependencies\.zip/);
    assert.doesNotMatch(PS_GARANTIR_WINGET, /Expand-Archive/, "extrair so a arquitetura (zip inteiro falhou na VM)");
    assert.doesNotMatch(PS_GARANTIR_WINGET, /[^\x00-\x7f]/, "sem acento: roda colado no console");
});

// ===== BATERIA 5b — instalador .exe =========================================
// A lista vai no NOME do arquivo (win-auto_<codigos>.exe); o
// binario e o mesmo para todo mundo. Formato espelhado em stub/config.go.

function nomeExeDoSite() {
    const ctx = {};
    vm.createContext(ctx);
    vm.runInContext(extrairFuncao("codificarApps") + extrairFuncao("nomeExe") +
        'const ALFABETO_32 = "0123456789abcdefghijklmnopqrstuv";', ctx);
    return ctx.nomeExe;
}

// Decodifica como o stub Go faz, mas em JS.
function lerNome(nome) {
    const m = nome.match(/win-auto_1([si])([0-9a-v]+)\.exe$/);
    assert.ok(m, `nome fora do formato: ${nome}`);
    const codigos = [];
    [...m[2]].forEach((ch, i) => {
        const v = "0123456789abcdefghijklmnopqrstuv".indexOf(ch);
        for (let b = 0; b < 5; b++) if ((v >> b) & 1) codigos.push(i * 5 + b);
    });
    return { silent: m[1] === "s", codigos };
}

test("exe: todo app tem codigo n unico e estavel", () => {
    const { CODIGOS_APOSENTADOS } = new Function(lerTexto("src/js/apps.js") + ";return { CODIGOS_APOSENTADOS };")();
    const ns = APPS.map((a) => a.n);
    ns.forEach((n, i) => assert.ok(Number.isInteger(n) && n >= 1 && n <= 1000, `${APPS[i].id} sem codigo valido`));
    assert.equal(new Set(ns).size, ns.length, "codigo n repetido");
    ns.forEach((n) => assert.ok(!CODIGOS_APOSENTADOS.includes(n), `codigo ${n} aposentado em uso`));
});

test("exe: app removido sai do site mas o .exe antigo continua instalando", () => {
    const { CODIGOS_APOSENTADOS, APPS_REMOVIDOS, PACKS, DESTAQUES } = new Function(
        lerTexto("src/js/apps.js") + ";return { CODIGOS_APOSENTADOS, APPS_REMOVIDOS, PACKS, DESTAQUES };")();
    assert.ok(CODIGOS_APOSENTADOS.every(Number.isInteger), "CODIGOS_APOSENTADOS precisa ser lista de numeros");
    const goCat = lerTexto("stub/catalogo.go");
    for (const r of APPS_REMOVIDOS) {
        assert.ok(CODIGOS_APOSENTADOS.includes(r.n), `${r.id} removido sem aposentar o codigo ${r.n}`);
        assert.ok(!APPS.some((a) => a.id === r.id), `${r.id} removido mas ainda no site`);
        assert.ok(!PACKS.some((p) => p.apps.includes(r.id)), `${r.id} removido mas ainda num pacote`);
        assert.ok(!DESTAQUES.includes(r.id), `${r.id} removido mas ainda nos destaques`);
        assert.ok(goCat.includes(`\t${r.n}: {ID: "${r.id}"`), `${r.id} sumiu do catalogo do .exe`);
    }
    // codigos publicados de apps removidos continuam apontando para o mesmo pacote
    assert.ok(goCat.includes('\t76: {ID: "GOG.Galaxy"'));
});

test("exe: codigos ja publicados nao mudam (instaladores baixados dependem deles)", () => {
    // Amostra fixa: se alguem renumerar o catalogo, instaladores antigos
    // passariam a instalar outros apps. Nunca altere estes valores.
    const fixos = { "Google.Chrome": 1, "7zip.7zip": 11, "VideoLAN.VLC": 63 };
    for (const [id, n] of Object.entries(fixos)) {
        assert.equal(APPS.find((a) => a.id === id).n, n, `codigo de ${id} mudou`);
    }
});

test("exe: nome do arquivo leva a lista e o modo, e volta igual", () => {
    const nomeExe = nomeExeDoSite();
    const escolhidos = APPS.filter((a) => ["Google.Chrome", "9NKSQGP7F2NH", "Microsoft.Office"].includes(a.id));
    const silencioso = lerNome(nomeExe(escolhidos, true));
    assert.equal(silencioso.silent, true);
    assert.deepEqual(silencioso.codigos, escolhidos.map((a) => a.n).sort((x, y) => x - y));
    assert.equal(lerNome(nomeExe(escolhidos, false)).silent, false);
});

test("exe: catalogo inteiro cabe num nome curto", () => {
    const nome = nomeExeDoSite()(APPS, true);
    assert.ok(nome.length <= 40, `nome com ${nome.length} caracteres: ${nome}`);
    assert.equal(lerNome(nome).codigos.length, APPS.length);
});

test("exe: stub/catalogo.go esta em dia com apps.js", () => {
    const { gerar } = require("../scripts/catalogo-stub.js");
    assert.equal(lerTexto("stub/catalogo.go"), gerar(), "rode: node scripts/catalogo-stub.js");
});

test("exe: o atalho de programa portatil nao abre PowerShell (antivirus desconfia de instalador sem assinatura que faz isso)", () => {
    // so o codigo: o comentario do arquivo explica o porque e cita as palavras
    const win = lerTexto("stub/atalho_windows.go").split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
    assert.doesNotMatch(win, /powershell|EncodedCommand|ExecutionPolicy|exec\.Command/i);
    assert.match(lerTexto("stub/main.go"), /atalhoPortatil\(app\)/, "o .exe tem de chamar o helper depois de instalar");
    // as mensagens do .exe e as do script do site dizem o mesmo
    const goTxt = lerTexto("stub/atalho.go");
    for (const frase of ["programa portatil: atalho criado no menu Iniciar", "programa de linha de comando: abra um terminal novo e digite"]) {
        assert.ok(goTxt.includes(frase), `stub sem a frase: ${frase}`);
        assert.ok(PS_ATALHO_PORTATIL.includes(frase), `script do site sem a frase: ${frase}`);
    }
});

test("exe: a regex do stub le o mesmo formato de nome que o site gera (extras em base 32)", () => {
    const go = lerTexto("stub/config.go");
    assert.match(go, /win-auto_\(\[0-9a-v\]\{3,220\}\)\(\(\?:_\[a-z2-7\]\{2,200\}\)\*\)/);
    assert.match(APP_JS, /win-auto_1\$\{silent \? "s" : "i"\}\$\{codigos\}\$\{blocos\}\.exe/);
    assert.doesNotMatch(go, /maxExtras/, "sem teto fixo de extras no nome");
    assert.doesNotMatch(APP_JS, /MAX_EXTRAS_EXE/);
    assert.match(APP_JS, /MAX_NOME_EXE = 200/);
    // anexo: mesmo formato nos dois lados
    assert.match(lerTexto("stub/anexo.go"), /magicoAnexo\s*=\s*"WGTKEXT1"/);
    assert.match(APP_JS, /MAGICO_ANEXO = "WGTKEXT1"/);
    assert.match(lerTexto("stub/anexo.go"), /maxAnexoIDs\s*=\s*2000/);
    assert.match(APP_JS, /MAX_EXTRAS_ANEXO = 2000/);
});

test("exe: o binario so recebe anexo quando a lista nao cabe no nome", () => {
    const corpo = APP_JS.slice(APP_JS.indexOf("async function downloadExe("));
    assert.match(corpo, /if \(cabeNoNome\(extras\)\)/);
    assert.match(corpo, /conteudo = exe/, "caso comum: o binario sai intacto");
    assert.doesNotMatch(APP_JS, /montarExe|WGTKCFG1/);
});

// ===== BATERIA 6 — HTML, CSS e CSP ========================================

test("html: todo getElementById de app.js tem elemento correspondente", () => {
    const ids = [...APP_JS.matchAll(/getElementById\("([^"]+)"\)/g)].map((m) => m[1]);
    const ausentes = ids.filter((id) => !new RegExp(`id="${id}"`).test(HTML));
    assert.deepEqual(ausentes, [], "app.js busca id que nao existe no HTML");
});

test("html: CSP continua restritiva (sem unsafe-inline nem eval)", () => {
    const m = HTML.match(/Content-Security-Policy" content="([^"]+)"/);
    assert.ok(m, "meta CSP desapareceu");
    assert.doesNotMatch(m[1], /unsafe-inline/);
    assert.doesNotMatch(m[1], /unsafe-eval/);
    assert.match(m[1], /default-src 'none'/);
    assert.match(m[1], /script-src 'self'/);
    // connect-src abriu para 'self' so para o site buscar o proprio stub do
    // .exe; qualquer origem externa aqui permitiria vazar a selecao.
    const connect = (m[1].match(/connect-src ([^;]+)/) || [, ""])[1].trim();
    assert.equal(connect, "'self'", "connect-src deve ser exatamente 'self'");
});

test("html: nenhum script ou style inline (a CSP bloquearia em producao)", () => {
    // <script src=...> e permitido; <script>codigo</script> nao. Blocos de
    // dados (application/ld+json) nao executam e a CSP nao os bloqueia.
    const inline = [...HTML.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*>/g)];
    assert.deepEqual(inline.map((m) => m[0]), []);
    assert.deepEqual([...HTML.matchAll(/<style[^>]*>/g)].map((m) => m[0]), []);
    assert.deepEqual([...HTML.matchAll(/\son\w+="/g)].map((m) => m[0]), [],
        "atributo de evento inline (onclick=...) e bloqueado pela CSP");
});

test("css: atributo hidden vence regras de display (senao a home nunca some)", () => {
    // jsdom nao calcula CSS, entao os testes de integracao viam `hidden=true`
    // e passavam enquanto, no navegador, `.home { display: block }` mantinha
    // a home visivel na busca. Esta regra global e o que garante o comportamento.
    assert.match(CSS, /\[hidden\]\s*\{\s*display:\s*none\s*!important;?\s*\}/);
});

test("css: toda classe nova usada pelo JS/HTML existe na folha de estilo", () => {
    const essenciais = ["home", "hero", "home-section", "home-section-head",
                        "pack-grid", "pack-card", "pack-head", "pack-desc", "pack-list",
                        "pack-more", "pack-foot", "pack-count", "btn-sm", "mini-grid", "card-mini",
                        "card-mini-icon", "card-mini-name", "card-mini-pub", "script-footnote",
                        "sel-check", "sel-tray-x", "fmt-tabs", "fmt-tab", "fmt-pane", "sel-apps", "sel-app",
                        "search-icon", "action-bar", "action-bar-inner", "action-count", "pack-detail", "pack-voltar", "pack-detail-head", "pack-detail-info", "pack-badges", "pack-badge", "pack-detail-acoes", "pack-detail-grid", "pack-app", "pack-app-top", "pack-app-meta", "packs-view", "sel-apps-acoes", "link-perigo", "footer-inner", "footer-brand",
                        "footer-cols", "footer-col", "footer-bottom", "footer-bottom-inner",
                        "footer-copy",
                        "link-btn", "card-pub"];
    const ausentes = essenciais.filter((c) => !new RegExp(`\\.${c}[\\s,{:.]`).test(CSS));
    assert.deepEqual(ausentes, [], "classe usada sem estilo definido");
});

test("html: nenhum texto visivel usa traco como separador", () => {
    // Pedido do Caio: nada de "texto - texto" / "texto — texto" no site.
    let vis = HTML.replace(/<!--[\s\S]*?-->/g, "").replace(/<script[\s\S]*?<\/script>/g, "");
    const titulos = [...vis.matchAll(/(?:content|alt|title|aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1]);
    vis = vis.replace(/<[^>]+>/g, " ") + " " + titulos.join(" ");
    const achados = vis.match(/.{0,30}(?: - | — | – |—|–).{0,30}/g) || [];
    assert.deepEqual(achados, []);
});

test("js: mensagens para o usuario sem traco separador", () => {
    const strings = [...APP_JS.matchAll(/"([^"\n]*)"/g)].map((m) => m[1]).filter((t) => /[A-Za-zÀ-ú]{3}/.test(t));
    const achados = strings.filter((t) => / - |—|–/.test(t));
    assert.deepEqual(achados, []);
});

test("footer: copyright destacado e centralizado na faixa final, sem linha de autoria", () => {
    const faixa = HTML.match(/<div class="footer-bottom">[\s\S]*?<\/footer>/);
    assert.ok(faixa, "faixa de direitos ausente");
    assert.doesNotMatch(faixa[0], /Criado por/);
    assert.doesNotMatch(CSS, /\.footer-credit/);
    assert.match(faixa[0], /©/);
    assert.match(faixa[0], /licença MIT/);
    // "Todos os direitos reservados" contradizia a licenca MIT
    assert.doesNotMatch(faixa[0], /direitos reservados/);
    // nome no copyright leva ao site do autor; rodape sem link de codigo nem de catalogo
    assert.match(faixa[0], /<a href="https:\/\/caiomartin\.dev"[^>]*>Caio Martin do Nascimento<\/a>/);
    assert.doesNotMatch(HTML, /CATALOGO\.md|Código no GitHub|Catálogo completo/);
    assert.match(CSS, /\.footer-bottom\s*\{[^}]*background/);
    assert.match(CSS, /\.footer-bottom-inner\s*\{[^}]*text-align: center/);
});

test("rodape: requisito do winget conforme a Microsoft (Windows 10 1809+)", () => {
    // learn.microsoft.com/windows/package-manager/winget: "only supported on
    // Windows 10 version 1809 (build 17763) or later"
    assert.match(HTML, /Windows 10 versão 1809 ou mais recente/);
    assert.doesNotMatch(HTML, /1709/);
});

test("html: fonte pre-carregada (sem troca de fonte depois da primeira pintura)", () => {
    assert.match(HTML, /<link rel="preload" href="\/src\/assets\/fonts\/nunito-latin-wght\.woff2" as="font" type="font\/woff2" crossorigin \/>/);
});

test("css: lupa da busca e SVG flat, nao emoji", () => {
    assert.match(HTML, /<svg class="search-icon"/);
    assert.doesNotMatch(CSS, /🔎/);
});

test("css: cores das secoes novas usam variaveis do tema, nao hex solto", () => {
    // Escopo deliberado: so o bloco adicionado por esta mudanca. O CSS antigo
    // tem dois hex literais em fundo de icone (linhas ~334 e ~354) que vieram
    // de antes; falhar por causa deles seria aplicar regra nova a codigo
    // existente e deixar a suite vermelha por motivo alheio a este PR.
    const marcador = "/* ===== Home:";
    const i = CSS.indexOf(marcador);
    assert.ok(i !== -1, "bloco de CSS da home nao encontrado");
    const bloco = CSS.slice(i).replace(/@media[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, "");
    const hex = [...bloco.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0]);
    assert.deepEqual(hex, [], "hex literal no CSS novo ignora o tema claro/escuro");
});

test("app.js: nao sobrou referencia a renderGrid como ponto de entrada da vista", () => {
    // renderVista substituiu renderGrid no init/busca; se alguem reverter so
    // metade, a home nunca aparece.
    assert.match(APP_JS, /function renderVista\(/);
    assert.match(APP_JS, /renderVista\(\);[\s\S]*updateCount\(\);/,
        "init deve chamar renderVista, nao renderGrid");
});

// ===== Repositorio ==========================================================
// Termo que nunca pode ir para o git (partido para este arquivo nao conte-lo).
// Mesma regra de scripts/termos-proibidos.sh, que roda nos ganchos e no CI.
test("repositorio: nenhum arquivo versionado menciona termo proibido", () => {
    const { execFileSync } = require("child_process");
    const termo = ["win", "stall"].join("");
    let arquivos;
    try {
        arquivos = execFileSync("git", ["ls-files", "-z"], { cwd: RAIZ, encoding: "utf8" }).split("\0").filter(Boolean);
    } catch {
        return; // fora de um checkout git (ex.: pacote publicado) nao ha o que conferir
    }
    const achados = arquivos.filter((f) => f.toLowerCase().includes(termo) ||
        (fs.existsSync(path.join(RAIZ, f)) && fs.readFileSync(path.join(RAIZ, f)).toString("latin1").toLowerCase().includes(termo)));
    assert.deepEqual(achados, [], "termo proibido versionado");
});

test("css: abas centralizadas sem cortar a primeira quando rolam", () => {
    const css = lerTexto("src/css/style.css");
    // margem automatica nas pontas (e nao justify-content: center, que corta a
    // primeira aba quando a linha precisa rolar no celular)
    assert.match(css, /\.tabs > \.tab:first-child \{ margin-left: auto; \}/);
    assert.match(css, /\.tabs > \.tab:last-child \{ margin-right: auto; \}/);
    const regra = css.slice(css.indexOf(".tabs {"), css.indexOf("}", css.indexOf(".tabs {")));
    assert.doesNotMatch(regra, /justify-content:\s*center/);
});
