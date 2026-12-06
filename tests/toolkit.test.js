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
    return new Function(src + "\n;return { APPS, CATEGORIES, PACKS, DESTAQUES };")();
}

const { APPS, CATEGORIES, PACKS, DESTAQUES } = carregarCatalogo();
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
function montarAmbiente(idsSelecionados, { silent = true } = {}) {
    const ctx = {
        APPS,
        state: { selected: new Set(idsSelecionados) },
        el: { silentToggle: { checked: silent } },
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
        [extrairFuncao("escapePs"), extrairFuncao("buildScript"),
         extrairFuncao("buildWingetImport"), extrairFuncao("toBase64Utf16LE")].join("\n"),
        ctx);
    return ctx;
}

// ===== BATERIA 1 — catalogo ===============================================

test("catalogo: todo app tem icone no disco", () => {
    const faltando = APPS.filter(
        (a) => !fs.existsSync(path.join(RAIZ, "src/assets/apps", idParaArquivo(a.id) + ".png")));
    assert.deepEqual(faltando.map((a) => a.id), [], "apps sem .png correspondente");
});

test("catalogo: ids unicos", () => {
    const ids = APPS.map((a) => a.id);
    const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
    assert.deepEqual([...new Set(dup)], []);
});

test("catalogo: ids no formato de Package Identifier do winget", () => {
    const VALIDO = /^[A-Za-z0-9][A-Za-z0-9.+_-]*$/;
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

test("catalogo: categoria existe e nao e a pseudo-categoria 'all'", () => {
    const chaves = new Set(CATEGORIES.map((c) => c.key));
    const ruins = APPS.filter((a) => !chaves.has(a.category) || a.category === "all")
        .map((a) => `${a.id}:${a.category}`);
    assert.deepEqual(ruins, []);
});

test("catalogo: source, quando presente, e winget ou msstore", () => {
    const ruins = APPS.filter((a) => a.source && !/^(winget|msstore)$/.test(a.source))
        .map((a) => `${a.id}:${a.source}`);
    assert.deepEqual(ruins, []);
});

test("catalogo: toda categoria declarada tem ao menos um app", () => {
    const vazias = CATEGORIES.filter((c) => c.key !== "all")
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
    assert.match(s, /Id = "Google\.Chrome"/);
    assert.match(s, /Id = "7zip\.7zip"/);
    assert.match(s, /Total de aplicativos: 2/);
    assert.doesNotMatch(s, /Mozilla\.Firefox/);
});

test("script: --silent entra e sai conforme o toggle", () => {
    assert.match(montarAmbiente(["Google.Chrome"], { silent: true }).buildScript(), /--silent/);
    assert.doesNotMatch(montarAmbiente(["Google.Chrome"], { silent: false }).buildScript(), /--silent/);
});

test("script: app de msstore carrega o source correto", () => {
    const s = montarAmbiente(["9NKSQGP7F2NH"]).buildScript();
    assert.match(s, /Source = "msstore"/);
});

test("script: pede elevacao e usa EncodedCommand (nao quebra em espaco)", () => {
    const s = montarAmbiente(["Google.Chrome"]).buildScript();
    assert.match(s, /IsInRole/);
    assert.match(s, /-EncodedCommand/);
    assert.match(s, /ToBase64String/);
});

test("script: escapePs neutraliza aspa, acento grave e subshell $()", () => {
    const { escapePs } = montarAmbiente([]);
    // $() dentro de string dupla EXECUTA no PowerShell -- e o script roda elevado.
    assert.equal(escapePs('$(whoami)'), '`$(whoami)');
    assert.equal(escapePs('a"b'), 'a""b');
    assert.equal(escapePs("a`b"), "a``b");
    // ordem importa: o acento grave e escapado antes de ser usado como escape
    assert.equal(escapePs('`$x'), '```$x');
});

test("script: nome hostil no catalogo nao escapa da string PowerShell", () => {
    // Simula um app malicioso entrando no catalogo e confirma que o gerador
    // neutraliza, em vez de confiar so na validacao de entrada.
    const ctx = montarAmbiente(["Google.Chrome"]);
    ctx.APPS = [{ id: "Google.Chrome", name: '"; calc.exe; "', category: "essential", desc: "x" }];
    const s = ctx.buildScript();
    assert.doesNotMatch(s, /Nome = ""; calc\.exe; ""/);
    assert.match(s, /""; calc\.exe; ""/); // aspas duplicadas = inerte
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
    const i = fonte.indexOf("function downloadScript(");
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

// ===== BATERIA 5b — instalador .exe =========================================

function montarExeDoSite() {
    const ctx = { TextEncoder, DataView, Uint8Array };
    vm.createContext(ctx);
    vm.runInContext(`const EXE_MAGIC = "WGTKCFG1";\n${extrairFuncao("montarExe")}`, ctx);
    return ctx.montarExe;
}

// Le o trailer como o stub Go faz (stub/config.go), mas em JS.
function lerTrailer(buf) {
    const b = Buffer.from(buf);
    assert.equal(b.subarray(b.length - 8).toString("latin1"), "WGTKCFG1", "magic ausente no fim");
    const n = b.readUInt32LE(b.length - 12);
    return JSON.parse(b.subarray(b.length - 12 - n, b.length - 12).toString("utf8"));
}

test("exe: stub fica intacto e a config vai no fim com trailer", () => {
    const montarExe = montarExeDoSite();
    const stub = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 7, 7, 7]);
    const cfg = { v: 1, silent: true, apps: [{ id: "7zip.7zip", name: "7-Zip", source: "winget" }] };
    const exe = montarExe(stub, cfg);
    assert.deepEqual(Array.from(exe.subarray(0, stub.length)), Array.from(stub), "stub alterado");
    assert.deepEqual(lerTrailer(exe), cfg);
});

test("exe: tamanho no trailer conta BYTES UTF-8, nao caracteres", () => {
    // "Mídia & Criação" tem 15 caracteres e 18 bytes; usar .length da string
    // faria o stub cortar o JSON no meio.
    const montarExe = montarExeDoSite();
    const cfg = { v: 1, silent: false, apps: [{ id: "A.B", name: "Mídia & Criação", source: "winget" }] };
    assert.deepEqual(lerTrailer(montarExe(new Uint8Array([0x4d, 0x5a]), cfg)), cfg);
});

test("exe: config do site usa so id/nome/fonte de apps do catalogo", () => {
    const ctx = montarAmbiente(["Google.Chrome", "9NKSQGP7F2NH"]);
    vm.runInContext(extrairFuncao("buildExeConfig") + "\n" +
        "function appsSelecionados(){ return APPS.filter(a => state.selected.has(a.id)); }", ctx);
    const cfg = ctx.buildExeConfig();
    assert.equal(cfg.v, 1);
    assert.equal(cfg.silent, true);
    assert.deepEqual(cfg.apps.map((a) => a.source).sort(), ["msstore", "winget"]);
    cfg.apps.forEach((a) => assert.deepEqual(Object.keys(a).sort(), ["id", "name", "source"]));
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
                        "pack-more", "pack-foot", "pack-count", "btn-sm", "cat-chips", "cat-chip",
                        "cat-chip-label", "mini-grid", "card-mini",
                        "card-mini-icon", "card-mini-name", "card-mini-pub", "script-footnote",
                        "sel-check", "sel-tray-x", "fmt-tabs", "fmt-tab", "fmt-pane", "sel-apps", "sel-app",
                        "search-icon", "tabs-wrap", "cat-field", "cat-field-btn", "cat-field-icon", "cat-menu",
                        "cat-menu-group", "cat-menu-title", "cat-menu-item", "install-actions",
                        "clear-btn", "install-btn", "install-count", "footer-inner", "footer-brand",
                        "footer-cols", "footer-col", "footer-bottom", "footer-bottom-inner",
                        "footer-credit", "footer-copy",
                        "link-btn", "card-pub", "script-sub"];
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

test("footer: autoria e copyright destacados na faixa final", () => {
    const faixa = HTML.match(/<div class="footer-bottom">[\s\S]*?<\/footer>/);
    assert.ok(faixa, "faixa de autoria ausente");
    assert.match(faixa[0], /Criado por <a [^>]*>Caio Martin<\/a>/);
    assert.match(faixa[0], /©/);
    assert.match(faixa[0], /licença MIT/);
    assert.match(CSS, /\.footer-bottom\s*\{[^}]*background/);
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
