/**
 * Bateria das fases 2 a 4 da auditoria:
 *   - enderecos por categoria e pacote, com "voltar" do navegador
 *   - selecao compartilhavel pelo link (?apps=), busca (?q=) e ?instalar=1
 *   - modo Atualizar e o comando pronto para copiar
 *   - fabricante real (pub), conferido com "winget show" na VM de teste
 *   - paginas estaticas geradas no build (programa, pacote, categoria, 404)
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const ler = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");
const CAT = new Function(ler("src/js/apps.js") +
    ";return { APPS, CATEGORIES, PACKS, DESTAQUES, slugDoApp, enderecoDe, tituloDe };")();
const { APPS, CATEGORIES, PACKS } = CAT;
const WINGET = JSON.parse(ler("scripts/dados/winget.json"));

let JSDOM = null;
try { ({ JSDOM } = require("jsdom")); } catch { /* sem jsdom: testes de DOM pulam */ }
const SE_TEM_JSDOM = { skip: !JSDOM && "jsdom nao instalado" };

function montarPagina(url = "http://localhost/", { selecao = [] } = {}) {
    const dom = new JSDOM(ler("index.html"), { runScripts: "outside-only", url, pretendToBeVisual: true });
    const w = dom.window;
    w.localStorage.clear();
    if (selecao.length) w.localStorage.setItem("winget-toolkit-selection", JSON.stringify(selecao));
    w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
    w.scrollTo = () => {};
    w.eval(["src/js/apps.js", "src/js/app.js"].map(ler).join("\n;\n"));
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    return w;
}

// ===== Catalogo: fabricante e slugs ========================================

test("catalogo: todo app tem fabricante real vindo do winget show da VM", () => {
    const sem = APPS.filter((a) => !a.pub || !a.pub.trim()).map((a) => a.id);
    assert.deepEqual(sem, []);
    const semDados = APPS.filter((a) => !WINGET.pacotes[a.id]).map((a) => a.id);
    assert.deepEqual(semDados, [], "app sem dados do winget: recolete na VM (scripts/detalhes-winget.js)");
    assert.match(WINGET.coletadoEm, /^\d{4}-\d{2}-\d{2}$/);
    // casos que o ID enganava (auditoria U3)
    const pub = (id) => APPS.find((a) => a.id === id).pub;
    assert.equal(pub("7zip.7zip"), "Igor Pavlov");
    assert.equal(pub("9NCBCSZSJRSB"), "Spotify");
    assert.equal(pub("RevoUninstaller.RevoUninstaller"), "VS Revo Group");
});

test("catalogo: slugs unicos e em minusculas (sao enderecos publicados)", () => {
    for (const [nome, lista] of [["apps", APPS.map(CAT.slugDoApp)], ["categorias", CATEGORIES.map((c) => c.slug)],
                                 ["pacotes", PACKS.map((p) => p.slug)]]) {
        assert.equal(new Set(lista).size, lista.length, `${nome} com slug repetido`);
        for (const s of lista) assert.match(s, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${nome}: slug invalido ${s}`);
    }
    assert.equal(CAT.slugDoApp({ name: "Microsoft 365 (Office)" }), "microsoft-365-office");
    assert.equal(CAT.slugDoApp({ name: "Notepad++" }), "notepad");
});

// ===== Enderecos e navegacao ===============================================

test("rotas: endereco de pacote e de categoria abre a tela certa direto", SE_TEM_JSDOM, () => {
    const pack = PACKS[1];
    let w = montarPagina(`http://localhost/pacotes/${pack.slug}/`);
    assert.equal(w.document.getElementById("packDetail").hidden, false);
    assert.equal(w.document.getElementById("packDetailTitle").textContent, pack.label);
    assert.equal(w.document.querySelector("#categoryTabs .tab.active").dataset.cat, "packs");
    assert.equal(w.document.title, CAT.tituloDe("pacote", pack));

    const cat = CATEGORIES.find((c) => c.key === "browsers");
    w = montarPagina(`http://localhost/categorias/${cat.slug}/`);
    assert.equal(w.document.getElementById("homeView").hidden, true);
    const ids = [...w.document.querySelectorAll("#appGrid .card")].map((c) => c.dataset.appId);
    assert.deepEqual(ids, APPS.filter((a) => a.category === "browsers").map((a) => a.id));

    w = montarPagina("http://localhost/pacotes/");
    assert.equal(w.document.getElementById("packsView").hidden, false);
    // endereco desconhecido cai na home, sem erro
    w = montarPagina("http://localhost/categorias/nao-existe/");
    assert.equal(w.document.getElementById("homeView").hidden, false);
});

test("acessibilidade: um h1 visivel por tela, sem pular nivel de titulo", SE_TEM_JSDOM, () => {
    const visivel = (el) => !el.closest("[hidden]");
    const casos = [["/", "Instale todos os programas do PC novo de uma vez"], ["/pacotes/", "Pacotes prontos"],
        [`/pacotes/${PACKS[0].slug}/`, PACKS[0].label], ["/categorias/navegadores/", "Navegadores"],
        ["/categorias/todos/", "Todos os programas"], ["/?q=vlc", "Resultados para “vlc”"]];
    for (const [url, titulo] of casos) {
        const d = montarPagina("http://localhost" + url).document;
        const h1 = [...d.querySelectorAll("h1")].filter(visivel);
        assert.deepEqual(h1.map((h) => h.textContent), [titulo], url);
        const niveis = [...d.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visivel).map((h) => Number(h.tagName[1]));
        niveis.forEach((n, i) => assert.ok(i === 0 || n <= niveis[i - 1] + 1, `${url}: titulo pulou de h${niveis[i - 1]} para h${n}`));
    }
});

test("rotas: abas sao links reais; navegar troca o endereco e o voltar restaura", SE_TEM_JSDOM, async () => {
    const w = montarPagina();
    const d = w.document;
    const aba = d.querySelector('#categoryTabs .tab[data-cat="dev"]');
    assert.equal(aba.tagName, "A");
    assert.equal(aba.getAttribute("href"), "/categorias/desenvolvimento/");
    aba.click();
    assert.equal(w.location.pathname, "/categorias/desenvolvimento/");
    assert.match(d.title, /^Desenvolvimento:/);
    d.querySelector('#categoryTabs .tab[data-cat="packs"]').click();
    d.querySelector("#packsViewGrid .pack-card .pack-titulo a").click();
    assert.match(w.location.pathname, /^\/pacotes\/[a-z-]+\/$/);

    const voltar = () => new Promise((ok) => { w.addEventListener("popstate", ok, { once: true }); w.history.back(); });
    await voltar();
    assert.equal(w.location.pathname, "/pacotes/");
    assert.equal(d.getElementById("packsView").hidden, false);
    await voltar();
    assert.equal(w.location.pathname, "/categorias/desenvolvimento/");
    assert.equal(d.querySelector("#categoryTabs .tab.active").dataset.cat, "dev");
});

test("rotas: nome do app nos cards leva para a pagina dele; o resto do card seleciona", SE_TEM_JSDOM, () => {
    const w = montarPagina("http://localhost/categorias/navegadores/");
    const card = w.document.querySelector("#appGrid .card");
    const app = APPS.find((a) => a.id === card.dataset.appId);
    assert.equal(card.querySelector("a.card-name").getAttribute("href"), CAT.enderecoDe("app", app));
    card.querySelector(".card-desc").click();
    assert.equal(w.document.getElementById("selectedCount").textContent, "1");
});

// ===== Selecao compartilhavel ==============================================

test("compartilhar: o link da selecao volta com os mesmos programas", SE_TEM_JSDOM, () => {
    const escolhidos = ["Google.Chrome", "9NCBCSZSJRSB", "OpenAI.Codex"];
    const w = montarPagina("http://localhost/", { selecao: escolhidos });
    w.document.getElementById("generateBtn").click();
    let copiado = null;
    Object.defineProperty(w.navigator, "clipboard", { value: { writeText: async (t) => { copiado = t; } } });
    w.document.getElementById("shareBtn").click();
    return new Promise((ok) => setTimeout(ok, 0)).then(() => {
        assert.match(copiado, /^http:\/\/localhost\/\?s=[0-9a-v]+$/);
        const w2 = montarPagina(copiado);
        const sel = JSON.parse(w2.localStorage.getItem("winget-toolkit-selection"));
        assert.deepEqual(sel.sort(), [...escolhidos].sort());
        assert.equal(w2.document.getElementById("scriptPanel").hidden, false, "o link deveria abrir a tela de instalacao");
        assert.equal(w2.location.search, "", "o parametro deveria sair do endereco");
    });
});

test("compartilhar: codigos invalidos ou aposentados sao ignorados", SE_TEM_JSDOM, () => {
    const w = montarPagina("http://localhost/?apps=zz!!");
    assert.equal(w.document.getElementById("scriptPanel").hidden, true);
    assert.equal(w.document.getElementById("selectedCount").textContent, "0");
});

test("parametros: ?q= busca e ?instalar=1 abre a tela de instalacao", SE_TEM_JSDOM, () => {
    let w = montarPagina("http://localhost/?q=vlc");
    assert.equal(w.document.getElementById("searchInput").value, "vlc");
    assert.deepEqual([...w.document.querySelectorAll("#appGrid .card")].map((c) => c.dataset.appId), ["VideoLAN.VLC"]);
    w = montarPagina("http://localhost/?instalar=1", { selecao: ["Google.Chrome"] });
    assert.equal(w.document.getElementById("scriptPanel").hidden, false);
    // sem nada selecionado, nao abre tela vazia
    w = montarPagina("http://localhost/?instalar=1");
    assert.equal(w.document.getElementById("scriptPanel").hidden, true);
});

test("busca vazia: mostra o termo e o botao limpa a busca", SE_TEM_JSDOM, async () => {
    const w = montarPagina("http://localhost/?q=programa-que-nao-existe");
    const d = w.document;
    w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ gerado: "x", total: 1, pacotes: [["Outro.Programa", "Outro Programa"]] }) });
    const busca = d.getElementById("searchInput");
    busca.value = "programa-que-nao-existe";
    busca.dispatchEvent(new w.Event("input"));
    await new Promise((r) => setTimeout(r, 1500)); // a carga iniciada pela URL refaz a tentativa (700 ms) ja com o indice
    assert.equal(d.getElementById("emptyState").hidden, false);
    assert.match(d.getElementById("emptyMsg").textContent, /programa-que-nao-existe/);
    d.getElementById("emptyLimpar").click();
    assert.equal(d.getElementById("searchInput").value, "");
    assert.equal(d.getElementById("emptyState").hidden, true);
});

// ===== Painel e modo Atualizar ==============================================

test("painel: sem a aba Comando e sem o aviso do App Installer no cabecalho", SE_TEM_JSDOM, () => {
    const w = montarPagina("http://localhost/", { selecao: ["Google.Chrome", "9NKSQGP7F2NH"] });
    const d = w.document;
    d.getElementById("generateBtn").click();
    // removidos a pedido do Caio: a aba Comando (e o painel dela) e o "Nao tem? Instale pela Microsoft Store"
    assert.deepEqual([...d.querySelectorAll(".fmt-tab")].map((t) => t.dataset.fmt), ["exe", "bat", "ps1", "json"]);
    assert.equal(d.querySelector('.fmt-pane[data-pane="cmd"]'), null);
    assert.equal(d.getElementById("cmdOutput"), null);
    // o aviso do App Installer saiu do cabecalho do painel a pedido do Caio (os scripts seguem instalando ele)
    assert.equal(d.querySelector("#scriptPanel .script-sub"), null);
    const cab = d.querySelector("#scriptPanel .script-panel-header");
    assert.equal(cab.querySelector("h2").textContent, "Seu instalador está pronto");
    assert.doesNotMatch(cab.textContent, /App Installer|Microsoft Store|apps\.microsoft\.com|Não tem/);
    // a instalacao silenciosa continua mudando o script
    d.getElementById("silentToggle").checked = false;
    d.getElementById("silentToggle").dispatchEvent(new w.Event("change"));
    assert.doesNotMatch(d.getElementById("scriptOutput").value, /"--silent"/);
});

test("home e busca: sem subtitulo e passos no topo, sem contagem e aviso no catalogo completo", () => {
    const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
    const hero = html.match(/<div class="hero">([\s\S]*?)<\/div>/)[1];
    // o h1 fica (SEO); subtitulo e os 3 passos sairam a pedido do Caio
    assert.match(hero, /<h1>Instale todos os programas do PC novo de uma vez<\/h1>/);
    assert.doesNotMatch(hero, /<p[\s>]|class="passos"|Marque os programas/);
    const completo = html.match(/<section class="winget-completo"[\s\S]*?<\/section>/)[0];
    assert.match(completo, /No catálogo completo do winget/);
    assert.doesNotMatch(completo, /wingetSub|wingetAviso|não passaram pelos nossos testes/);
    const js = fs.readFileSync(path.join(__dirname, "..", "src/js/app.js"), "utf8");
    assert.doesNotMatch(js, /mais próximos|Refine a busca|wingetSub|wingetAviso/);
});

test("atualizar: troca install por upgrade e esconde .exe e .json", SE_TEM_JSDOM, () => {
    const w = montarPagina("http://localhost/", { selecao: ["Google.Chrome"] });
    const d = w.document;
    d.getElementById("generateBtn").click();
    d.querySelector('#modoToggle [data-modo="atualizar"]').click();
    const ps = d.getElementById("scriptOutput").value;
    assert.match(ps, /winget upgrade --id/);
    assert.doesNotMatch(ps, /winget install/);
    // nao instalado nao e falha quando o pedido e atualizar
    assert.match(ps, /-1978335212 = "nao esta instalado; nada a atualizar"/);
    assert.match(ps, /\$contaComoOk = @\(0, -1978335189, -1978334967, -1978335212\)/);
    assert.equal(d.querySelector('.fmt-tab[data-fmt="exe"]').hidden, true);
    assert.equal(d.querySelector('.fmt-tab[data-fmt="json"]').hidden, true);
    assert.equal(d.querySelector(".fmt-tab.active").dataset.fmt, "bat", "aba .exe escondida nao pode ficar ativa");
    assert.equal(d.getElementById("panelTitle").textContent, "Seu atualizador está pronto");
    d.querySelector('#modoToggle [data-modo="instalar"]').click();
    assert.match(d.getElementById("scriptOutput").value, /winget install --id/);
    assert.equal(d.querySelector('.fmt-tab[data-fmt="exe"]').hidden, false);
});

test("tutoriais: cada formato tem video com o arquivo e a capa no repo, sem baixar antes do play", () => {
    const html = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
    // sem media-src a CSP (default-src 'none') bloqueia o video em silencio
    assert.match(html, /Content-Security-Policy[^>]*media-src 'self'/);
    for (const fmt of ["exe", "bat", "ps1", "json"]) {
        const pane = html.split(`data-pane="${fmt}"`)[1].split('class="fmt-pane"')[0];
        assert.match(pane, /<details class="tutorial-video">/, `sem video no ${fmt}`);
        assert.match(pane, /preload="none"/);
        assert.ok(pane.includes(`/src/assets/tutoriais/${fmt}.mp4`), `src do ${fmt}`);
        assert.ok(pane.includes(`/src/assets/tutoriais/${fmt}.webp`), `capa do ${fmt}`);
        for (const ext of ["mp4", "webp"]) {
            const f = path.join(RAIZ, "src/assets/tutoriais", `${fmt}.${ext}`);
            assert.ok(fs.existsSync(f), `falta ${fmt}.${ext}`);
            assert.ok(fs.statSync(f).size < 3 * 1024 * 1024, `${fmt}.${ext} grande demais`);
        }
    }
});

test("winget 1.30: pacote so de usuario recusado como admin tenta de novo com --scope machine", SE_TEM_JSDOM, () => {
    const w = montarPagina("http://localhost/", { selecao: ["Google.Chrome"] });
    const d = w.document;
    d.getElementById("generateBtn").click();
    const ps = d.getElementById("scriptOutput").value;
    assert.match(ps, /-1978335107 = "o winget nao instala este pacote \(so para o usuario\) como Administrador"/);
    assert.match(ps, /if \(\$rc -eq -1978335107\) \{[\s\S]*?winget install --id \$\(\$app\.Id\)[^\n]*--scope machine\n\s*\$rc = \$LASTEXITCODE/);
    // atualizando nao tenta de novo (upgrade de pacote de usuario nao e para todos os usuarios)
    d.querySelector('#modoToggle [data-modo="atualizar"]').click();
    assert.doesNotMatch(d.getElementById("scriptOutput").value, /--scope machine/);
});

// ===== Paginas geradas no build ============================================

function montarSite() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-paginas-"));
    fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
    const r = require("../scripts/seo.js").aplicar(dir, "2026-12-08", RAIZ);
    return { dir, r, lerPagina: (url) => fs.readFileSync(path.join(dir, url, url.endsWith(".html") ? "" : "index.html"), "utf8") };
}

test("paginas: uma por programa, pacote e categoria, todas no sitemap", () => {
    const { dir, r, lerPagina } = montarSite();
    try {
        const { GUIAS } = require("../scripts/dados/guias.js");
        // + 2: hubs /apps/ e /categorias/ (X6).
        const esperadas = 1 + PACKS.length + CATEGORIES.length + APPS.length + 1 + GUIAS.length + 2;
        assert.equal(r.paginas, esperadas);
        // sitemap.xml e o indice; as URLs ficam nas partes (sitemap-*.xml).
        assert.match(fs.readFileSync(path.join(dir, "sitemap.xml"), "utf8"), /<sitemapindex /);
        const sitemap = fs.readdirSync(dir).filter((f) => /^sitemap-.+\.xml$/.test(f))
            .map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
        assert.equal((sitemap.match(/<loc>/g) || []).length, esperadas + 1);
        for (const a of APPS) assert.ok(sitemap.includes(`https://winget.caiomartin.dev/apps/${CAT.slugDoApp(a)}/`), a.id);
        assert.ok(fs.existsSync(path.join(dir, "404.html")));
        assert.match(lerPagina("/pacotes/"), /<title>Pacotes prontos/);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("paginas: cada uma tem title, description e canonical proprios, sem repetir", () => {
    const { dir, lerPagina } = montarSite();
    try {
        const urls = ["/", "/pacotes/", ...PACKS.map((p) => CAT.enderecoDe("pacote", p)),
            ...CATEGORIES.map((c) => CAT.enderecoDe("categoria", c)), ...APPS.map((a) => CAT.enderecoDe("app", a))];
        const titulos = new Set();
        const descricoes = new Set();
        for (const u of urls) {
            const h = lerPagina(u);
            const t = h.match(/<title>([^<]+)<\/title>/)[1];
            const dsc = h.match(/<meta name="description" content="([^"]+)"/)[1];
            assert.equal(h.match(/<link rel="canonical" href="([^"]+)"/)[1], `https://winget.caiomartin.dev${u}`, u);
            // paginas do app tem um h1 por tela (teste de acessibilidade acima)
            if (u.startsWith("/apps/")) assert.equal((h.match(/<h1[\s>]/g) || []).length, 1, `${u}: precisa de um h1`);
            assert.ok(!titulos.has(t), `title repetido: ${t}`);
            assert.ok(!descricoes.has(dsc), `description repetida em ${u}`);
            titulos.add(t);
            descricoes.add(dsc);
            for (const b of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(b[1]);
        }
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("paginas: programa com comando, sem a secao Detalhes e com JSON-LD SoftwareApplication", () => {
    const { dir, lerPagina } = montarSite();
    try {
        const chrome = lerPagina("/apps/google-chrome/");
        assert.match(chrome, /<code id="cmdInstalar">winget install -e --id Google\.Chrome<\/code>/);
        assert.match(chrome, /<code id="cmdAtualizar">winget upgrade -e --id Google\.Chrome<\/code>/);
        // a secao Detalhes (ID, fonte, fabricante, versao, licenca, site) saiu das paginas a pedido do Caio
        assert.doesNotMatch(chrome, /<h2>Detalhes<\/h2>|class="app-dados"|ID no winget|Site oficial/);
        const ld = [...chrome.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
        assert.deepEqual(ld.map((b) => b["@type"]), ["BreadcrumbList", "SoftwareApplication"]);
        assert.equal(ld[1].softwareVersion, WINGET.pacotes["Google.Chrome"].versao);
        // app da Store: comando com a fonte certa e sem versao inventada
        const zap = lerPagina("/apps/whatsapp/");
        assert.match(zap, /winget install -e --id 9NKSQGP7F2NH --source msstore/);
        assert.doesNotMatch(zap, /softwareVersion/);
        // CSP: so recurso local; busca e formulario GET para a home
        assert.match(chrome, /form-action 'self'/);
        assert.doesNotMatch(chrome, /<script(?! type="application\/ld\+json")(?! src="\/src\/js\/(?:pagina|tema)\.js")/);
        assert.doesNotMatch(chrome, /\sstyle="/);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("paginas: pacote e categoria levam a lista dos programas com link (noscript e ItemList)", () => {
    const { dir, lerPagina } = montarSite();
    try {
        const pack = PACKS[0];
        const h = lerPagina(CAT.enderecoDe("pacote", pack));
        for (const id of pack.apps) {
            const a = APPS.find((x) => x.id === id);
            assert.ok(h.includes(`href="${CAT.enderecoDe("app", a)}"`), `${id} sem link no pacote`);
        }
        const ld = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
        assert.deepEqual(ld.map((b) => b["@type"]), ["BreadcrumbList", "ItemList"]);
        assert.equal(ld[1].numberOfItems, pack.apps.length);
        assert.doesNotMatch(h, /"@type": "FAQPage"/, "o JSON-LD do FAQ e so da home");
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("404: nao indexada, com busca e links de volta", () => {
    const { dir } = montarSite();
    try {
        const h = fs.readFileSync(path.join(dir, "404.html"), "utf8");
        assert.match(h, /<meta name="robots" content="noindex" \/>/);
        assert.match(h, /<form class="busca-404" action="\/" method="get"/);
        assert.match(h, /href="\/pacotes\/"/);
        assert.doesNotMatch(h, /canonical/);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("pagina.js: botao da pagina do programa grava na mesma selecao do site", SE_TEM_JSDOM, () => {
    const { dir, lerPagina } = montarSite();
    try {
        const dom = new JSDOM(lerPagina("/apps/google-chrome/"), { runScripts: "outside-only", url: "http://localhost/apps/google-chrome/" });
        const w = dom.window;
        w.matchMedia = () => ({ matches: false });
        w.eval(ler("src/js/pagina.js"));
        w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
        const botao = w.document.getElementById("appSelBtn");
        assert.equal(botao.textContent, "Adicionar à seleção");
        botao.click();
        assert.deepEqual(JSON.parse(w.localStorage.getItem("winget-toolkit-selection")), ["Google.Chrome"]);
        assert.equal(botao.textContent, "Remover da seleção");
        assert.equal(w.document.getElementById("appGerarLink").textContent, "Gerar instalador (1)");
        botao.click();
        assert.deepEqual(JSON.parse(w.localStorage.getItem("winget-toolkit-selection")), []);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("detalhes-winget.js: le a saida do winget show (inclusive da Store)", () => {
    const { interpretar } = require("../scripts/detalhes-winget.js");
    const saida = [
        "===== show --id Foo.Bar -e --source winget", "Found Foo Bar [Foo.Bar]", "Version: 1.2.3",
        "Publisher: Foo Inc.", "Homepage: https://foo.example/", "License: MIT", "RC=0",
        "===== show --id 9XYZ -e --source msstore", "Found Loja [9XYZ]", "Version: Unknown",
        "Publisher: Loja AB", "License: https://loja.example/termos", "RC=0",
    ].join("\n");
    const r = interpretar(saida);
    assert.deepEqual(r["Foo.Bar"], { nomeWinget: "Foo Bar", versao: "1.2.3", fabricante: "Foo Inc.", site: "https://foo.example/", licenca: "MIT" });
    assert.equal(r["9XYZ"].versao, undefined, "Unknown nao e versao");
    assert.equal(r["9XYZ"].licenca, "Termos do fabricante");
    assert.equal(r["9XYZ"].urlLicenca, "https://loja.example/termos");
    assert.throws(() => interpretar("===== show --id X.Y -e\nNo package found matching input criteria."), /nao encontrou/);
});
