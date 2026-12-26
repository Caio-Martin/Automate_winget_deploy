// Script das paginas fora do app (paginas de programa e 404): tema, botoes de
// copiar comando e "Adicionar a selecao". A selecao fica no mesmo
// localStorage do app (src/js/app.js), entao o que for marcado aqui aparece
// marcado la e entra no instalador.
(function () {
    "use strict";

    const SELECAO = "winget-toolkit-selection";
    const EXTRAS = "winget-toolkit-extras";
    const TEMA = "winget-toolkit-theme";
    // Marcados um a um (o app nao tira esses ao remover um pacote; ver app.js).
    const AVULSOS = "winget-toolkit-avulsos";
    // Mesmo ?v= deste arquivo, para o apps.js vir do mesmo cache da home.
    const MEU_SRC = (document.currentScript && document.currentScript.src) || "";

    // Regiao viva unica (#anuncio): o leitor de tela ouve o resultado do botao.
    function anunciar(texto) {
        let r = document.getElementById("anuncio");
        if (!r) {
            r = document.createElement("p");
            r.id = "anuncio";
            r.className = "sr-only";
            r.setAttribute("aria-live", "polite");
            r.setAttribute("aria-atomic", "true");
            document.body.appendChild(r);
        }
        r.textContent = r.textContent === texto ? texto + "\u00a0" : texto;
    }

    // Ids que o app aceita (B4): curados (APPS do apps.js) e extras com a linha
    // do indice gravada. Sem o apps.js ainda carregado, devolve null.
    function idsValidos() {
        if (typeof APPS === "undefined") return null;
        const ok = new Set(APPS.map((a) => a.id));
        try { (JSON.parse(localStorage.getItem(EXTRAS)) || []).forEach((l) => { if (Array.isArray(l)) ok.add(l[0]); }); } catch { /* ignora */ }
        return ok;
    }

    function selecaoValida() {
        const ok = idsValidos();
        const sel = lerSelecao().filter((id) => typeof id === "string");
        return ok ? sel.filter((id) => ok.has(id)) : null;
    }

    // As paginas nao trazem o catalogo: o apps.js (o mesmo da home, ja no cache)
    // so e pedido para contar a selecao sem id que nao existe mais.
    function carregarCatalogo(pronto) {
        if (typeof APPS !== "undefined") { pronto(); return; }
        const v = (MEU_SRC.match(/[?&]v=([0-9a-f]+)/) || [])[1];
        const s = document.createElement("script");
        s.src = "/src/js/apps.js" + (v ? "?v=" + v : "");
        s.addEventListener("load", pronto);
        document.head.appendChild(s);
    }

    function lerSelecao() {
        try { return JSON.parse(localStorage.getItem(SELECAO)) || []; } catch { return []; }
    }

    function gravarSelecao(ids) {
        try { localStorage.setItem(SELECAO, JSON.stringify(ids)); } catch { /* sem localStorage */ }
    }

    function gravarAvulso(id, marcar) {
        try {
            const lista = (JSON.parse(localStorage.getItem(AVULSOS)) || []).filter((x) => x !== id);
            if (marcar) lista.push(id);
            localStorage.setItem(AVULSOS, JSON.stringify(lista));
        } catch { /* sem localStorage */ }
    }

    function aplicarTema(tema) {
        document.documentElement.setAttribute("data-theme", tema);
        document.querySelector(".icon-sun")?.classList.toggle("active", tema === "dark");
        document.querySelector(".icon-moon")?.classList.toggle("active", tema === "light");
    }

    function iniciarTema() {
        let salvo = null;
        try { salvo = localStorage.getItem(TEMA); } catch { /* ignora */ }
        const escuro = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
        aplicarTema(salvo === "light" || salvo === "dark" ? salvo : (escuro ? "dark" : "light"));
        document.getElementById("themeToggle")?.addEventListener("click", () => {
            const prox = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
            aplicarTema(prox);
            try { localStorage.setItem(TEMA, prox); } catch { /* ignora */ }
        });
    }

    function iniciarCopiar() {
        document.querySelectorAll("[data-copiar]").forEach((botao) => {
            botao.addEventListener("click", async () => {
                const texto = document.getElementById(botao.dataset.copiar).textContent;
                try {
                    await navigator.clipboard.writeText(texto);
                    botao.textContent = "Copiado!";
                    anunciar("Comando copiado.");
                } catch {
                    window.prompt("Copie o comando:", texto);
                }
                setTimeout(() => (botao.textContent = "Copiar"), 1800);
            });
        });
    }

    function iniciarSelecao() {
        const botao = document.getElementById("appSelBtn");
        const gerar = document.getElementById("appGerarLink");
        if (!botao) return;
        const id = botao.dataset.appId;
        // Pacote do catalogo completo (/winget/...): o app so mostra o que estiver
        // tambem nos extras, com a mesma linha do indice.
        let extra = null;
        try { extra = botao.dataset.extra ? JSON.parse(botao.dataset.extra) : null; } catch { extra = null; }
        const gravarExtra = (marcar) => {
            if (!extra) return;
            try {
                const lista = (JSON.parse(localStorage.getItem(EXTRAS)) || []).filter((l) => l[0] !== id);
                if (marcar) lista.push(extra);
                localStorage.setItem(EXTRAS, JSON.stringify(lista));
            } catch { /* sem localStorage */ }
        };
        // Contagem so com ids validos (B4), como o app: id que saiu do catalogo
        // ou extra sem dados nao conta (o app descartaria).
        // Se o apps.js nao vier (sem rede), vale a contagem gravada.
        const contar = () => {
            const validos = selecaoValida();
            return validos ? validos.length : lerSelecao().length;
        };
        const atualizar = () => {
            const marcado = lerSelecao().includes(id);
            botao.textContent = marcado ? "Remover da seleção" : "Adicionar à seleção";
            botao.classList.toggle("btn-primary", !marcado);
            botao.classList.toggle("btn-ghost", marcado);
            const n = contar();
            if (gerar) gerar.textContent = n ? `Gerar instalador (${n})` : "Gerar instalador";
            return n;
        };
        botao.addEventListener("click", () => {
            const sel = lerSelecao();
            const marcar = !sel.includes(id);
            gravarSelecao(marcar ? [...sel, id] : sel.filter((x) => x !== id));
            gravarExtra(marcar);
            gravarAvulso(id, marcar);
            const n = atualizar();
            const total = n === 0 ? " Nenhum selecionado." : n === 1 ? " 1 selecionado." : ` ${n} selecionados.`;
            anunciar((marcar ? "Adicionado à seleção." : "Removido da seleção.") + total);
        });
        // Sem nada valido marcado, "Gerar instalador" leva este programa sozinho.
        gerar?.addEventListener("click", () => {
            const n = contar();
            if (n === 0) {
                gravarSelecao([id]); gravarExtra(true); gravarAvulso(id, true);
            }
        });
        atualizar();
        carregarCatalogo(atualizar);
        // Outra aba (ou o app) mudou a selecao.
        window.addEventListener("storage", (e) => {
            if (e.key === null || e.key === SELECAO || e.key === EXTRAS) atualizar();
        });
    }

    // S14: o GitHub Pages diferencia maiusculas. Na 404, /winget/Mozilla.Firefox/
    // ou /apps/Google-Chrome/ vao para a versao em minusculas, se ela existir
    // (HEAD no proprio site; nada de terceiros). Fora desses dois padroes, nada.
    const PADRAO_MINUSCULAS = /^\/(winget|apps)\/([^/]+)\/?(index\.html)?$/i;
    function enderecoMinusculo(caminho) {
        let p;
        try { p = decodeURIComponent(caminho); } catch { return null; }
        const m = p.match(PADRAO_MINUSCULAS);
        // So caminho com maiuscula (senao a 404 e de verdade) e so caracteres de id/slug.
        if (!m || p === p.toLowerCase()) return null;
        const resto = m[2].toLowerCase();
        if (!/^[a-z0-9._+-]+$/.test(resto) || /^\.+$/.test(resto)) return null;
        return `/${m[1].toLowerCase()}/${resto}/`;
    }
    function corrigirMaiusculas() {
        if (!document.querySelector(".pagina-404")) return;
        const destino = enderecoMinusculo(location.pathname);
        if (!destino || typeof fetch !== "function") return;
        fetch(destino, { method: "HEAD", cache: "no-cache" })
            .then((r) => { if (r.ok) location.replace(destino + location.search + location.hash); })
            .catch(() => { /* sem rede: fica a 404 */ });
    }

    function iniciar() {
        corrigirMaiusculas();
        iniciarTema();
        iniciarCopiar();
        iniciarSelecao();
        const ano = document.getElementById("anoAtual");
        if (ano) ano.textContent = String(new Date().getFullYear());
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
    else iniciar();
})();
