/**
 * Conteudo da home e dos guias (X2, noite de 26/12/2026): FAQ ampliada com o
 * JSON-LD igual ao texto visivel, selos de confianca abaixo dos botoes de
 * baixar, rodape, termos padronizados e os guias novos gerados no build.
 */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const HTML = fs.readFileSync(path.join(RAIZ, "index.html"), "utf8");
const { GUIAS } = require("../scripts/dados/guias.js");

const desesc = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const semTags = (s) => s.replace(/<[^>]+>/g, "");

// Texto visivel da home: sem comentarios, sem blocos de dados.
const VISIVEL = HTML.replace(/<!--[\s\S]*?-->/g, "").replace(/<script[\s\S]*?<\/script>/g, "");

test("x2 FAQ: 8 perguntas, as novas presentes e o JSON-LD igual ao visivel", () => {
    const ld = [...HTML.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
        .map((m) => JSON.parse(m[1])).find((b) => b["@type"] === "FAQPage");
    const visiveis = [...HTML.matchAll(/<details class="faq-item">\s*<summary>([^<]+)<\/summary>\s*<p>([^<]+)<\/p>\s*<\/details>/g)]
        .map((m) => [m[1], m[2]]);
    assert.equal(visiveis.length, 8);
    assert.deepEqual(ld.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), visiveis);
    for (const q of ["Vem vírus ou propaganda junto?", "O que o instalador faz no meu PC?", "É grátis? Precisa de conta?",
        "Posso usar em vários PCs ou na empresa?", "E se um programa falhar?"]) {
        assert.ok(visiveis.some(([p]) => p === q), q);
    }
    // Removidas pelo Caio em 20/12 (o teste W8 tambem confere): nao voltam.
    assert.ok(!HTML.includes("Por que o Windows mostra um aviso"));
    // Nada de promessa que o site nao cumpre: a rotina semanal atualiza so os marcados.
    const textos = visiveis.map(([, r]) => r).join(" ");
    assert.doesNotMatch(textos, /todos os programas do PC|VirusTotal/);
});

test("x2 selos: abaixo dos botoes do .exe e do .bat, curtos e com o link do codigo", () => {
    const blocos = [...HTML.matchAll(/id="(downloadExeBtn|downloadBtn)"[^>]*>[^<]*<\/button>\s*<ul class="selos-confianca"[^>]*>([\s\S]*?)<\/ul>/g)];
    assert.deepEqual(blocos.map((b) => b[1]), ["downloadExeBtn", "downloadBtn"]);
    for (const [, , ul] of blocos) {
        const itens = [...ul.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => semTags(m[1]).trim());
        assert.deepEqual(itens, ["Grátis, sem cadastro", "Programas baixados do fabricante ou da Microsoft Store",
            "Lista testada no Windows 11", "Código aberto"]);
        assert.match(ul, /<a href="https:\/\/github\.com\/Caio-Martin\/Automate_winget_deploy" target="_blank" rel="noopener">Código aberto<\/a>/);
    }
    assert.doesNotMatch(HTML, /virustotal/i);
    const css = fs.readFileSync(path.join(RAIZ, "src/css/style.css"), "utf8");
    assert.match(css, /\.selos-confianca\s*\{/);
});

test("x2 rodape: privacidade concreta e um link para cada guia", () => {
    const rodape = HTML.match(/<footer class="site-footer">[\s\S]*?<\/footer>/)[0];
    assert.match(rodape, /Sem cadastro e sem cookies\. A lista de programas é montada no seu navegador e não é enviada a nenhum servidor\./);
    for (const g of GUIAS) assert.ok(rodape.includes(`<a href="/guias/${g.slug}/">`), g.slug);
});

test("x2 termos: winget import, arquivo .bat, programas e dois cliques no texto visivel", () => {
    for (const ruim of ["Winget Import", "Batch (.bat)", "duplo clique", "elevação", "lista de apps"]) {
        assert.ok(!VISIVEL.includes(ruim), ruim);
    }
    assert.match(VISIVEL, /data-fmt="json"[^>]*>winget import<\/button>/);
    assert.match(VISIVEL, /data-fmt="bat"[^>]*>Arquivo \.bat<\/button>/);
    // "&" so como entidade/comando, nunca no lugar de "e" nos textos dos guias
    const textoGuias = JSON.stringify(GUIAS.map((g) => [g.titulo, g.resumo, g.descricao, g.secoes]));
    assert.doesNotMatch(semTags(textoGuias).replace(/&amp;|&lt;|&gt;/g, ""), / & /);
});

test("x2 guias: os 4 novos existem, com slug, titulo e textos pedidos", () => {
    const slugs = GUIAS.map((g) => g.slug);
    assert.deepEqual(slugs, ["pos-formatacao", "como-usar-o-winget", "atualizar-todos-os-programas",
        "winget-nao-reconhecido", "passar-programas-para-outro-pc"]);
    assert.equal(new Set(slugs).size, slugs.length);
    const g = Object.fromEntries(GUIAS.map((x) => [x.slug, JSON.stringify(x.secoes)]));
    assert.match(g["atualizar-todos-os-programas"], /winget upgrade --all/);
    assert.match(g["atualizar-todos-os-programas"], /--include-unknown/);
    assert.match(g["passar-programas-para-outro-pc"], /winget export -o programas\.json/);
    assert.match(g["passar-programas-para-outro-pc"], /winget import -i programas\.json --ignore-unavailable --accept-package-agreements --accept-source-agreements/);
    assert.match(g["winget-nao-reconhecido"], /Add-AppxPackage -RegisterByFamilyName -MainPackage Microsoft\.DesktopAppInstaller_8wekyb3d8bbwe/);
    assert.match(g["como-usar-o-winget"], /winget install --id VideoLAN\.VLC -e/);
    for (const x of GUIAS) {
        if (x.publicado) assert.match(x.publicado, /^\d{4}-\d{2}-\d{2}$/, x.slug);
        // separador com traco e proibido no site (pedido do Caio)
        assert.doesNotMatch(semTags(JSON.stringify([x.titulo, x.resumo, x.descricao, x.secoes])), / - | — | – /, x.slug);
    }
});

test("x2 guias: pagina gerada com title <= 60, description <= 155, Article com a data do guia, no sitemap e em /guias/", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wgt-x2-"));
    try {
        fs.copyFileSync(path.join(RAIZ, "index.html"), path.join(dir, "index.html"));
        require("../scripts/seo.js").aplicar(dir, "2026-12-26", RAIZ);
        const sitemap = fs.readFileSync(path.join(dir, "sitemap-site.xml"), "utf8");
        const indice = fs.readFileSync(path.join(dir, "guias", "index.html"), "utf8");
        const titulos = new Set();
        for (const g of GUIAS) {
            const h = fs.readFileSync(path.join(dir, "guias", g.slug, "index.html"), "utf8");
            const titulo = desesc(h.match(/<title>([^<]*)<\/title>/)[1]);
            const desc = desesc(h.match(/<meta name="description" content="([^"]*)"/)[1]);
            assert.ok(titulo.length <= 60, `${g.slug}: title com ${titulo.length}`);
            assert.ok(desc.length > 0 && desc.length <= 155, `${g.slug}: description com ${desc.length}`);
            assert.ok(!titulos.has(titulo), `title repetido: ${titulo}`);
            titulos.add(titulo);
            const art = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
                .map((m) => JSON.parse(m[1])).find((b) => b["@type"] === "Article");
            assert.equal(art.headline, g.titulo);
            if (g.publicado) assert.equal(art.datePublished, g.publicado);
            assert.ok(sitemap.includes(`https://winget.caiomartin.dev/guias/${g.slug}/</loc>`), `${g.slug} fora do sitemap`);
            assert.ok(indice.includes(`<a href="/guias/${g.slug}/">`), `${g.slug} fora de /guias/`);
            // links entre guias apontam para guia que existe
            for (const [, alvo] of h.matchAll(/href="\/guias\/([^"/]+)\/"/g)) {
                assert.ok(GUIAS.some((x) => x.slug === alvo), `${g.slug}: guia inexistente ${alvo}`);
            }
        }
        const descIndice = desesc(indice.match(/<meta name="description" content="([^"]*)"/)[1]);
        assert.ok(descIndice.length <= 155, `/guias/: description com ${descIndice.length}`);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
