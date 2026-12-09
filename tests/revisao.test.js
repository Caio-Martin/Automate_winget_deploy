/**
 * Bateria da revisao externa:
 *   - idioma: --locale so para quem publica instalador por idioma (WinRAR),
 *     Firefox pelo pacote pt-BR
 *   - Java: Temurin nos Recomendados e no pacote de TI; Oracle com aviso de licenca
 *   - pacote e categoria Receita Federal (IDs com acento)
 *   - link ?s=, "Atualizar tudo" e agendamento semanal
 *   - guias gerados no build e SHA-256 do .exe na pagina
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const ler = (p) => fs.readFileSync(path.join(RAIZ, p), "utf8");
const CAT = new Function(ler("src/js/apps.js") +
    ";return { APPS, CATEGORIES, PACKS, DESTAQUES, slugDoApp, enderecoDe };")();
const { APPS, PACKS, DESTAQUES } = CAT;
const app = (id) => APPS.find((a) => a.id === id);

let JSDOM = null;
try { ({ JSDOM } = require("jsdom")); } catch { /* sem jsdom */ }
const SE_TEM_JSDOM = { skip: !JSDOM && "jsdom nao instalado" };

function montarPagina(url = "http://localhost/", selecao = []) {
    const w = new JSDOM(ler("index.html"), { runScripts: "outside-only", url, pretendToBeVisual: true }).window;
    w.localStorage.clear();
    if (selecao.length) w.localStorage.setItem("winget-toolkit-selection", JSON.stringify(selecao));
    w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
    w.scrollTo = () => {};
    w.eval(["src/js/apps.js", "src/js/app.js"].map(ler).join("\n;\n"));
    w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
    return w;
}

function abrirPainel(selecao) {
    const w = montarPagina("http://localhost/", selecao);
    w.document.getElementById("generateBtn").click();
    return w;
}

// ===== Catalogo =============================================================

test("idioma: so o WinRAR pede --locale pt-BR; Firefox vem do pacote em portugues", () => {
    // Conferido na VM (winget show --locale pt-BR nos 71 apps do winget): so o
    // WinRAR publica instalador pt-BR. --locale e filtro: sem o idioma, falha.
    assert.deepEqual(APPS.filter((a) => a.locale).map((a) => [a.id, a.locale]), [["RARLab.WinRAR", "pt-BR"]]);
    assert.ok(app("Mozilla.Firefox.pt-BR"), "Firefox em portugues");
    assert.equal(app("Mozilla.Firefox.pt-BR").n, 6, "o Firefox mantem o codigo do .exe");
    assert.equal(app("Mozilla.Firefox"), undefined);
});

test("java: Temurin nos Recomendados e no pacote de TI; Oracle avisa a licenca", () => {
    assert.ok(DESTAQUES.includes("EclipseAdoptium.Temurin.8.JRE"));
    assert.ok(!DESTAQUES.includes("Oracle.JavaRuntimeEnvironment"));
    assert.ok(PACKS.find((p) => p.key === "it-admin").apps.includes("EclipseAdoptium.Temurin.8.JRE"));
    assert.match(app("Oracle.JavaRuntimeEnvironment").desc, /uso pessoal/);
    assert.match(app("Oracle.JavaRuntimeEnvironment").desc, /empresas precisam de licença/);
});

test("receita federal: categoria e pacote com os 5 programas, IDs do winget com acento", () => {
    // Receitanet BX fica de fora: o winget recusa o instalador (hash do manifesto
    // desatualizado). O codigo 81 fica reservado para ele.
    assert.equal(app("ReceitaFederaldoBrasil.ReceitanetBX"), undefined);
    assert.ok(!APPS.some((a) => a.n === 81));
    const ids = ["ReceitaFederaldoBrasil.IRPF2026",
        "ReceitaFederaldoBrasil.SpedContábil", "ReceitaFederaldoBrasil.SpedFiscalICMSIPI",
        "ReceitaFederaldoBrasil.EscrituraçãoDigitalEFD", "ReceitaFederaldoBrasil.EscrituraçãoDigitalECF"];
    assert.deepEqual(APPS.filter((a) => a.category === "gov").map((a) => a.id), ids);
    assert.deepEqual(PACKS.find((p) => p.slug === "receita-federal").apps, ids);
    // os codigos novos continuam unicos e fora dos aposentados (o teste do .exe tambem confere)
    assert.deepEqual(ids.map((i) => app(i).n), [80, 82, 83, 84, 85]);
});

test("stub Go: catalogo gerado leva o Locale e o ID com acento", () => {
    const go = ler("stub/catalogo.go");
    assert.match(go, /4: \{ID: "RARLab\.WinRAR", Name: "WinRAR", Source: "winget", Locale: "pt-BR"\}/);
    assert.match(go, /82: \{ID: "ReceitaFederaldoBrasil\.SpedContábil"/);
    assert.match(ler("stub/main.go"), /args = append\(args, "--locale", app\.Locale\)/);
});

// ===== Comando, link e modo Atualizar =======================================

test("comando: apps com idioma vao numa linha propria com --locale", SE_TEM_JSDOM, () => {
    const w = abrirPainel(["RARLab.WinRAR", "7zip.7zip", "ReceitaFederaldoBrasil.SpedContábil"]);
    const linhas = w.document.getElementById("cmdOutput").value.split("\n");
    assert.equal(linhas.length, 2);
    assert.match(linhas[0], / 7zip\.7zip ReceitaFederaldoBrasil\.SpedContábil$/);
    assert.doesNotMatch(linhas[0], /--locale/);
    assert.match(linhas[1], /--locale pt-BR RARLab\.WinRAR$/);
});

test("script: --locale vai so no app que pede idioma", SE_TEM_JSDOM, () => {
    const ps = abrirPainel(["RARLab.WinRAR", "7zip.7zip"]).document.getElementById("scriptOutput").value;
    assert.match(ps, /Id = "RARLab\.WinRAR"; Source = "winget"; Locale = "pt-BR" \}/);
    assert.match(ps, /Id = "7zip\.7zip"; Source = "winget" \}/);
    assert.match(ps, /\$idioma = @\(\); if \(\$app\.Locale\) \{ \$idioma = @\("--locale", \$app\.Locale\) \}/);
    assert.match(ps, /winget install --id \$\(\$app\.Id\) --source \$\(\$app\.Source\) .* @idioma/);
});

test("link: ?s= e o formato novo; ?apps= continua abrindo links antigos", SE_TEM_JSDOM, () => {
    for (const p of ["s", "apps"]) {
        const w = montarPagina(`http://localhost/?${p}=2`);
        assert.deepEqual(JSON.parse(w.localStorage.getItem("winget-toolkit-selection")), ["Google.Chrome"], p);
        assert.equal(w.document.getElementById("scriptPanel").hidden, false, p);
    }
});

test("atualizar: opcoes so aparecem no modo Atualizar", SE_TEM_JSDOM, () => {
    const w = abrirPainel(["Google.Chrome"]);
    const d = w.document;
    assert.equal(d.getElementById("opcoesAtualizar").hidden, true);
    d.querySelector('#modoToggle [data-modo="atualizar"]').click();
    assert.equal(d.getElementById("opcoesAtualizar").hidden, false);
    d.querySelector('#modoToggle [data-modo="instalar"]').click();
    assert.equal(d.getElementById("opcoesAtualizar").hidden, true);
});

test("atualizar tudo: winget upgrade --all no comando e no script", SE_TEM_JSDOM, () => {
    const w = abrirPainel(["Google.Chrome"]);
    const d = w.document;
    d.querySelector('#modoToggle [data-modo="atualizar"]').click();
    d.getElementById("tudoToggle").checked = true;
    d.getElementById("tudoToggle").dispatchEvent(new w.Event("change"));
    assert.equal(d.getElementById("cmdOutput").value,
        "winget upgrade --all --accept-source-agreements --accept-package-agreements --disable-interactivity --silent");
    const ps = d.getElementById("scriptOutput").value;
    assert.match(ps, /winget upgrade --all --accept-source-agreements/);
    assert.match(ps, /Nome = "Todos os programas"/);
    assert.match(ps, /Atualizacao de todos os programas que o winget conhece/);
});

test("agendar: tarefa semanal com a rotina em arquivo UTF-8 e log", SE_TEM_JSDOM, () => {
    const w = abrirPainel(["RARLab.WinRAR", "ReceitaFederaldoBrasil.SpedContábil"]);
    const d = w.document;
    d.querySelector('#modoToggle [data-modo="atualizar"]').click();
    d.getElementById("agendarToggle").checked = true;
    d.getElementById("agendarToggle").dispatchEvent(new w.Event("change"));
    const ps = d.getElementById("scriptOutput").value;
    assert.match(ps, /Register-ScheduledTask -TaskName "WinGetToolkit-Atualizar"/);
    // comeca no proximo domingo (inicio no passado fazia a tarefa rodar na hora)
    assert.match(ps, /while \(\$domingo\.DayOfWeek -ne "Sunday"\)/);
    assert.match(ps, /New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At \$domingo\.AddHours\(12\)/);
    assert.match(ps, /-LogonType Interactive -RunLevel Highest/);
    assert.match(ps, /Set-Content -Path \$rotina -Value \$conteudo -Encoding UTF8/);
    // a rotina atualiza os mesmos apps, com o idioma, e grava o codigo de cada um
    assert.match(ps, /winget upgrade --id "RARLab\.WinRAR" .*--locale pt-BR 2>&1 \| Out-String\)/);
    assert.match(ps, /winget upgrade --id "ReceitaFederaldoBrasil\.SpedContábil"/);
    assert.match(ps, /Anotar "WinRAR: codigo \$LASTEXITCODE"/);
    // saida do winget lida como UTF-8 na tarefa (sem isso o log saia "VersÃ£o")
    assert.match(ps, /\[Console\]::OutputEncoding = \[System\.Text\.Encoding\]::UTF8\n/);
    // o terminador do here-string precisa estar na coluna 0
    assert.match(ps, /\n'@\n/);
    // instalar nunca agenda
    d.querySelector('#modoToggle [data-modo="instalar"]').click();
    assert.doesNotMatch(d.getElementById("scriptOutput").value, /Register-ScheduledTask/);
});

// ===== Guias, hash e rodape ==================================================

function montarSite() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-rev-"));
    fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
    require("../scripts/seo.js").aplicar(dir, "2026-12-08", RAIZ);
    return dir;
}

test("guias: paginas geradas, com links validos, Article e no sitemap", () => {
    const { GUIAS } = require("../scripts/dados/guias.js");
    const dir = montarSite();
    try {
        const sitemap = fs.readFileSync(path.join(dir, "sitemap.xml"), "utf8");
        assert.ok(sitemap.includes("https://winget.caiomartin.dev/guias/"));
        for (const g of GUIAS) {
            const h = fs.readFileSync(path.join(dir, "guias", g.slug, "index.html"), "utf8");
            assert.ok(sitemap.includes(`https://winget.caiomartin.dev/guias/${g.slug}/`), g.slug);
            assert.doesNotMatch(h, /href="(app|pacote):/, "link interno nao resolvido");
            for (const [, alvo] of h.matchAll(/href="(\/(?:apps|pacotes)\/[^"]+)"/g)) {
                assert.ok(fs.existsSync(path.join(dir, alvo, "index.html")), `${g.slug}: link quebrado ${alvo}`);
            }
            const ld = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
            assert.deepEqual(ld.map((b) => b["@type"]), ["BreadcrumbList", "Article"]);
            assert.equal((h.match(/<h1[\s>]/g) || []).length, 1);
        }
        assert.match(fs.readFileSync(path.join(dir, "guias", "index.html"), "utf8"), /pos-formatacao/);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("guias: link inexistente derruba o build", () => {
    const pag = ler("scripts/paginas.js");
    assert.match(pag, /inexistente no guia/);
});

test("rodape: links dos guias em todas as paginas (o rodape e o mesmo)", () => {
    assert.match(ler("index.html"), /<a href="\/guias\/pos-formatacao\/">/);
    const { GUIAS } = require("../scripts/dados/guias.js");
    const noRodape = [...ler("index.html").matchAll(/<a href="\/guias\/([^"/]+)\/">/g)].map((m) => m[1]);
    assert.deepEqual(noRodape, GUIAS.map((g) => g.slug));
});

test("hash: o deploy publica o SHA-256 do .exe e so linka o VirusTotal se enviou", () => {
    const pub = require("../scripts/publicar.js");
    const sha = "a".repeat(64);
    assert.match(pub.blocoHash(sha, false), new RegExp(`<code>${sha}</code>`));
    assert.doesNotMatch(pub.blocoHash(sha, false), /virustotal/);
    assert.match(pub.blocoHash(sha, true), new RegExp(`https://www\\.virustotal\\.com/gui/file/${sha}`));
    assert.throws(() => pub.blocoHash("x", false), /sha256 invalido/);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-hash-"));
    try {
        fs.mkdirSync(path.join(dir, "src/assets/bin"), { recursive: true });
        fs.writeFileSync(path.join(dir, "src/assets/bin/winget-toolkit-stub.exe"), "MZ teste");
        const esperado = require("crypto").createHash("sha256").update("MZ teste").digest("hex");
        const html = pub.aplicarHash(dir, "<p>a</p><!-- HASH:STUB -->", false);
        assert.ok(html.includes(esperado));
        assert.equal(fs.readFileSync(path.join(dir, "src/assets/bin/winget-toolkit-stub.exe.sha256"), "utf8"),
            `${esperado}  winget-toolkit-stub.exe\n`);
        // sem .exe (rodando local), o marcador some sem quebrar nada
        fs.rmSync(path.join(dir, "src/assets/bin/winget-toolkit-stub.exe"));
        assert.equal(pub.aplicarHash(dir, "<p>a</p><!-- HASH:STUB -->", false), "<p>a</p>");
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
    const wf = ler(".github/workflows/deploy-pages.yml");
    assert.match(wf, /VT_API_KEY: \$\{\{ secrets\.VT_API_KEY \}\}/);
    assert.match(wf, /continue-on-error: true/);
});
