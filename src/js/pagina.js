// Script das paginas fora do app (paginas de programa e 404): tema, botoes de
// copiar comando e "Adicionar a selecao". A selecao fica no mesmo
// localStorage do app (src/js/app.js), entao o que for marcado aqui aparece
// marcado la e entra no instalador.
(function () {
    "use strict";

    const SELECAO = "winget-toolkit-selection";
    const EXTRAS = "winget-toolkit-extras";
    const TEMA = "winget-toolkit-theme";

    function lerSelecao() {
        try { return JSON.parse(localStorage.getItem(SELECAO)) || []; } catch { return []; }
    }

    function gravarSelecao(ids) {
        try { localStorage.setItem(SELECAO, JSON.stringify(ids)); } catch { /* sem localStorage */ }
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
        const atualizar = () => {
            const sel = lerSelecao();
            const marcado = sel.includes(id);
            botao.textContent = marcado ? "Remover da seleção" : "Adicionar à seleção";
            botao.classList.toggle("btn-primary", !marcado);
            botao.classList.toggle("btn-ghost", marcado);
            if (gerar) gerar.textContent = sel.length ? `Gerar instalador (${sel.length})` : "Gerar instalador";
        };
        botao.addEventListener("click", () => {
            const sel = lerSelecao();
            const marcar = !sel.includes(id);
            gravarSelecao(marcar ? [...sel, id] : sel.filter((x) => x !== id));
            gravarExtra(marcar);
            atualizar();
        });
        // Sem nada marcado, "Gerar instalador" leva este programa sozinho.
        gerar?.addEventListener("click", () => {
            if (!lerSelecao().length) { gravarSelecao([id]); gravarExtra(true); }
        });
        atualizar();
    }

    function iniciar() {
        iniciarTema();
        iniciarCopiar();
        iniciarSelecao();
        const ano = document.getElementById("anoAtual");
        if (ano) ano.textContent = String(new Date().getFullYear());
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
    else iniciar();
})();
