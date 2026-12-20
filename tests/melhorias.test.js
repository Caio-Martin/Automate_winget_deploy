/**
 * Melhorias pedidas pelo Caio no video de 20/12/2026 (checklist W1-W13).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const ler = (f) => fs.readFileSync(path.join(RAIZ, f), "utf8");
const { CATEGORIES, PACKS, DESTAQUES, ESSENCIAIS } = new Function(ler("src/js/apps.js") +
    ";return { CATEGORIES, PACKS, DESTAQUES, ESSENCIAIS };")();
const pack = (k) => PACKS.find((p) => p.key === k).apps;
const HTML = ler("index.html");

test("W1/W2 recomendados: Java Oracle no lugar do Temurin, VLC fica, AnyDesk e TeamViewer entram", () => {
    for (const id of ["VideoLAN.VLC", "Oracle.JavaRuntimeEnvironment", "AnyDesk.AnyDesk", "TeamViewer.TeamViewer", "Microsoft.VisualStudioCode"]) {
        assert.ok(DESTAQUES.includes(id), id);
    }
    assert.ok(!DESTAQUES.includes("EclipseAdoptium.Temurin.8.JRE"));
});

test("W3 pacote Essencial do Windows: Java, Spotify, AnyDesk, TeamViewer, Claude e ChatGPT", () => {
    for (const id of ["Oracle.JavaRuntimeEnvironment", "9NCBCSZSJRSB", "AnyDesk.AnyDesk", "TeamViewer.TeamViewer", "Anthropic.Claude", "OpenAI.ChatGPT"]) {
        assert.ok(pack("windows-essentials").includes(id), id);
    }
});

test("W5 pacote Essencial de TI: TeamViewer, Visual Studio 2022 e VS Code", () => {
    for (const id of ["TeamViewer.TeamViewer", "Microsoft.VisualStudio.2022.Community", "Microsoft.VisualStudioCode"]) {
        assert.ok(pack("it-admin").includes(id), id);
    }
});

test("W7 Midia & Criacao sem HandBrake (o app continua no catalogo)", () => {
    assert.ok(!pack("media-creator").includes("HandBrake.HandBrake"));
    assert.match(ler("src/js/apps.js"), /id: "HandBrake\.HandBrake"/);
});

test("W8 FAQ sem aviso do Windows, administrador, idioma e atualizacao", () => {
    for (const q of ["Por que o Windows mostra um aviso", "Preciso ser administrador", "Os programas são instalados em português", "Como atualizo os programas depois"]) {
        assert.ok(!HTML.includes(q), q);
    }
    for (const q of ["O que é o winget?", "É seguro?", "Funciona em quais versões do Windows?"]) assert.ok(HTML.includes(`<summary>${q}</summary>`), q);
});

test("W9 aba Essencial: Java Oracle, VS Code, Git, Claude, ChatGPT e Codex", () => {
    for (const id of ["Oracle.JavaRuntimeEnvironment", "Microsoft.VisualStudioCode", "Git.Git", "Anthropic.Claude", "OpenAI.ChatGPT", "OpenAI.Codex", "RARLab.WinRAR"]) {
        assert.ok(ESSENCIAIS.includes(id), id);
    }
    assert.ok(!ESSENCIAIS.includes("EclipseAdoptium.Temurin.8.JRE"));
});

test("W10 Trabalho e escritorio com o Foxit", () => {
    assert.ok(pack("work").includes("Foxit.FoxitReader"));
});

test("W11 Receita Federal fora do menu, pagina e pacote continuam", () => {
    const gov = CATEGORIES.find((c) => c.key === "gov");
    assert.equal(gov.menu, false);
    assert.equal(gov.slug, "receita-federal");
    assert.equal(pack("receita-federal").length, 5);
    assert.match(ler("src/js/app.js"), /c\.menu !== false/);
    assert.match(ler("scripts/paginas.js"), /c\.menu !== false/);
});

test("W12 sem a opcao 'atualizar todos os programas que o winget conhece'", () => {
    assert.ok(!HTML.includes("tudoToggle"));
    assert.doesNotMatch(ler("src/js/app.js"), /upgrade --all/);
});

test("W13 frase do rodape como subtitulo pequeno embaixo do nome", () => {
    assert.match(HTML, /<p class="brand-name">[\s\S]*?<\/p>\s*<p class="brand-tagline">Escolha os programas e instale tudo de uma vez, com o winget\.<\/p>/);
});

test("W4/W6 icones novos do PowerShell 7 (preto) e do Codex (logo do CLI)", () => {
    for (const f of ["Microsoft-PowerShell", "OpenAI-Codex"]) {
        assert.ok(fs.statSync(path.join(RAIZ, `src/assets/apps/${f}.png`)).size > 2000, f);
        assert.ok(fs.statSync(path.join(RAIZ, `src/assets/icones/${f}.webp`)).size > 500, f);
    }
});
