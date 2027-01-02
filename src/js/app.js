(function () {
    "use strict";

    const STORAGE_KEY = "winget-toolkit-selection";
    // Apps do catalogo completo do winget (fora da lista testada) marcados
    // pela pessoa: guardados com nome e fabricante, porque o indice so e baixado
    // quando ela busca.
    const EXTRAS_KEY = "winget-toolkit-extras";
    const THEME_KEY = "winget-toolkit-theme";
    // Programas marcados um a um (card, pagina do programa), e nao por pacote:
    // "Remover da selecao" de um pacote nao tira esses (B7).
    const AVULSOS_KEY = "winget-toolkit-avulsos";
    // Opcoes por programa no modo Instalar (escopo, pasta, forcar, interativo,
    // versao): { id: { escopo, local, forcar, interativo, versao } }. So vale
    // enquanto o programa esta na selecao. Validacao: normalizarOpcoes (apps.js).
    const OPCOES_KEY = "winget-toolkit-opcoes";

    // --- Origem dos icones ---------------------------------------------------
    // WebP de 96 px servidos do proprio site (gerados por scripts/icones.py a
    // partir dos PNG em src/assets/apps). O deploy troca VERSAO pelo commit
    // publicado (scripts/publicar.js): cada versao tem URL propria e nenhum
    // cache (Cloudflare ou navegador) devolve um arquivo de outra versao.
    const VERSAO = "dev";
    const ICON_BASE = "/src/assets/icones/";

    // Indice do catalogo completo do winget, gerado no build
    // (scripts/indice-winget.py). ~330 KB comprimido: so e pedido na primeira busca.
    const INDICE_URL = "/src/dados/winget-indice.json";
    // Icones dos pacotes mais usados do catalogo completo (scripts/dados/winget-principais.json).
    const ICON_WINGET_BASE = "/src/assets/icones-winget/";
    const BUSCA_WINGET_MAX = 30;
    // Dado externo vira texto de PowerShell e de HTML: so ID no formato do
    // winget, e nome/fabricante sem caractere que saia de string.
    const ID_WINGET = /^[\p{L}\p{N}][\p{L}\p{N}.+_-]*$/u;
    // Alem do ASCII, sai o que o PowerShell e o cmd tratam como especial ou que
    // esconde texto: controle (U+0000-U+001F, U+007F-U+009F, inclusive U+0085),
    // aspas tipograficas U+2018-U+201F (o PowerShell le “ ” „ como aspa dupla e
    // ‘ ’ ‚ ‛ como aspa simples), U+2028/U+2029 (quebra de linha) e invisiveis
    // de largura zero/direcao do texto (U+200B-U+200F, U+202A-U+202E,
    // U+2060-U+206F, U+FEFF). Os scripts ainda geram literais em aspas simples
    // (psLiteral): este filtro e a primeira barreira, nao a unica.
    const TEXTO_PERIGOSO = /[<>"'`$\\\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2018-\u201f\u2028-\u202e\u2060-\u206f\ufeff]/g;

    function urlIcone(app) {
        return ICON_BASE + cssSafe(app.id) + ".webp" + (VERSAO === "dev" ? "" : "?v=" + VERSAO);
    }

    const TAB_ICONS = {
        home: '<path d="M3 9.5 12 3l9 6.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V9.5z"></path>',
        star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>',
        globe: '<circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>',
        tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>',
        code: '<polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline>',
        chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>',
        film: '<rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line><line x1="2" y1="7" x2="7" y2="7"></line><line x1="2" y1="17" x2="7" y2="17"></line><line x1="17" y1="17" x2="22" y2="17"></line><line x1="17" y1="7" x2="22" y2="7"></line>',
        pack: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line>',
        doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="8" y1="13" x2="16" y2="13"></line><line x1="8" y1="17" x2="13" y2="17"></line>',
        grid: '<rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect>',
    };

    function tabIconSvg(name) {
        const inner = TAB_ICONS[name] || TAB_ICONS.grid;
        return `<svg class="tab-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    }

    const state = {
        selected: new Set(loadSelection()),
        extras: new Map(loadExtras()), // id -> app do catalogo completo
        avulsos: new Set(loadAvulsos()), // ids marcados um a um (ver AVULSOS_KEY)
        opcoes: new Map(loadOpcoes()), // id -> opcoes do programa (ver OPCOES_KEY)
        opcoesAbertas: new Set(), // ids com o bloco de opcoes aberto no painel
        category: "home",
        query: "",
        pack: null, // chave do pacote aberto (pagina do pacote) ou null
        modo: "instalar", // ou "atualizar" (winget upgrade)
    };

    const el = {
        tabs: document.getElementById("categoryTabs"),
        grid: document.getElementById("appGrid"),
        home: document.getElementById("homeView"),
        packGrid: document.getElementById("packGrid"),
        destaqueGrid: document.getElementById("destaqueGrid"),
        search: document.getElementById("searchInput"),
        count: document.getElementById("selectedCount"),
        countLabel: document.getElementById("selectedLabel"),
        actionBar: document.getElementById("actionBar"),
        actionDica: document.getElementById("actionDica"),
        actionCount: document.getElementById("actionCount"),
        clearSelBtn: document.getElementById("clearSelBtn"),
        clearBtn: document.getElementById("clearBtn"),
        generateBtn: document.getElementById("generateBtn"),
        panel: document.getElementById("scriptPanel"),
        panelClose: document.getElementById("panelClose"),
        scriptOutput: document.getElementById("scriptOutput"),
        copyBtn: document.getElementById("copyBtn"),
        downloadBtn: document.getElementById("downloadBtn"),
        downloadExeBtn: document.getElementById("downloadExeBtn"),
        downloadPs1Btn: document.getElementById("downloadPs1Btn"),
        downloadJsonBtn: document.getElementById("downloadJsonBtn"),
        silentToggle: document.getElementById("silentToggle"),
        themeToggle: document.getElementById("themeToggle"),
        iconSun: document.querySelector(".icon-sun"),
        iconMoon: document.querySelector(".icon-moon"),
        emptyState: document.getElementById("emptyState"),
        gridHead: document.getElementById("gridHead"),
        gridTitle: document.getElementById("gridTitle"),
        gridSub: document.getElementById("gridSub"),
        emptyMsg: document.getElementById("emptyMsg"),
        emptyLimpar: document.getElementById("emptyLimpar"),
        packsView: document.getElementById("packsView"),
        packsViewGrid: document.getElementById("packsViewGrid"),
        packDetail: document.getElementById("packDetail"),
        packDetailTitle: document.getElementById("packDetailTitle"),
        packDetailDesc: document.getElementById("packDetailDesc"),
        packDetailBadges: document.getElementById("packDetailBadges"),
        packDetailGrid: document.getElementById("packDetailGrid"),
        packInstalarBtn: document.getElementById("packInstalarBtn"),
        packAdicionarBtn: document.getElementById("packAdicionarBtn"),
        packVoltar: document.getElementById("packVoltar"),
        anoAtual: document.getElementById("anoAtual"),
        // Tela "seus apps estao prontos"
        fmtTabs: document.getElementById("fmtTabs"),
        jsonOutput: document.getElementById("jsonOutput"),
        copyJsonBtn: document.getElementById("copyJsonBtn"),
        selApps: document.getElementById("selApps"),
        selAppsTitle: document.getElementById("selAppsTitle"),
        addMoreBtn: document.getElementById("addMoreBtn"),
        modoToggle: document.getElementById("modoToggle"),
        opcoesAtualizar: document.getElementById("opcoesAtualizar"),
        agendarToggle: document.getElementById("agendarToggle"),
        shareBtn: document.getElementById("shareBtn"),
        panelTitle: document.getElementById("panelTitle"),
        wingetCompleto: document.getElementById("wingetCompleto"),
        wingetGrid: document.getElementById("wingetGrid"),
        wingetStatus: document.getElementById("wingetStatus"),
        wingetStatusTexto: document.getElementById("wingetStatusTexto"),
        wingetRetry: document.getElementById("wingetRetry"),
        exeAvisoExtras: document.getElementById("exeAvisoExtras"),
    };

    const CHECK_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';

    // --- Acessibilidade: anuncios, foco e movimento (x1) ----------------------
    // Uma regiao viva so (#anuncio, invisivel) para o leitor de tela ouvir o que
    // mudou: contador, copia, download, resultados da busca (WCAG 4.1.3).
    function regiaoAnuncio() {
        let r = document.getElementById("anuncio");
        if (!r) {
            r = document.createElement("p");
            r.id = "anuncio";
            r.className = "sr-only";
            r.setAttribute("aria-live", "polite");
            r.setAttribute("aria-atomic", "true");
            document.body.appendChild(r);
        }
        return r;
    }

    function anunciar(texto) {
        const r = regiaoAnuncio();
        // Mesmo texto duas vezes seguidas nao e relido: muda um espaco invisivel.
        r.textContent = r.textContent === texto ? texto + "\u00a0" : texto;
    }

    function menosMovimento() {
        return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }

    // scrollTo do JS nao obedece ao CSS de reduced-motion (U13).
    function rolarTopo() {
        window.scrollTo({ top: 0, behavior: menosMovimento() ? "auto" : "smooth" });
    }

    function focar(alvo) {
        if (!alvo) return;
        if (!alvo.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(alvo.tagName)) {
            alvo.setAttribute("tabindex", "-1");
        }
        try { alvo.focus({ preventScroll: true }); } catch { alvo.focus(); }
    }

    function visivel(no) {
        return Boolean(no && no.isConnected && !no.closest("[hidden]") && !no.disabled);
    }

    // h1 da tela que esta a vista (home, pacotes, pacote aberto ou grade).
    function tituloDaVista() {
        if (!el.packDetail.hidden) return el.packDetailTitle;
        if (!el.packsView.hidden) return el.packsView.querySelector("h1");
        if (!el.home.hidden) return el.home.querySelector("h1");
        if (!el.gridHead.hidden) return el.gridTitle;
        return el.search;
    }

    function loadSelection() {
        try {
            const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            return Array.isArray(raw) ? raw.filter((id) => typeof id === "string") : [];
        } catch {
            return [];
        }
    }

    function loadExtras() {
        try {
            const raw = JSON.parse(localStorage.getItem(EXTRAS_KEY) || "[]");
            return raw.map((p) => appDoIndice(p)).filter(Boolean).map((a) => [a.id, a]);
        } catch {
            return [];
        }
    }

    function loadAvulsos() {
        try {
            const raw = JSON.parse(localStorage.getItem(AVULSOS_KEY) || "[]");
            return Array.isArray(raw) ? raw.filter((id) => typeof id === "string") : [];
        } catch {
            return [];
        }
    }

    function loadOpcoes() {
        try {
            const raw = JSON.parse(localStorage.getItem(OPCOES_KEY) || "{}");
            if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
            return Object.keys(raw).slice(0, 2000)
                .map((id) => [id, normalizarOpcoes(raw[id])])
                .filter(([, o]) => !opcoesVazias(o));
        } catch {
            return [];
        }
    }

    function saveSelection() {
        // Avulso so vale enquanto o programa esta na selecao.
        [...state.avulsos].forEach((id) => { if (!state.selected.has(id)) state.avulsos.delete(id); });
        [...state.opcoes.keys()].forEach((id) => {
            if (!state.selected.has(id) || opcoesVazias(state.opcoes.get(id))) state.opcoes.delete(id);
        });
        try {
            localStorage.setItem(OPCOES_KEY, JSON.stringify(Object.fromEntries(state.opcoes)));
            localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.selected]));
            localStorage.setItem(AVULSOS_KEY, JSON.stringify([...state.avulsos]));
            localStorage.setItem(EXTRAS_KEY, JSON.stringify([...state.extras.values()]
                .filter((a) => state.selected.has(a.id))
                .map((a) => [a.id, a.name, "", a.pub, a.posicao, a.icone ? 1 : 0])));
        } catch {
            /* localStorage indisponível, ignora */
        }
    }

    // Tira da selecao o id que nao existe (app que saiu da lista, extra sem os
    // dados em winget-toolkit-extras, lixo no localStorage). Devolve se mudou.
    function podarSelecao() {
        const validos = new Set(APPS.map((a) => a.id));
        let mudou = false;
        [...state.selected].forEach((id) => {
            if (typeof id !== "string" || (!validos.has(id) && !state.extras.has(id))) {
                state.selected.delete(id);
                mudou = true;
            }
        });
        return mudou;
    }

    // Outra aba (ou a pagina de um programa) mudou a selecao, ou o navegador
    // devolveu esta pagina do cache ao voltar: o que vale e o que esta gravado.
    // Sem isso, a proxima marcacao aqui regravava a lista velha por cima.
    function recarregarSelecao(gravarPoda) {
        state.selected = new Set(loadSelection());
        state.extras = new Map(loadExtras());
        state.avulsos = new Set(loadAvulsos());
        state.opcoes = new Map(loadOpcoes());
        // Pela aba vizinha a lista chega antes dos extras (dois eventos): poda
        // so na memoria; quem gravar depois ja grava a lista completa.
        if (podarSelecao() && gravarPoda) saveSelection();
        aposMudarSelecao(false);
    }

    function systemPrefersDark() {
        return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }

    function applyTheme(theme) {
        document.documentElement.setAttribute("data-theme", theme);
        if (el.iconSun && el.iconMoon) {
            el.iconSun.classList.toggle("active", theme === "dark");
            el.iconMoon.classList.toggle("active", theme === "light");
        }
    }

    function initTheme() {
        const saved = localStorage.getItem(THEME_KEY);
        applyTheme(saved === "light" || saved === "dark" ? saved : (systemPrefersDark() ? "dark" : "light"));

        window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
            if (!localStorage.getItem(THEME_KEY)) {
                applyTheme(e.matches ? "dark" : "light");
            }
        });
    }

    function toggleTheme() {
        const current = document.documentElement.getAttribute("data-theme");
        const next = current === "dark" ? "light" : "dark";
        applyTheme(next);
        try {
            localStorage.setItem(THEME_KEY, next);
        } catch { /* ignora */ }
    }

    function renderTabs() {
        el.tabs.innerHTML = "";
        const searching = state.query.trim().length > 0;
        // "Pacotes" entra logo antes de "Todos" (ultima aba).
        const semTodos = CATEGORIES.filter((c) => c.key !== "all" && c.menu !== false);
        const todos = CATEGORIES.filter((c) => c.key === "all");
        const abas = [{ key: "home", label: "Início", icon: "home" }, ...semTodos,
                      { key: "packs", label: "Pacotes", icon: "pack" }, ...todos];
        abas.forEach((cat) => {
            // Link de verdade (o buscador segue), mas o clique navega sem recarregar.
            // Com um pacote aberto, a aba ativa e "Pacotes".
            const tipo = cat.key === "home" ? "home" : cat.key === "packs" ? "pacotes" : "categoria";
            const ativa = !searching && (state.pack ? cat.key === "packs" : cat.key === state.category);
            const btn = document.createElement("a");
            btn.className = "tab" + (ativa ? " active" : "");
            btn.href = enderecoDe(tipo, cat);
            btn.dataset.cat = cat.key;
            btn.innerHTML = `${tabIconSvg(cat.icon)}<span>${escapeHtml(cat.label)}</span>`;
            btn.addEventListener("click", (e) => {
                e.preventDefault();
                irPara(cat.key);
            });
            el.tabs.appendChild(btn);
        });
        // A aba ativa fica visivel na faixa rolavel (no celular, /pacotes/ abria
        // com "Pacotes" fora da tela). So rola a faixa, nunca a pagina.
        const ativaEl = el.tabs.querySelector(".tab.active");
        if (ativaEl && el.tabs.scrollWidth > el.tabs.clientWidth) {
            const esq = ativaEl.getBoundingClientRect().left - el.tabs.getBoundingClientRect().left + el.tabs.scrollLeft;
            const fora = esq < el.tabs.scrollLeft || esq + ativaEl.offsetWidth > el.tabs.scrollLeft + el.tabs.clientWidth;
            if (fora) el.tabs.scrollLeft = Math.max(0, esq - (el.tabs.clientWidth - ativaEl.offsetWidth) / 2);
        }
        marcarAbasCortadas();
    }

    // --- Enderecos ---------------------------------------------------------------
    // Cada categoria e pacote tem endereco proprio (/categorias/<slug>/,
    // /pacotes/<slug>/), que o deploy gera como pagina estatica
    // (scripts/paginas.js). Dentro do site a navegacao so troca o endereco
    // (history.pushState): o "voltar" do navegador volta para a tela anterior
    // em vez de sair do site, e o endereco pode ser compartilhado.
    function rotaDoEndereco(caminho) {
        const c = caminho.replace(/\/index\.html$/, "/");
        if (/^\/pacotes\/?$/.test(c)) return { category: "packs", pack: null };
        const m = c.match(/^\/(categorias|pacotes)\/([a-z0-9-]+)\/?$/);
        if (m && m[1] === "categorias") {
            const cat = CATEGORIES.find((x) => x.slug === m[2]);
            if (cat) return { category: cat.key, pack: null };
        }
        if (m && m[1] === "pacotes") {
            const p = PACKS.find((x) => x.slug === m[2]);
            if (p) return { category: "packs", pack: p.key };
        }
        return { category: "home", pack: null };
    }

    function paginaDoEstado() {
        const p = pacoteAberto();
        if (p) return ["pacote", p];
        if (state.category === "packs") return ["pacotes", null];
        const cat = CATEGORIES.find((c) => c.key === state.category);
        return cat ? ["categoria", cat] : ["home", null];
    }

    function registrarEndereco() {
        if (ignorarPopstate > 0) { depoisDoVoltar.push(registrarEndereco); return; }
        const [tipo, item] = paginaDoEstado();
        document.title = tituloDe(tipo, item);
        const url = enderecoDe(tipo, item);
        if (location.pathname !== url) {
            try { history.pushState({ interno: true }, "", url); } catch { /* file:// */ }
        }
    }

    function aplicarRota(r) {
        state.category = r.category;
        state.pack = r.pack;
        state.query = "";
        el.search.value = "";
        el.panel.hidden = true;
        document.title = tituloDe(...paginaDoEstado());
        renderTabs();
        renderVista();
        updateCount();
    }

    function marcarAbasCortadas() {
        const t = el.tabs;
        t.classList.toggle("tem-mais", t.scrollWidth - t.scrollLeft > t.clientWidth + 2);
    }

    function irPara(categoria) {
        if (!el.panel.hidden) desmarcarPainelNoHistorico();
        state.category = categoria;
        state.pack = null;
        state.query = "";
        el.search.value = "";
        el.panel.hidden = true;
        renderTabs();
        renderVista();
        updateCount();
        registrarEndereco();
        rolarTopo();
        focar(tituloDaVista());
    }

    // A home e a grade sao mutuamente exclusivas: busca ou categoria mostram a
    // grade; "Inicio" sem busca mostra os destaques.
    function renderVista() {
        fecharFaixasDoLink();
        const buscando = state.query.trim().length > 0;
        const noPacote = Boolean(state.pack) && !buscando;
        const naHome = state.category === "home" && !buscando && !noPacote;
        const nosPacotes = state.category === "packs" && !buscando && !noPacote;
        el.home.hidden = !naHome;
        el.packsView.hidden = !nosPacotes;
        el.packDetail.hidden = !noPacote;
        el.grid.hidden = naHome || nosPacotes || noPacote;
        el.gridHead.hidden = el.grid.hidden;
        if (el.grid.hidden || !buscando) blocoPacotesBusca().hidden = true;
        if (el.grid.hidden || !buscando) {
            buscaWingetVez++;
            el.wingetCompleto.hidden = true;
        }
        if (noPacote) {
            el.emptyState.hidden = true;
            renderPacoteAberto();
        } else if (naHome) {
            el.emptyState.hidden = true;
            renderHome();
        } else if (nosPacotes) {
            el.emptyState.hidden = true;
            renderPacks(el.packsViewGrid);
        } else {
            renderGrid();
        }
    }

    function appsPorId(ids) {
        // Preserva a ordem da lista curada e descarta id inexistente em vez de
        // renderizar card vazio (o CI ja barra isso, aqui e so defesa em runtime).
        const porId = new Map(APPS.map((a) => [a.id, a]));
        return ids.map((id) => porId.get(id)).filter(Boolean);
    }

    // Ordem da home: categorias em chips no topo, depois os
    // apps em destaque e por ultimo os pacotes.
    function renderHome() {
        renderDestaques();
        renderPacks();
    }

    function iconeIniciais(app) {
        const span = document.createElement("span");
        span.className = "card-icon-fallback";
        span.textContent = initials(app.name);
        return span;
    }

    function urlIconeWinget(app) {
        return ICON_WINGET_BASE + cssSafe(app.id) + ".webp" + (VERSAO === "dev" ? "" : "?v=" + VERSAO);
    }

    function criarIcone(app) {
        if (app.extra && !app.icone) return iconeIniciais(app);
        const img = document.createElement("img");
        img.src = app.extra ? urlIconeWinget(app) : urlIcone(app);
        img.alt = "";
        img.width = 96;
        img.height = 96;
        img.loading = "lazy";
        img.decoding = "async";
        ligarFallbackIcone(img, app);
        return img;
    }

    const PACK_PREVIA = 5;

    function renderPacks(alvo = el.packGrid, lista = PACKS) {
        alvo.innerHTML = "";
        lista.forEach((pack) => {
            const apps = appsPorId(pack.apps);
            const todosMarcados = apps.length > 0 && apps.every((a) => state.selected.has(a.id));
            const resto = apps.length - PACK_PREVIA;
            // Na home o card fica sob o h2 "Pacotes prontos" (h3); na aba
            // Pacotes, logo abaixo do h1 da tela (h2).
            const hN = alvo === el.packsViewGrid ? "h2" : "h3";

            const card = document.createElement("article");
            card.className = "pack-card" + (todosMarcados ? " selected" : "");
            card.dataset.pack = pack.key;
            card.title = `Abrir o pacote ${pack.label}`;
            card.innerHTML = `
                <div class="pack-head">
                    ${tabIconSvg(pack.icon)}
                    <${hN} class="pack-titulo"><a href="${enderecoDe("pacote", pack)}">${escapeHtml(pack.label)}</a></${hN}>
                </div>
                <p class="pack-desc">${escapeHtml(pack.desc)}</p>
                <ul class="pack-list"></ul>
                ${resto > 0 ? `<span class="pack-more">+${resto} mais</span>` : ""}
                <div class="pack-foot">
                    <span class="pack-count">${apps.length} programas</span>
                    <button class="btn btn-sm" type="button">${todosMarcados ? "Remover da seleção" : "Adicionar à seleção"}</button>
                </div>
            `;

            const lista = card.querySelector(".pack-list");
            apps.slice(0, PACK_PREVIA).forEach((app) => {
                const li = document.createElement("li");
                li.appendChild(criarIcone(app));
                const nome = document.createElement("span");
                nome.textContent = app.name;
                li.appendChild(nome);
                lista.appendChild(li);
            });

            card.querySelector("button").addEventListener("click", (e) => {
                e.stopPropagation();
                marcarPacote(apps, !todosMarcados, pack);
            });
            // Clicar no resto do card (ou no titulo, que e link) abre o pacote.
            card.addEventListener("click", (e) => {
                e.preventDefault();
                // Vindo da busca (bloco "Pacotes"), o termo sai: senao a
                // busca continuaria na frente do pacote aberto.
                if (state.query) {
                    state.query = "";
                    el.search.value = "";
                }
                abrirPacote(pack.key);
            });

            alvo.appendChild(card);
        });
    }

    // Remover um pacote (B7) nao tira o programa que a pessoa tambem quer por
    // outro caminho: o que esta em OUTRO pacote ainda todo marcado e o que foi
    // marcado um a um (state.avulsos). Assim, tirar "Trabalho e escritorio" nao
    // leva junto o AnyDesk do "Essencial de TI", que continua todo marcado.
    function protegidosAoRemover(pack) {
        const fica = new Set(state.avulsos);
        PACKS.forEach((outro) => {
            if (pack && outro.key === pack.key) return;
            const ids = appsPorId(outro.apps).map((a) => a.id);
            if (ids.length && ids.every((id) => state.selected.has(id))) ids.forEach((id) => fica.add(id));
        });
        return fica;
    }

    function marcarPacote(apps, marcar, pack) {
        const nome = pack ? `do pacote ${pack.label}` : "do pacote";
        if (marcar) {
            const novos = apps.filter((a) => !state.selected.has(a.id)).length;
            apps.forEach((a) => state.selected.add(a.id));
            aposMudarSelecao();
            anunciar(`${novos === 1 ? "1 programa" : `${novos} programas`} ${nome} ${novos === 1 ? "adicionado" : "adicionados"}. ${textoTotal()}`);
            return;
        }
        let fica = protegidosAoRemover(pack);
        // Tudo protegido (ex.: todos marcados um a um): o pedido explicito vale e
        // o pacote sai inteiro, senao o botao "Remover" nao faria nada.
        if (apps.every((a) => !state.selected.has(a.id) || fica.has(a.id))) fica = new Set();
        let saiu = 0, ficou = 0;
        apps.forEach((a) => {
            if (!state.selected.has(a.id)) return;
            if (fica.has(a.id)) { ficou++; return; }
            state.selected.delete(a.id);
            saiu++;
        });
        aposMudarSelecao();
        anunciar(`${saiu === 1 ? "1 programa" : `${saiu} programas`} ${nome} ${saiu === 1 ? "removido" : "removidos"}.` +
            (ficou ? ` ${ficou === 1 ? "1 ficou" : `${ficou} ficaram`} porque também ${ficou === 1 ? "está" : "estão"} em outro pacote marcado ou ${ficou === 1 ? "foi marcado" : "foram marcados"} um a um.` : "") +
            ` ${textoTotal()}`);
    }

    function textoTotal() {
        const n = appsSelecionados().length;
        return n === 0 ? "Nenhum selecionado." : n === 1 ? "1 selecionado." : `${n} selecionados.`;
    }

    // --- Pagina do pacote ---------------------------------------------------
    // Cabecalho (titulo, descricao, selos, Instalar e Adicionar a selecao) e
    // os apps do pacote em grade de 4 colunas; cada card pode ser desmarcado.
    function pacoteAberto() {
        return PACKS.find((p) => p.key === state.pack) || null;
    }

    function abrirPacote(chave) {
        if (!el.panel.hidden) desmarcarPainelNoHistorico();
        state.pack = chave;
        el.panel.hidden = true;
        renderTabs();
        renderVista();
        updateCount();
        registrarEndereco();
        rolarTopo();
        focar(el.packDetailTitle);
    }

    // "Voltar": se o pacote foi aberto de dentro do site, volta no historico
    // (o navegador restaura a tela anterior pelo popstate); se a pessoa chegou
    // direto no endereco do pacote, vai para a lista de pacotes.
    function fecharPacote() {
        // O history.back() de fechar o painel ainda nao chegou: espera por ele,
        // senao os dois voltar se atropelam.
        if (ignorarPopstate > 0) { depoisDoVoltar.push(fecharPacote); return; }
        if (history.state && history.state.interno) {
            history.back();
            return;
        }
        state.pack = null;
        state.category = "packs";
        renderTabs();
        renderVista();
        registrarEndereco();
        rolarTopo();
        focar(tituloDaVista());
    }

    function renderPacoteAberto() {
        const pack = pacoteAberto();
        if (!pack) {
            state.pack = null;
            renderVista();
            return;
        }
        const apps = appsPorId(pack.apps);
        el.packDetailTitle.textContent = pack.label;
        el.packDetailDesc.textContent = pack.desc;
        el.packDetailGrid.innerHTML = "";
        apps.forEach((app) => el.packDetailGrid.appendChild(criarCardPacote(app)));
        atualizarCabecalhoPacote();
    }

    function atualizarCabecalhoPacote() {
        const pack = pacoteAberto();
        if (!pack) return;
        const apps = appsPorId(pack.apps);
        const marcados = apps.filter((a) => state.selected.has(a.id)).length;
        const selos = [`${apps.length} programas`];
        if (marcados > 0 && marcados < apps.length) selos.push(`${marcados} na seleção`);
        if (marcados === apps.length) selos.push("Todos na seleção");
        el.packDetailBadges.innerHTML = selos
            .map((t) => `<span class="pack-badge">${escapeHtml(t)}</span>`).join("");
        el.packAdicionarBtn.textContent = marcados === apps.length ? "Remover da seleção" : "Adicionar à seleção";
    }

    // Card da pagina do pacote: icone e nome na mesma linha, descricao e, no
    // rodape, fabricante e ID do winget.
    function criarCardPacote(app) {
        const card = document.createElement("div");
        card.className = "card pack-app";
        card.dataset.appId = app.id;
        card.innerHTML = `
            <span class="pack-app-top">
                <span class="card-icon" aria-hidden="true"></span>
                <a class="card-name" href="${enderecoDe("app", app)}">${escapeHtml(app.name)}</a>
            </span>
            <span class="card-desc">${escapeHtml(app.desc)}</span>
            <span class="pack-app-meta">
                <span>${escapeHtml(fabricante(app))}</span>
                <code>${escapeHtml(app.id)}</code>
            </span>
            ${botaoSelecao(app)}
        `;
        card.querySelector(".card-icon").appendChild(criarIcone(app));
        ligarSelecao(card, app);
        return card;
    }

    // Fabricante real (campo pub, conferido com "winget show" na VM de teste).
    // Sem ele, o primeiro pedaco do ID ("Google.Chrome" -> "Google").
    function fabricante(app) {
        if (app.pub) return app.pub;
        return app.id.includes(".") ? app.id.split(".")[0] : "";
    }

    // Card compacto dos destaques: icone, nome e
    // fabricante, com o botao redondo de selecao no canto.
    function criarCardMini(app) {
        const card = document.createElement("div");
        card.className = "card-mini";
        card.dataset.appId = app.id;
        card.title = app.desc;
        card.innerHTML = `
            <span class="card-icon card-mini-icon" aria-hidden="true"></span>
            <span class="card-mini-body">
                <span class="card-mini-name">${escapeHtml(app.name)}</span>
                <span class="card-mini-pub">${escapeHtml(fabricante(app))}</span>
            </span>
            ${botaoSelecao(app)}
        `;
        card.querySelector(".card-mini-icon").appendChild(criarIcone(app));
        ligarSelecao(card, app);
        return card;
    }

    // --- Selecao --------------------------------------------------------------
    // Botao redondo no canto do card: vazio (so o aro) quando livre, cheio com
    // um check quando marcado; o card ganha borda na cor de destaque. Clicar em
    // qualquer ponto do card tambem marca; so o nome do app (link) leva para a
    // pagina de detalhes dele.
    function botaoSelecao(app) {
        return `<button type="button" class="sel-check" aria-pressed="false"
                    aria-label="Selecionar ${escapeHtml(app.name)}">${CHECK_SVG}</button>`;
    }

    // alvo: o que o clique marca. No card de um CONHECIDO (duplica ou falha ao
    // lado de um curado) e o curado; se o pacote em si estiver na selecao (de
    // uma selecao antiga), o clique tambem o tira.
    function ligarSelecao(card, app, alvo = app) {
        aplicarEstadoCard(card, state.selected.has(alvo.id));
        card.addEventListener("click", (e) => {
            if (e.target.closest("a")) return;
            if (alvo.id !== app.id && state.selected.has(app.id)) {
                alternarApp(app.id, false);
                alternarApp(alvo.id, true);
                return;
            }
            alternarApp(alvo.id);
        });
    }

    function aplicarEstadoCard(card, marcado) {
        card.classList.toggle("selected", marcado);
        const btn = card.querySelector(".sel-check");
        if (!btn) return;
        btn.setAttribute("aria-pressed", String(marcado));
        const nome = btn.getAttribute("aria-label").replace(/^(Selecionar|Remover) /, "");
        btn.setAttribute("aria-label", (marcado ? "Remover " : "Selecionar ") + nome);
    }

    // Ponto unico de mudanca de selecao: atualiza o estado, persiste e
    // sincroniza todo lugar onde o app aparece (grade, destaques, pacotes,
    // barra, bandeja e a tela de instalacao).
    function alternarApp(id, marcar) {
        const vai = typeof marcar === "boolean" ? marcar : !state.selected.has(id);
        const app = APPS.find((a) => a.id === id) || state.extras.get(id) || vistosNoWinget.get(id);
        if (vai) state.selected.add(id);
        else state.selected.delete(id);
        if (vai) state.avulsos.add(id);
        else state.avulsos.delete(id);
        if (vai && vistosNoWinget.has(id)) state.extras.set(id, vistosNoWinget.get(id));
        if (!vai) state.extras.delete(id);
        aposMudarSelecao();
        anunciar(`${app ? app.name : id} ${vai ? "adicionado" : "removido"}. ${textoTotal()}`);
    }

    function aposMudarSelecao(salvar = true) {
        if (salvar) saveSelection();
        // Outra mudanca depois de "Limpar": o desfazer ficaria velho.
        if (!mudandoPeloDesfazer) esconderDesfazer();
        esconderPosDownload();
        document.querySelectorAll("[data-app-id]").forEach((c) => {
            aplicarEstadoCard(c, state.selected.has(c.dataset.appId));
        });
        if (!el.home.hidden) renderPacks();
        if (!el.packsView.hidden) renderPacks(el.packsViewGrid);
        if (blocoPacotes && !blocoPacotes.hidden) renderPacks(blocoPacotes.querySelector(".pack-grid"), pacotesDaBusca(state.query));
        if (!el.packDetail.hidden) atualizarCabecalhoPacote();
        updateCount();
        if (!el.panel.hidden) preencherPainel();
    }

    function renderDestaques() {
        el.destaqueGrid.innerHTML = "";
        appsPorId(DESTAQUES).forEach((app) => {
            el.destaqueGrid.appendChild(criarCardMini(app));
        });
    }

    function initials(name) {
        return name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0].toUpperCase())
            .join("");
    }

    // --- Busca ---------------------------------------------------------------
    // Sem acento e sem caixa ("contabil" acha "Contábil"), como o slugDoApp.
    function normalizar(s) {
        return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    }

    // Sem espaco nem pontuacao: "7zip" acha "7-Zip", "vs code" acha "vscode".
    function compactar(s) {
        return s.replace(/[^a-z0-9]+/g, "");
    }

    // Algum trecho (palavra) do texto comeca com o termo: "studio" acha "OBS Studio".
    function comecaPalavra(texto, q) {
        if (texto.startsWith(q)) return true;
        let i = texto.indexOf(q);
        while (i > 0) {
            if (!/[a-z0-9]/.test(texto[i - 1])) return true;
            i = texto.indexOf(q, i + 1);
        }
        return false;
    }

    // Texto pesquisavel de cada app curado, montado uma vez: nome e apelidos
    // pesam mais; ID, fabricante, categoria e descricao so contam como "contem".
    let camposCurados = null;
    function camposDeBusca() {
        if (!camposCurados) {
            const rotulo = new Map(CATEGORIES.map((c) => [c.key, c]));
            camposCurados = APPS.map((app) => {
                const cat = rotulo.get(app.category);
                const nomes = [app.name, ...(app.apelidos || [])].map(normalizar);
                return {
                    app,
                    nomes,
                    compactos: nomes.map(compactar),
                    id: normalizar(app.id),
                    segs: segmentosDoId(app.id),
                    outros: [app.pub, app.desc].filter(Boolean).map(normalizar),
                    // Categoria pesa menos que fabricante/descricao: em "jogos", o Steam
                    // ("Plataforma de jogos") vem antes do VLC (so da categoria Midia & Jogos).
                    cats: [cat && cat.label, cat && cat.slug].filter(Boolean).map(normalizar),
                };
            });
        }
        return camposCurados;
    }

    // Trechos do ID: separados por . - _ e por CamelCase ("Telegram.TelegramDesktop"
    // -> telegram, telegram, desktop; "GoLang.Go" -> go, lang, go). Um termo no
    // meio de um trecho ("amd" em TelegramDesktop) nao conta como achado.
    function segmentosDoId(id) {
        return normalizar(String(id || "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2"))
            .split(/[^a-z0-9]+/).filter(Boolean);
    }

    // Alguma palavra do texto e exatamente o termo ("go" em "go lang", nao em "google").
    function temPalavra(texto, q) {
        return texto.split(/[^a-z0-9]+/).includes(q);
    }

    // Nota de relevancia (menor = melhor): 0 nome/apelido/ID igual ao termo,
    // 0.5 palavra inteira do nome/apelido ou trecho inteiro do ID, 1 nome/apelido
    // comeca com ele (ou uma palavra dele) ou trecho do ID comeca com ele,
    // 2 nome/apelido contem, 3 palavra de fabricante/descricao comeca com ele,
    // 3.5 palavra da categoria comeca com ele. null = nao casa (termo so no meio do ID ou de uma palavra da descricao).
    function notaCurado(c, q) {
        const qc = compactar(q);
        if (c.nomes.includes(q) || c.id === q || (qc && c.compactos.includes(qc))) return 0;
        if (c.nomes.some((n) => temPalavra(n, q)) || c.segs.includes(q)) return 0.5;
        if (c.nomes.some((n) => comecaPalavra(n, q)) || (qc && c.compactos.some((n) => n.startsWith(qc))) ||
            c.segs.some((g) => g.startsWith(q))) return 1;
        if (c.nomes.some((n) => n.includes(q))) return 2;
        if (c.outros.some((t) => comecaPalavra(t, q))) return 3;
        if (c.cats.some((t) => comecaPalavra(t, q))) return 3.5;
        return null;
    }

    function buscarCurados(termo) {
        const q = normalizar(termo);
        if (!q) return [];
        const achados = [];
        camposDeBusca().forEach((c, i) => {
            const nota = notaCurado(c, q);
            if (nota !== null) achados.push([nota, i, c.app]);
        });
        // No empate, a ordem do catalogo (estavel).
        achados.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        return achados.map((x) => x[2]);
    }

    // Pacotes que casam com o termo (nome, slug ou sinonimos de apps.js), sem
    // acento e sem caixa: igual vale sempre; com 3+ letras, comeco de palavra.
    function pacotesDaBusca(termo) {
        const q = normalizar(termo);
        if (q.length < 2) return [];
        return PACKS.filter((p) => {
            const textos = [p.label, p.slug.replace(/-/g, " "), ...(p.sinonimos || [])].map(normalizar);
            return textos.some((t) => t === q || (q.length >= 3 && comecaPalavra(t, q)));
        });
    }

    // Bloco "Pacotes" no topo dos resultados (criado aqui: o index.html nao muda).
    let blocoPacotes = null;
    function blocoPacotesBusca() {
        if (!blocoPacotes) {
            blocoPacotes = document.createElement("section");
            blocoPacotes.className = "busca-pacotes";
            blocoPacotes.id = "buscaPacotes";
            blocoPacotes.hidden = true;
            blocoPacotes.setAttribute("aria-labelledby", "buscaPacotesTitulo");
            blocoPacotes.innerHTML = `<h2 id="buscaPacotesTitulo" class="busca-pacotes-titulo">Pacotes</h2><div class="pack-grid"></div>`;
            el.gridHead.parentNode.insertBefore(blocoPacotes, el.gridHead);
        }
        return blocoPacotes;
    }

    // Busca: varre o catalogo (cada app uma vez, mesmo os que tambem estao na
    // aba Essencial), do mais relevante ao menos. Sem busca: os apps da aba, na ordem dela.
    function appsVisiveis() {
        if (state.query.trim()) return buscarCurados(state.query);
        return appsDaCategoria(state.category);
    }

    // Icone que nao carregar vira as iniciais do app, sem quebrar o card.
    function ligarFallbackIcone(img, app) {
        img.addEventListener("error", function aoFalhar() {
            img.removeEventListener("error", aoFalhar);
            const fallback = document.createElement("span");
            fallback.className = "card-icon-fallback";
            fallback.textContent = initials(app.name);
            img.replaceWith(fallback);
        });
    }

    // Card da grade (categoria/busca): mesmo controle de selecao dos destaques.
    function criarCardApp(app) {
        if (app.extra) return criarCardExtra(app);
        const card = document.createElement("div");
        card.className = "card";
        card.dataset.appId = app.id;

        card.innerHTML = `
            <span class="card-icon" aria-hidden="true">
                <img src="${urlIcone(app)}" alt="" width="96" height="96" loading="lazy" decoding="async" />
            </span>
            <span class="card-body">
                <a class="card-name" href="${enderecoDe("app", app)}">${escapeHtml(app.name)}</a>
                <span class="card-pub">${escapeHtml(fabricante(app))}</span>
                <span class="card-desc" title="${escapeHtml(app.desc)}">${escapeHtml(app.desc)}</span>
            </span>
            ${botaoSelecao(app)}
        `;

        ligarFallbackIcone(card.querySelector(".card-icon img"), app);
        ligarSelecao(card, app);
        return card;
    }

    // --- Catalogo completo do winget -----------------------------------------
    // Busca alem da lista testada: o indice tem todo pacote da fonte "winget"
    // (id, nome e apelido; sem versao: o winget instala a mais recente). Card sem pagina propria, com as iniciais no
    // lugar do icone.
    const vistosNoWinget = new Map(); // id -> app, de toda busca feita na sessao
    let indicePromessa = null;
    let indiceCarregado = false;
    let buscaWingetVez = 0;

    function appDoIndice(p) {
        if (!Array.isArray(p) || typeof p[0] !== "string" || !ID_WINGET.test(p[0])) return null;
        const nome = String(p[1] || p[0]).replace(TEXTO_PERIGOSO, "").slice(0, 120) || p[0];
        // [id, nome, apelido, fabricante, posicao, icone]
        const pub = String(p[3] || "").replace(TEXTO_PERIGOSO, "").slice(0, 60);
        const apelido = normalizar(p[2]);
        return {
            id: p[0], name: nome, extra: true, pub,
            desc: "No catálogo do winget",
            apelido,
            posicao: Number(p[4]) > 0 ? Number(p[4]) : 0, // 1 = mais usado
            icone: p[5] === 1,
            // Texto da busca ja sem acento e em minusculas (feito uma vez ao carregar).
            _nome: normalizar(nome),
            _id: normalizar(p[0]),
            _segs: segmentosDoId(p[0]),
        };
    }

    // O indice (~1 MB) e gerado no build e servido pela CDN. Logo depois de uma
    // publicacao, ou numa rede ruim, a primeira tentativa pode falhar (HTTP 5xx, HTML
    // no lugar do JSON, resposta cortada, timeout). Por isso: ate 3 tentativas, a
    // segunda sem o ?v= (que pode ainda nao existir na borda) e a resposta so vale
    // se tiver a lista de pacotes. Falhou de vez: a tela avisa e oferece tentar de novo.
    const INDICE_TENTATIVAS = 3;
    const INDICE_TIMEOUT_MS = 20000;
    const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

    async function baixarIndice(url) {
        const ctl = typeof AbortController === "function" ? new AbortController() : null;
        const timer = ctl ? setTimeout(() => ctl.abort(), INDICE_TIMEOUT_MS) : null;
        try {
            const r = await fetch(url, ctl ? { signal: ctl.signal } : undefined);
            if (!r.ok) throw new Error("HTTP " + r.status);
            const j = await r.json();
            if (!j || !Array.isArray(j.pacotes) || j.pacotes.length === 0) throw new Error("indice vazio ou fora do formato");
            return j;
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    function carregarIndice() {
        if (!indicePromessa) {
            const comVersao = INDICE_URL + (VERSAO === "dev" ? "" : "?v=" + VERSAO);
            indicePromessa = (async () => {
                let ultimo;
                for (let i = 0; i < INDICE_TENTATIVAS; i++) {
                    try {
                        return await baixarIndice(i === 1 ? INDICE_URL : comVersao);
                    } catch (err) {
                        ultimo = err;
                        if (i < INDICE_TENTATIVAS - 1) await esperar(700 * (i + 1));
                    }
                }
                throw ultimo;
            })()
                .then((j) => {
                    indiceCarregado = true;
                    // Versao mais nova de cada pacote (sugestao do campo Versao); lista paralela a "pacotes".
                    if (Array.isArray(j.versoes)) {
                        j.pacotes.forEach((p, i) => {
                            if (Array.isArray(p) && typeof p[0] === "string" && versaoValida(j.versoes[i])) {
                                versoesDoIndice.set(p[0].toLowerCase(), j.versoes[i]);
                            }
                        });
                    }
                    const curados = new Set(APPS.map((a) => a.id.toLowerCase()));
                    return (j.pacotes || []).map(appDoIndice)
                        .filter((a) => a && !curados.has(a.id.toLowerCase()));
                })
                .catch((err) => {
                    indicePromessa = null; // tenta de novo na proxima busca
                    throw err;
                });
        }
        return indicePromessa;
    }

    // Nome ou apelido igual ao termo primeiro, depois quem comeca com ele.
    function buscarNoIndice(indice, termo) {
        const q = normalizar(termo);
        // Termo com acento ("café") e palavra inteira: so vale nome/apelido que
        // comeca com ele ou com uma palavra dele, nao o "contem" ("McAfee").
        const comAcento = q !== String(termo || "").toLowerCase().trim();
        const achados = [];
        for (const a of indice) {
            const nome = a._nome;
            const id = a._id;
            let nota;
            if (nome === q || a.apelido === q || id === q) nota = 0;
            // palavra inteira do nome ou trecho inteiro do ID ("go" -> GoLang.Go)
            else if (temPalavra(nome, q) || a._segs.includes(q)) nota = 0.5;
            // trecho do ID: . - _ e CamelCase ("amd" nao casa com TelegramDesktop)
            else if (nome.startsWith(q) || a.apelido.startsWith(q) || a._segs.some((p) => p.startsWith(q))) nota = 1;
            else if (comAcento && (comecaPalavra(nome, q) || comecaPalavra(a.apelido, q))) nota = 2;
            // no ID so vale comeco de trecho ("steam" nao acha "WeasisTeam")
            else if (!comAcento && (nome.includes(q) || a.apelido.includes(q))) nota = 2;
            else continue;
            achados.push([nota, a]);
        }
        // Os mais usados (principais) sobem na nota: igual ou comeco passa na
        // frente de qualquer outro; so "contem" sobe meio degrau. No empate, a
        // posicao deles e depois o nome mais curto.
        const pos = (a) => a.posicao || Infinity;
        const nota = (x) => x[0] - (x[1].posicao ? (x[0] <= 1 ? 1.5 : 0.5) : 0);
        achados.sort((x, y) => nota(x) - nota(y) || pos(x[1]) - pos(y[1]) || x[1].name.length - y[1].name.length);
        // Variante so de idioma (Mozilla.Firefox.ko, ...ESR.de) vira um card so,
        // o da familia: sem isso as 30 vagas iam para Mozilla.Firefox.<idioma> e
        // ESR, Developer Edition e Nightly sumiam (as variantes tem o mesmo apelido
        // "firefox"). Quem digita o ID exato ainda acha a variante.
        const sufixo = typeof SUFIXO_IDIOMA !== "undefined" ? SUFIXO_IDIOMA : /^[a-z]{2,3}(-[A-Za-z]{2,})?$/;
        const achadosIds = new Set(achados.map((x) => x[1]._id));
        const baseDe = (a) => {
            const corte = a.id.lastIndexOf(".");
            return corte > 0 && sufixo.test(a.id.slice(corte + 1)) ? a._id.slice(0, corte) : null;
        };
        const unicos = achados.filter((x) => {
            const base = x[1]._id !== q && baseDe(x[1]);
            return !(base && achadosIds.has(base));
        });
        return { total: unicos.length, apps: unicos.slice(0, BUSCA_WINGET_MAX).map((x) => x[1]) };
    }

    // Pacote do catalogo completo com pagina propria (/winget/<id>/): o build
    // (scripts/paginas.js) gera pagina para todo principal com icone fora da
    // lista testada, que e exatamente a marca "icone" da linha do indice.
    function enderecoWinget(app) {
        return app.extra && app.icone ? `/winget/${app.id.toLowerCase()}/` : null;
    }

    function criarCardExtra(app) {
        const card = document.createElement("div");
        card.className = "card card-extra";
        card.dataset.appId = app.id;
        card.dataset.pacote = app.id;
        const pagina = enderecoWinget(app);
        // So o nome e link (como nos curados); o resto do card marca o programa.
        const nome = pagina
            ? `<a class="card-name" href="${escapeHtml(pagina)}">${escapeHtml(app.name)}</a>`
            : `<span class="card-name">${escapeHtml(app.name)}</span>`;
        // Duplica ou falha ao lado de um curado (CONHECIDOS em apps.js): no
        // lugar da descricao, o caminho para a versao testada. Clique simples
        // marca a testada (e desmarca este); Ctrl/meio abre a pagina dela.
        const conhecido = typeof conhecidoDe === "function" ? conhecidoDe(app.id) : null;
        const desc = conhecido
            ? `<span class="card-desc card-conhecido" title="${escapeHtml(conhecido.motivo)}">Use a versão testada: <a class="link-forte" href="${escapeHtml(enderecoDe("app", conhecido.testado))}" data-usar-testada="${escapeHtml(conhecido.testado.id)}" aria-label="Marcar ${escapeHtml(conhecido.testado.name)} da lista testada no lugar deste pacote">${escapeHtml(conhecido.testado.name)}</a></span>`
            : `<span class="card-desc">${escapeHtml(app.desc)}</span>`;
        card.innerHTML = `
            <span class="card-icon" aria-hidden="true"></span>
            <span class="card-body">
                ${nome}
                <span class="card-pub" title="${escapeHtml(app.id)}">${app.pub ? escapeHtml(app.pub) + " · " : ""}<code>${escapeHtml(app.id)}</code></span>
                ${desc}
            </span>
            ${botaoSelecao(conhecido ? conhecido.testado : app)}
        `;
        card.querySelector(".card-icon").appendChild(criarIcone(app));
        if (conhecido) {
            // O card (e o circulo) marca o curado, como o link: o estado
            // mostrado e o dele. data-pacote guarda o ID do winget.
            card.dataset.appId = conhecido.testado.id;
            card.querySelector(".sel-check").setAttribute("aria-label",
                `Selecionar ${conhecido.testado.name} da lista testada (no lugar de ${app.id})`);
            card.classList.add("card-extra-conhecido");
            card.querySelector("[data-usar-testada]").addEventListener("click", (e) => {
                if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                if (state.selected.has(app.id)) alternarApp(app.id, false);
                alternarApp(conhecido.testado.id, true);
            });
        }
        ligarSelecao(card, app, conhecido ? conhecido.testado : app);
        return card;
    }

    function mostrarStatusWinget(texto, comRetry) {
        el.wingetStatusTexto.textContent = texto;
        el.wingetRetry.hidden = !comRetry;
        el.wingetStatus.hidden = false;
        el.wingetCompleto.hidden = false;
    }

    function limparStatusWinget() {
        el.wingetStatus.hidden = true;
        el.wingetRetry.hidden = true;
    }

    // A busca no catalogo completo (~17 mil pacotes, mais 30 cards) espera a
    // pessoa parar de digitar; os curados aparecem na hora.
    const BUSCA_WINGET_ESPERA_MS = 120;
    let buscaWingetTimer = null;

    function agendarBuscaWinget(termo, curadosAchados) {
        const vez = ++buscaWingetVez;
        clearTimeout(buscaWingetTimer);
        if (termo.length < 2) {
            el.wingetGrid.innerHTML = "";
            el.wingetCompleto.hidden = true;
            return;
        }
        buscaWingetTimer = setTimeout(() => {
            if (vez === buscaWingetVez) renderBuscaWinget(termo, curadosAchados);
        }, BUSCA_WINGET_ESPERA_MS);
    }

    async function renderBuscaWinget(termo, curadosAchados) {
        const vez = ++buscaWingetVez;
        el.wingetGrid.innerHTML = "";
        el.wingetCompleto.hidden = true;
        if (termo.length < 2) return;
        let res;
        if (!indiceCarregado) {
            // O indice ainda esta vindo: diz isso em vez de parecer que nao ha resultado.
            mostrarStatusWinget("Carregando o catálogo completo do winget...", false);
            el.emptyState.hidden = true;
        }
        try {
            res = buscarNoIndice(await carregarIndice(), termo);
        } catch (err) {
            console.warn("indice do winget indisponivel:", err);
            if (vez === buscaWingetVez) {
                mostrarStatusWinget("Não consegui carregar o catálogo completo do winget. Os programas da lista continuam funcionando.", true);
                el.emptyState.hidden = true;
                agendarAnuncioBusca();
            }
            return;
        }
        if (vez !== buscaWingetVez) return;
        limparStatusWinget();
        agendarAnuncioBusca();
        if (res.total === 0) {
            el.wingetCompleto.hidden = true;
            if (!curadosAchados) el.emptyState.hidden = false;
            return;
        }
        res.apps.forEach((a) => {
            vistosNoWinget.set(a.id, a);
            el.wingetGrid.appendChild(criarCardExtra(a));
        });
        el.wingetCompleto.hidden = false;
        if (!curadosAchados) el.emptyState.hidden = true;
    }

    let gradeAtual = null; // ids da grade montada, para nao refazer a mesma

    function renderGrid() {
        const filtered = appsVisiveis();
        const termo = state.query.trim();
        const pacotes = termo ? pacotesDaBusca(termo) : [];
        const bloco = blocoPacotesBusca();
        bloco.hidden = pacotes.length === 0;
        if (pacotes.length) renderPacks(bloco.querySelector(".pack-grid"), pacotes);
        // Com termo de 2+ letras o catalogo completo ainda vai responder: o
        // "Nada encontrado" so aparece se ele tambem nao achar nada.
        el.emptyState.hidden = filtered.length !== 0 || pacotes.length !== 0 || termo.length >= 2;
        el.emptyMsg.textContent = termo ? `Nada encontrado para “${termo}”.` : "Nada encontrado.";
        // Titulo da grade (o h1 visivel desta tela): busca ou categoria.
        const cat = CATEGORIES.find((c) => c.key === state.category);
        el.gridTitle.textContent = termo ? `Resultados para “${termo}”`
            : (cat && cat.key !== "all" ? cat.label : "Todos os programas");
        el.gridSub.textContent = filtered.length === 1 ? "1 programa" : `${filtered.length} programas`;
        el.gridHead.hidden = filtered.length === 0;
        // Mesma lista da tecla anterior ("visual" -> "visual s"): os cards ficam
        // (a marcacao deles ja e mantida por aposMudarSelecao).
        const chave = filtered.map((a) => a.id).join("\n");
        if (chave !== gradeAtual || el.grid.children.length !== filtered.length) {
            el.grid.innerHTML = "";
            filtered.forEach((app) => el.grid.appendChild(criarCardApp(app)));
            gradeAtual = chave;
        }
        agendarBuscaWinget(termo, filtered.length > 0);
        if (termo) agendarAnuncioBusca();
    }

    // "14 programas encontrados" (U03), meio segundo depois da ultima tecla
    // ou da resposta do catalogo completo, para nao falar a cada letra.
    let anuncioBuscaTimer = null;
    function agendarAnuncioBusca() {
        clearTimeout(anuncioBuscaTimer);
        anuncioBuscaTimer = setTimeout(() => {
            const termo = state.query.trim();
            if (!termo || el.grid.hidden) return;
            if (!el.wingetStatus.hidden) {
                // Ainda carregando o catalogo completo: o anuncio vem quando ele responder.
                if (el.wingetRetry.hidden) return;
                anunciar(el.wingetStatusTexto.textContent);
                return;
            }
            const n = el.grid.querySelectorAll(".card").length +
                (el.wingetCompleto.hidden ? 0 : el.wingetGrid.querySelectorAll(".card").length);
            anunciar(n === 0 ? `Nada encontrado para ${termo}.` : n === 1 ? "1 programa encontrado." : `${n} programas encontrados.`);
        }, 500);
    }

    function cssSafe(str) {
        return str.replace(/[^a-zA-Z0-9]/g, "-");
    }

    // Os cards sao montados com innerHTML, entao qualquer texto vindo do
    // catalogo precisa ser neutralizado antes de virar marcacao. Sem isso, um
    // nome como <img src=x onerror=...> executaria script na pagina publicada.
    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    // Barra fixa no rodape da tela: sempre a vista para o proximo passo ficar
    // claro; some na tela de instalacao (la ja estao a lista e o "Limpar tudo").
    // Sem nada marcado mostra a dica no lugar da contagem.
    function updateCount() {
        // Conta so o que existe (curado ou do catalogo completo com dados): um
        // id que nao existe mais nao pode habilitar um instalador vazio.
        const n = appsSelecionados().length;
        el.count.textContent = String(n);
        el.countLabel.textContent = n === 1 ? "selecionado" : "selecionados";
        el.actionBar.hidden = !el.panel.hidden;
        el.actionDica.hidden = n > 0;
        el.actionCount.hidden = n === 0;
        el.clearSelBtn.hidden = n === 0;
        document.body.classList.toggle("com-barra", !el.actionBar.hidden);
        el.generateBtn.disabled = n === 0;
        // M02: o botao diz quantos vao no instalador; vazio, a dica diz o que fazer.
        el.generateBtn.textContent = n > 0 ? `Gerar instalador (${n})` : "Gerar instalador";
        el.actionDica.textContent = `${toque() ? "Toque" : "Clique"} nos programas que você quer. Depois, gere o instalador.`;
        el.clearSelBtn.disabled = n === 0;
        el.clearBtn.disabled = n === 0;
    }

    function toque() {
        return Boolean(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    }

    function appsSelecionados() {
        // Ordem do catalogo, para a lista nao "pular" a cada clique; os do
        // catalogo completo do winget vem depois, na ordem em que foram marcados.
        return APPS.filter((a) => state.selected.has(a.id))
            .concat([...state.extras.values()].filter((a) => state.selected.has(a.id)));
    }

    // O .exe e o link da selecao usam os codigos "n" da lista testada: os do
    // catalogo completo ficam de fora deles.
    function appsTestados() {
        return appsSelecionados().filter((a) => !a.extra);
    }

    // Flags comuns aos scripts e ao comando. --accept-package-agreements: sem
    // ele, pacotes com termo proprio (os da Microsoft Store, por ex.) param num
    // prompt "[Y] Yes [N] No". Quem escolheu o app no site ja decidiu instala-lo.
    function flagsWinget() {
        const flags = ["-e", "--accept-source-agreements", "--accept-package-agreements",
                       "--disable-interactivity"];
        if (el.silentToggle.checked) flags.push("--silent");
        return flags;
    }

    function atualizando() {
        return state.modo === "atualizar";
    }

    // Opcoes do programa que valem AGORA: so no modo Instalar e so se nao estao
    // vazias. Sempre normalizadas (campo invalido some).
    function opcoesAtivas(app) {
        if (atualizando() || !app || !state.opcoes) return null;
        const o = state.opcoes.get(app.id);
        return o && !opcoesVazias(o) ? normalizarOpcoes(o) : null;
    }

    function algumaOpcaoAtiva(apps) {
        return apps.some((a) => opcoesAtivas(a));
    }

    const TAREFA_AGENDADA = "WinGetToolkit-Atualizar";

    function agendar() {
        return atualizando() && Boolean(el.agendarToggle && el.agendarToggle.checked);
    }

    // Rotina da tarefa agendada (modo Atualizar + "Repetir toda semana"):
    // roda sem janela, sem perguntas, e grava um log por execucao.
    function rotinaAgendada(chosen) {
        const flags = flagsWinget().filter((f) => f !== "-e").join(" ");
        const r = [];
        r.push("$log = Join-Path $env:ProgramData 'WinGetToolkit\\atualizacao.log'");
        // Tudo em UTF-8: no PowerShell 5.1, ">>" grava UTF-16 e Add-Content
        // grava ANSI, e o log misturaria as duas codificacoes.
        r.push("function Anotar($t) { $t | Out-File -FilePath $log -Append -Encoding utf8 }");
        // O winget escreve em UTF-8; sem console (tarefa agendada) o PowerShell
        // 5.1 le em ANSI e o log saia com "VersÃ£o" (conferido na VM 103).
        r.push("[Console]::OutputEncoding = [System.Text.Encoding]::UTF8");
        r.push("Anotar (\"`n==== \" + (Get-Date -Format 'yyyy-MM-dd HH:mm') + \" ====\")");
        chosen.forEach((app) => {
            const loc = app.locale ? ` --locale ${psLiteral(app.locale)}` : "";
            const fonte = app.source === "msstore" ? "msstore" : "winget";
            r.push(`Anotar (winget upgrade --id ${psLiteral(app.id)} --source ${fonte} -e ${flags}${loc} 2>&1 | Out-String)`);
            r.push(`Anotar (${psLiteral(app.name + ": codigo ")} + $LASTEXITCODE)`);
        });
        return r;
    }

    function buildScript() {
        const chosen = appsGeraveis();
        const verbo = atualizando() ? "upgrade" : "install";
        const comOpcoes = algumaOpcaoAtiva(chosen);
        // Sem opcoes, a linha do winget e a de sempre. Com opcoes, as flags de
        // modo (@modo) e o resto (@extra, @escopo) vem por programa.
        const flagsStr = comOpcoes
            ? flagsWinget().filter((f) => f !== "--disable-interactivity" && f !== "--silent").join(" ") + " @modo"
            : flagsWinget().join(" ");
        const sufixoOpc = comOpcoes ? " @extra @escopo" : "";

        const now = new Date();
        const stamp = now.toLocaleString("pt-BR");

        const lines = [];
        lines.push("<#");
        lines.push("  Script gerado automaticamente pelo WinGet Toolkit");
        lines.push(`  Gerado em: ${stamp}`);
        lines.push(`  ${atualizando() ? "Atualizacao" : "Instalacao"} de ${chosen.length} programa(s)`);
        if (agendar()) lines.push("  Tambem agenda a mesma atualizacao toda semana (domingo, 12h).");
        lines.push("  Este script pede elevacao de Administrador sozinho, se precisar.");
        lines.push("  Para rodar o arquivo .ps1: botao direito > Executar com o PowerShell");
        lines.push("  (ou: powershell -ExecutionPolicy Bypass -File .\\win-auto.ps1).");
        lines.push("#>");
        lines.push("");
        lines.push("$payload = {");
        lines.push('    $ErrorActionPreference = "Continue"');
        lines.push("");
        lines.push("    $apps = @(");
        chosen.forEach((app) => {
            const source = app.source === "msstore" ? "msstore" : "winget";
            // Locale: so para quem publica instalador por idioma (ex. WinRAR).
            const loc = app.locale ? `; Locale = ${psLiteral(app.locale)}` : "";
            // Opcoes do programa (modo Instalar): so entram os campos usados.
            const o = opcoesAtivas(app);
            const opc = o ? [
                o.versao ? `; Versao = ${psLiteral(o.versao)}` : "",
                o.escopo ? `; Escopo = ${psLiteral(o.escopo)}` : "",
                o.local ? `; Local = ${psLiteral(o.local)}` : "",
                o.forcar ? "; Forcar = $true" : "",
                o.interativo ? "; Interativo = $true" : "",
            ].join("") : "";
            lines.push(`        [PSCustomObject]@{ Nome = ${psLiteral(app.name)}; Id = ${psLiteral(app.id)}; Source = ${psLiteral(source)}${loc}${opc} }`);
        });
        lines.push("    )");
        lines.push("");
        lines.push("    # Codigos de saida do winget (os mesmos que o .exe traduz).");
        lines.push("    $motivos = @{");
        if (atualizando()) {
            lines.push('        -1978335189 = "ja esta na versao mais recente"');
            lines.push('        -1978335212 = "nao esta instalado; nada a atualizar"');
        } else {
            lines.push('        -1978335189 = "ja instalado (nenhuma versao mais nova)"');
            lines.push('        -1978335212 = "pacote nao encontrado no winget"');
        }
        lines.push('        -1978334967 = "instalado; reinicie o Windows para concluir"');
        lines.push('        -1978334975 = "outro instalador em andamento (ex. Windows Update)"');
        lines.push('        -1978334965 = "aplicativo em uso; feche-o e tente de novo"');
        lines.push('        -1978335215 = "hash do instalador nao confere"');
        lines.push('        -1978335107 = "o winget nao instala este pacote (so para o usuario) como Administrador"');
        lines.push("    }");
        // Atualizando, "nao esta instalado" nao e falha: so nao ha o que atualizar.
        lines.push(`    $contaComoOk = @(0, -1978335189, -1978334967${atualizando() ? ", -1978335212" : ""})`);
        lines.push("");
        if (!atualizando()) {
            // Programa portatil nao ganha atalho do winget (ver PS_ATALHO_PORTATIL em apps.js).
            PS_ATALHO_PORTATIL.split("\n").forEach((l) => lines.push(`    ${l}`));
        }
        // Sem winget funcionando, instala o Instalador de Aplicativo antes (ver
        // PS_GARANTIR_WINGET em apps.js) e passa a chamar o caminho achado.
        PS_GARANTIR_WINGET.split("\n").forEach((l) => lines.push(`    ${l}`));
        lines.push("    $WingetExe = Garantir-Winget");
        lines.push("    if (-not $WingetExe) {");
        lines.push('        Write-Host "`nSem o winget nao da para instalar. Instale o \'Instalador de Aplicativo\' pela Microsoft Store e rode de novo." -ForegroundColor Red');
        lines.push('        if ($script:JanelaElevada) { Read-Host "`nPressione Enter para fechar" | Out-Null }');
        lines.push("        exit 1");
        lines.push("    }");
        lines.push("    function winget { & $WingetExe @args }");
        lines.push(`    Write-Host "Iniciando ${atualizando() ? "atualizacao" : "instalacao"} de $($apps.Count) programa(s)..." -ForegroundColor Cyan`);
        lines.push("    $resultado = @()");
        lines.push("    foreach ($app in $apps) {");
        lines.push(`        Write-Host "\`n>> ${atualizando() ? "Atualizando" : "Instalando"} $($app.Nome) ($($app.Id))..." -ForegroundColor Yellow`);
        lines.push("        $idioma = @(); if ($app.Locale) { $idioma = @(\"--locale\", $app.Locale) }");
        if (comOpcoes) {
            // Por programa: interativo troca --silent/--disable-interactivity por
            // --interactive; versao, pasta e forcar vao em @extra; o escopo escolhido
            // em @escopo (a nova tentativa abaixo so usa --scope machine se a pessoa
            // nao escolheu um).
            const modoPadrao = el.silentToggle.checked ? "'--disable-interactivity', '--silent'" : "'--disable-interactivity'";
            lines.push(`        if ($app.Interativo) { $modo = @('--interactive') } else { $modo = @(${modoPadrao}) }`);
            lines.push("        $extra = @()");
            lines.push("        if ($app.Versao) { $extra += @('--version', $app.Versao) }");
            lines.push("        if ($app.Local) { $extra += @('--location', $app.Local) }");
            lines.push("        if ($app.Forcar) { $extra += '--force' }");
            lines.push("        $escopo = @(); if ($app.Escopo) { $escopo = @('--scope', $app.Escopo) }");
        }
        lines.push(`        winget ${verbo} --id $($app.Id) --source $($app.Source) ${flagsStr} @idioma${sufixoOpc}`);
        lines.push("        $rc = $LASTEXITCODE");
        if (!atualizando()) {
            // winget 1.30+: pacote de escopo de usuario (ex. portatil) e recusado como
            // Administrador (-1978335107); para todos os usuarios ele instala.
            // Escopo escolhido pela pessoa vale: so tenta "todos os usuarios" quando ela nao escolheu.
            const condicao = comOpcoes ? "$rc -eq -1978335107 -and -not $app.Escopo" : "$rc -eq -1978335107";
            lines.push(`        if (${condicao}) {`);
            lines.push('            Write-Host "   Pacote so de usuario recusado como Administrador; tentando para todos os usuarios..." -ForegroundColor DarkYellow');
            lines.push(`            winget ${verbo} --id $($app.Id) --source $($app.Source) ${flagsStr} @idioma${comOpcoes ? " @extra" : ""} --scope machine`);
            lines.push("            $rc = $LASTEXITCODE");
            lines.push("        }");
        }
        lines.push(`        if ($rc -eq 0) { $msg = "${atualizando() ? "atualizado" : "instalado"}" }`);
        lines.push("        elseif ($motivos.ContainsKey($rc)) { $msg = $motivos[$rc] }");
        lines.push('        else { $msg = "falhou (codigo $rc)" }');
        if (comOpcoes) {
            // Quem escolheu "so este usuario" precisa saber por que o winget recusou como Administrador.
            lines.push('        if ($rc -eq -1978335107 -and $app.Escopo -eq \'user\') { $msg = "o winget recusou instalar so para o usuario como Administrador; escolha Padrao ou Todos os usuarios" }');
        }
        if (!atualizando()) {
            lines.push("        if ($contaComoOk -contains $rc) { $aviso = Criar-AtalhoPortatil $app.Id $app.Nome; if ($aviso) { $msg = \"$msg ($aviso)\" } }");
        }
        lines.push("        $resultado += [PSCustomObject]@{ Nome = $app.Nome; Ok = ($contaComoOk -contains $rc); Msg = $msg }");
        lines.push("    }");
        lines.push("");
        if (agendar()) {
            // Tarefa agendada do proprio usuario, elevada, toda semana. Como ela
            // roda como Administrador, a rotina NAO pode ficar numa pasta que o
            // usuario comum grava (antes era %LOCALAPPDATA%: qualquer programa
            // sem elevacao trocava o arquivo e ganhava Administrador todo domingo).
            // Fica em %ProgramData%\WinGetToolkit com dono e escrita so de
            // Administradores e SYSTEM (Usuarios so leem, para abrir o log), com a
            // ACL aplicada e conferida ANTES de gravar o arquivo. Ver PS_PASTA_PROTEGIDA.
            lines.push("    # Agendamento semanal (Atualizar + Repetir toda semana)");
            PS_PASTA_PROTEGIDA.split("\n").forEach((l) => lines.push(`    ${l}`));
            lines.push("    $conteudo = @'");
            rotinaAgendada(chosen).forEach((l) => lines.push(l));
            lines.push("'@");
            lines.push("    try {");
            lines.push('        $pasta = Preparar-PastaProtegida (Join-Path $env:ProgramData "WinGetToolkit")');
            lines.push('        $rotina = Join-Path $pasta "atualizar.ps1"');
            // Arquivo de antes some antes de gravar: o novo herda a ACL da pasta.
            lines.push("        if (Test-Path -LiteralPath $rotina) { [IO.File]::Delete($rotina) }");
            lines.push("        Set-Content -Path $rotina -Value $conteudo -Encoding UTF8");
            // powershell.exe pelo caminho completo: nada de PATH do usuario.
            lines.push("        $ps = Join-Path $env:SystemRoot 'System32\\WindowsPowerShell\\v1.0\\powershell.exe'");
            lines.push('        $acao = New-ScheduledTaskAction -Execute $ps -Argument ("-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"" + $rotina + "`"")');
            // Comeca no PROXIMO domingo: com o inicio em "hoje 12h" ja passado, o
            // StartWhenAvailable tratava como execucao perdida e a tarefa rodava
            // na hora (na VM rodou 3 vezes logo apos o agendamento).
            lines.push('        $domingo = (Get-Date).Date.AddDays(1); while ($domingo.DayOfWeek -ne "Sunday") { $domingo = $domingo.AddDays(1) }');
            lines.push("        $quando = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At $domingo.AddHours(12)");
            lines.push("        $opcoes = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 4)");
            lines.push("        $quem = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Highest");
            // -Force recria a tarefa de mesmo nome: quem ja tinha a tarefa antiga
            // (apontando para %LOCALAPPDATA%) passa a usar a rotina nova.
            lines.push(`        Register-ScheduledTask -TaskName "${TAREFA_AGENDADA}" -Action $acao -Trigger $quando -Settings $opcoes -Principal $quem -Force | Out-Null`);
            // Migracao: a rotina antiga em %LOCALAPPDATA% sai (o log antigo fica).
            // Se a pasta antiga for um link, nao segue: apagaria outro arquivo.
            lines.push("        $velha = Join-Path $env:LOCALAPPDATA 'WinGetToolkit'");
            lines.push("        $vi = Get-Item -LiteralPath $velha -Force -ErrorAction SilentlyContinue");
            lines.push("        if ($vi -and $vi.PSIsContainer -and -not ($vi.Attributes -band [IO.FileAttributes]::ReparsePoint)) { Remove-Item -LiteralPath (Join-Path $velha 'atualizar.ps1') -Force -ErrorAction SilentlyContinue }");
            lines.push('        $resultado += [PSCustomObject]@{ Nome = "Agendamento semanal"; Ok = $true; Msg = "domingo 12h; log em $pasta" }');
            lines.push("    } catch {");
            lines.push('        $resultado += [PSCustomObject]@{ Nome = "Agendamento semanal"; Ok = $false; Msg = "nao foi possivel agendar: $($_.Exception.Message)" }');
            lines.push("    }");
        }
        lines.push("");
        lines.push('    Write-Host "`n==================== Resumo ====================" -ForegroundColor Cyan');
        lines.push("    foreach ($r in $resultado) {");
        lines.push('        if ($r.Ok) { Write-Host ("  [OK]    {0,-28} {1}" -f $r.Nome, $r.Msg) -ForegroundColor Green }');
        lines.push('        else       { Write-Host ("  [FALHA] {0,-28} {1}" -f $r.Nome, $r.Msg) -ForegroundColor Red }');
        lines.push("    }");
        lines.push("    $falhas = @($resultado | Where-Object { -not $_.Ok }).Count");
        lines.push('    Write-Host ("`n{0} de {1} concluido(s)." -f ($resultado.Count - $falhas), $resultado.Count) -ForegroundColor Cyan');
        lines.push("    # Na janela elevada (aberta pelo pedido de administrador), segura a tela:");
        lines.push("    # sem isso ela fechava no fim e o resumo sumia antes de ser lido.");
        lines.push('    if ($script:JanelaElevada) { Read-Host "`nPressione Enter para fechar" | Out-Null }');
        lines.push("    if ($falhas -gt 0) { exit 1 } else { exit 0 }");
        lines.push("}");
        lines.push("");
        lines.push("$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)");
        lines.push("");
        lines.push("if ($isAdmin) {");
        lines.push("    & $payload");
        lines.push("} else {");
        lines.push('    Write-Host "Este script precisa ser executado como Administrador. Solicitando elevacao..." -ForegroundColor Yellow');
        lines.push("");
        lines.push("    # O payload vai codificado em base64 porque -ArgumentList nao coloca aspas");
        lines.push("    # nos argumentos: passado como texto, o script seria quebrado nos espacos e");
        lines.push("    # rejuntado em uma linha so, perdendo as quebras de linha e fazendo o '>>'");
        lines.push("    # das mensagens virar operador de redirecionamento. A janela elevada abria");
        lines.push("    # e fechava sem executar nada. Em base64 nao ha espaco nem aspa para quebrar.");
        lines.push('    $codigo = "`$script:JanelaElevada = `$true`n& {" + $payload.ToString() + "}"');
        // Linha de comando do Windows tem no maximo 32767 caracteres, e o base64
        // UTF-16 do payload cresce ~2,7x: com ~30 apps a janela elevada nao abria
        // (conferido na VM 103). Comprimido em gzip, o payload cabe com folga e e
        // descomprimido do lado elevado.
        lines.push("    $ms = New-Object System.IO.MemoryStream");
        lines.push("    $gz = New-Object System.IO.Compression.GZipStream($ms, [System.IO.Compression.CompressionMode]::Compress)");
        lines.push("    $b = [System.Text.Encoding]::UTF8.GetBytes($codigo); $gz.Write($b, 0, $b.Length); $gz.Close()");
        lines.push("    $z = [Convert]::ToBase64String($ms.ToArray())");
        lines.push('    $boot = "`$s = New-Object System.IO.StreamReader((New-Object System.IO.Compression.GZipStream((New-Object System.IO.MemoryStream(,[Convert]::FromBase64String(\'$z\'))), [System.IO.Compression.CompressionMode]::Decompress)), [System.Text.Encoding]::UTF8); & ([scriptblock]::Create(`$s.ReadToEnd()))"');
        lines.push("    $bytes = [System.Text.Encoding]::Unicode.GetBytes($boot)");
        lines.push("    $encoded = [Convert]::ToBase64String($bytes)");
        lines.push("");
        lines.push("    try {");
        lines.push('        $p = Start-Process powershell -Verb RunAs -Wait -PassThru -ArgumentList "-NoProfile", "-EncodedCommand", $encoded -ErrorAction Stop');
        lines.push("        if ($p.ExitCode -eq 0) {");
        lines.push('            Write-Host "Instalacao concluida. O resumo ficou na janela do administrador." -ForegroundColor Green');
        lines.push("        } else {");
        lines.push('            Write-Host "Terminou com falhas: confira o resumo na janela do administrador." -ForegroundColor Red');
        lines.push("        }");
        lines.push("        exit $p.ExitCode");
        lines.push("    } catch {");
        lines.push('        Write-Host "" ');
        lines.push('        Write-Host "A elevacao foi recusada ou falhou. Nada foi instalado." -ForegroundColor Red');
        lines.push('        Write-Host "Aceite o aviso do Windows (UAC) ao rodar novamente." -ForegroundColor Red');
        lines.push("        exit 1");
        lines.push("    }");
        lines.push("}");

        // Colado num console, o PowerShell le o texto linha a linha: uma linha em
        // branco dentro de um bloco { } e a ultima chave sem quebra de linha ficam
        // esperando Enter (prompt ">>") e nada roda. Sem linhas vazias e com
        // quebra no fim, colar ja executa.
        return lines.filter((l) => l.trim() !== "").join("\n") + "\n";
    }

    // Texto de fora (nome, ID) vira literal do PowerShell em ASPAS SIMPLES: ali
    // nada e interpretado (nem $, nem $(...), nem acento grave). So a aspa simples
    // encerra a string, e o PowerShell aceita como aspa simples tambem ‘ ’ ‚ ‛
    // (U+2018-U+201B): todas sao dobradas, que e o escape dele. Antes era string
    // em aspas duplas, e “ ” „ (que o PowerShell tambem trata como aspa dupla)
    // fechavam a string e deixavam rodar codigo como Administrador.
    // Controle e quebras de linha saem: nao cabem numa linha do script nem no
    // here-string da rotina agendada.
    function psLiteral(str) {
        const limpo = String(str).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, "");
        return "'" + limpo.replace(/['\u2018-\u201b]/g, "$&$&") + "'";
    }

    // ID que pode ir para os instaladores. Lista testada: o formato do winget
    // (com acento: os pacotes da Receita, conferidos na VM). Catalogo completo
    // (dado de fora): so [A-Za-z0-9._+-], ate 100 caracteres, sem comecar por
    // simbolo; letra de outro alfabeto (homoglifo, ex. "ο" grego) fica de fora.
    // Mesmo criterio do stub (idExtraValido em stub/config.go).
    function idGeravel(app) {
        if (!app || typeof app.id !== "string") return false;
        if (!app.extra) return /^[\p{L}\p{N}][\p{L}\p{N}.+_-]*$/u.test(app.id);
        return /^[A-Za-z0-9][A-Za-z0-9._+-]{0,99}$/.test(app.id);
    }

    function appsGeraveis() {
        return appsSelecionados().filter(idGeravel);
    }

    // A tela de instalacao substitui a home/grade. Abrir guarda quem tinha o
    // foco (para devolver ao fechar) e cria uma entrada no historico: o Voltar
    // do navegador (ou o gesto de voltar do celular) so fecha a tela (B8).
    let voltarFoco = null;
    let ignorarPopstate = 0;
    const depoisDoVoltar = []; // o que esperou o history.back() do painel

    function openPanel() {
        fecharFaixasDoLink({ paraPainel: true });
        const ativo = document.activeElement;
        if (el.panel.hidden) {
            voltarFoco = ativo && ativo !== document.body && !el.panel.contains(ativo) ? ativo : null;
        }
        el.home.hidden = true;
        el.packsView.hidden = true;
        el.packDetail.hidden = true;
        el.grid.hidden = true;
        el.emptyState.hidden = true;
        el.gridHead.hidden = true;
        if (blocoPacotes) blocoPacotes.hidden = true;
        buscaWingetVez++;
        el.wingetCompleto.hidden = true;
        el.panel.hidden = false;
        updateCount();
        esconderPosDownload();
        preencherPainel();
        if (el.panel.hidden) return; // nada para instalar: preencherPainel ja fechou
        if (!(history.state && history.state.painel)) {
            try { history.pushState({ interno: true, painel: true }, "", location.pathname); } catch { /* file:// */ }
        }
        rolarTopo();
        focar(el.panelTitle);
    }

    // Fechar pelo X, Esc, "Adicionar mais" ou ao esvaziar: tira a entrada do
    // historico que o openPanel criou (o popstate dela e ignorado).
    function sairDoPainelNoHistorico() {
        if (!(history.state && history.state.painel)) return;
        ignorarPopstate++;
        try { history.back(); } catch { ignorarPopstate--; }
        // Se o popstate nao vier (navegador estranho), nao trava a navegacao.
        setTimeout(() => {
            if (ignorarPopstate === 0) return;
            ignorarPopstate = 0;
            depoisDoVoltar.splice(0).forEach((fn) => fn());
        }, 1000);
    }

    // O painel sumiu por outro caminho (busca, aba, pacote): a entrada dele vira
    // uma entrada comum, para o proximo Voltar nao achar um painel que nao existe.
    function desmarcarPainelNoHistorico() {
        if (!(history.state && history.state.painel)) return;
        try { history.replaceState({ interno: true }, "", location.pathname); } catch { /* file:// */ }
    }

    function preencherPainel() {
        if (appsSelecionados().length === 0) {
            // Saiu o ultimo programa: o foco vai para o titulo da tela que voltou.
            closePanel({ focarTitulo: true });
            return;
        }
        const escolhidos = appsSelecionados();
        el.selAppsTitle.textContent = `Programas selecionados (${escolhidos.length})`;
        atualizarSaidas();
        el.selApps.innerHTML = "";
        escolhidos.forEach((app, posicao) => {
            const card = document.createElement("div");
            card.className = "sel-app";
            card.innerHTML = `
                <span class="card-icon sel-app-icon" aria-hidden="true"></span>
                <span class="sel-app-body">
                    <span class="sel-app-name">${escapeHtml(app.name)}</span>
                    ${app.extra && typeof conhecidoDe === "function" && conhecidoDe(app.id)
                        ? `<span class="sel-app-desc"><code>${escapeHtml(app.id)}</code> <span class="selo-nao-testado">não testado</span></span>`
                        : `<span class="sel-app-desc">${escapeHtml(app.desc)}</span>`}
                </span>
                <button type="button" class="sel-opc-btn" aria-expanded="false" data-opc-abrir></button>
                <button type="button" class="sel-tray-x" aria-label="Remover ${escapeHtml(app.name)}">✕</button>
            `;
            card.querySelector(".sel-app-icon").appendChild(criarIcone(app));
            card.appendChild(criarBlocoOpcoes(app, posicao));
            atualizarBotaoOpcoes(card, app);
            card.querySelector(".sel-tray-x").addEventListener("click", () => {
                const i = [...el.selApps.children].indexOf(card);
                alternarApp(app.id, false);
                if (el.panel.hidden) return; // era o ultimo: closePanel ja cuidou do foco
                // A lista foi refeita: o foco vai para o X que ficou no mesmo lugar.
                const xs = el.selApps.querySelectorAll(".sel-tray-x");
                focar(xs[Math.min(i, xs.length - 1)] || el.selAppsTitle);
            });
            el.selApps.appendChild(card);
        });
    }

    // Tudo que depende da selecao e das opcoes e nao mexe na lista (digitar numa
    // opcao nao pode refazer a lista, senao o campo perderia o foco).
    function atualizarSaidas() {
        el.scriptOutput.value = buildScript();
        el.jsonOutput.value = buildWingetImport();
        atualizarAvisoExtras();
        el.downloadExeBtn.disabled = !exePossivel();
        avisarLink(appsSelecionados());
    }

    // --- Opcoes por programa (engrenagem na lista de selecionados) ---------------
    // Escopo, pasta, forcar, interativo e versao, so no modo Instalar. Os valores
    // digitados passam por normalizarOpcoes (apps.js): invalido nao vira argumento.
    const versoesDoIndice = new Map(); // id em minusculas -> versao mais nova

    function versaoSugerida(app) {
        return versoesDoIndice.get(String(app.id).toLowerCase()) || "";
    }

    function textoSugestao(app) {
        const v = versaoSugerida(app);
        return v ? `Mais nova: ${v}` : "Ex.: 1.2.3";
    }

    function atualizarSugestoes() {
        el.selApps.querySelectorAll("[data-opc=versao]").forEach((campo) => {
            const app = appsSelecionados().find((a) => a.id === campo.dataset.appId);
            if (!app) return;
            campo.placeholder = textoSugestao(app);
            const dica = campo.closest(".opc-bloco").querySelector("[data-versao-dica]");
            if (dica) dica.textContent = versaoSugerida(app) ? `Vazio instala a mais nova (hoje ${versaoSugerida(app)}).` : "Vazio instala a mais nova.";
        });
    }

    function criarBlocoOpcoes(app, posicao) {
        const o = normalizarOpcoes(state.opcoes.get(app.id));
        const sem = atualizando();
        const bloco = document.createElement("div");
        bloco.className = "opc-bloco";
        bloco.id = `opc-bloco-${posicao}`;
        bloco.setAttribute("role", "group");
        bloco.setAttribute("aria-label", `Opções de ${app.name}`);
        bloco.dataset.appId = app.id;
        bloco.hidden = !state.opcoesAbertas.has(app.id);
        const n = `opc-${posicao}`;
        const dis = sem ? " disabled" : "";
        const exemploPasta = "C:\\Programas\\" + (app.name.replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "Programa");
        bloco.innerHTML = `
            ${sem ? '<p class="opc-aviso">No modo Atualizar estas opções não se aplicam: o winget atualiza para a versão mais nova do jeito padrão.</p>' : ""}
            <fieldset class="opc-escopo"${dis}>
                <legend>Instalar para</legend>
                <label><input type="radio" name="${n}-escopo" value="" data-opc="escopo"${o.escopo === "" ? " checked" : ""}${dis}> Padrão</label>
                <label><input type="radio" name="${n}-escopo" value="user" data-opc="escopo"${o.escopo === "user" ? " checked" : ""}${dis}> Só este usuário</label>
                <label><input type="radio" name="${n}-escopo" value="machine" data-opc="escopo"${o.escopo === "machine" ? " checked" : ""}${dis}> Todos os usuários</label>
            </fieldset>
            <div class="opc-campo">
                <label for="${n}-versao">Versão</label>
                <input type="text" id="${n}-versao" data-opc="versao" data-app-id="${escapeHtml(app.id)}" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text" value="${escapeHtml(o.versao)}" placeholder="${escapeHtml(textoSugestao(app))}"${dis}>
                <small data-versao-dica></small>
            </div>
            <div class="opc-campo">
                <label for="${n}-local">Pasta de instalação</label>
                <input type="text" id="${n}-local" data-opc="local" maxlength="200" autocomplete="off" autocapitalize="off" spellcheck="false" value="${escapeHtml(o.local)}" placeholder="${escapeHtml(exemploPasta)}"${dis}>
                <small>Só letras, números, espaço, ponto, hífen, sublinhado, parênteses e +. Nem todo instalador aceita escolher a pasta.</small>
            </div>
            <label class="opc-marca"><input type="checkbox" data-opc="forcar"${o.forcar ? " checked" : ""}${dis}> Forçar a instalação: <code>--force</code></label>
            <label class="opc-marca"><input type="checkbox" data-opc="interativo"${o.interativo ? " checked" : ""}${dis}> Modo interativo, com as telas do instalador: <code>--interactive</code></label>
            <p class="opc-erro" role="alert" data-opc-erro hidden></p>
            <button type="button" class="link-btn" data-opc-limpar${dis}>Voltar ao padrão</button>`;
        // Dica da versao (texto fixo no HTML acima nao leva dado de fora).
        const dica = bloco.querySelector("[data-versao-dica]");
        dica.textContent = versaoSugerida(app) ? `Vazio instala a mais nova (hoje ${versaoSugerida(app)}).` : "Vazio instala a mais nova.";
        return bloco;
    }

    function opcoesEmUso(app) {
        const o = state.opcoes.get(app.id);
        return Boolean(o && !opcoesVazias(o));
    }

    function atualizarBotaoOpcoes(card, app) {
        const b = card.querySelector("[data-opc-abrir]");
        if (!b) return;
        const bloco = card.querySelector(".opc-bloco");
        const emUso = opcoesEmUso(app);
        b.classList.toggle("tem-opcoes", emUso);
        b.setAttribute("aria-label", `Opções de ${app.name}${emUso ? " (em uso)" : ""}`);
        b.title = emUso ? "Opções em uso" : "Opções do programa";
        b.setAttribute("aria-expanded", String(Boolean(bloco && !bloco.hidden)));
        if (bloco) b.setAttribute("aria-controls", bloco.id);
        b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>' + (emUso ? '<span class="opc-ponto" aria-hidden="true"></span>' : "");
    }

    // Le os campos do bloco, valida e grava. Campo invalido fica de fora (e a
    // tela avisa): nunca chega ao script.
    function gravarOpcoesDoBloco(bloco, app) {
        const v = (nome) => bloco.querySelector(`[data-opc=${nome}]`);
        const escopo = bloco.querySelector("[data-opc=escopo]:checked");
        const versaoTxt = v("versao").value.trim();
        const localTxt = v("local").value.trim();
        const erros = [];
        const versao = versaoTxt && !versaoValida(versaoTxt) ? "" : versaoTxt;
        if (versaoTxt && !versao) erros.push("Versão inválida: use só letras, números, ponto, sublinhado, mais e hífen (até 40 caracteres, começando por letra ou número). Ela não será usada.");
        const local = normalizarLocal(localTxt);
        if (localTxt && !local) erros.push("Pasta inválida: use um caminho como C:\\Programas\\App, só com letras, números, espaço, ponto, hífen, sublinhado, parênteses e +. Ela não será usada.");
        v("versao").setAttribute("aria-invalid", String(Boolean(versaoTxt && !versao)));
        v("local").setAttribute("aria-invalid", String(Boolean(localTxt && !local)));
        const caixa = bloco.querySelector("[data-opc-erro]");
        caixa.textContent = erros.join(" ");
        caixa.hidden = erros.length === 0;
        const novo = normalizarOpcoes({
            escopo: escopo ? escopo.value : "", local, versao,
            forcar: v("forcar").checked, interativo: v("interativo").checked,
        });
        if (opcoesVazias(novo)) state.opcoes.delete(app.id);
        else state.opcoes.set(app.id, novo);
        saveSelection();
        atualizarSaidas();
        atualizarBotaoOpcoes(bloco.closest(".sel-app"), app);
    }

    function ligarOpcoesDoPainel() {
        const appDe = (no) => {
            const bloco = no.closest(".opc-bloco");
            return bloco ? appsSelecionados().find((a) => a.id === bloco.dataset.appId) : null;
        };
        el.selApps.addEventListener("click", (e) => {
            const abrir = e.target.closest("[data-opc-abrir]");
            if (abrir) {
                const card = abrir.closest(".sel-app");
                const bloco = card.querySelector(".opc-bloco");
                bloco.hidden = !bloco.hidden;
                if (bloco.hidden) state.opcoesAbertas.delete(bloco.dataset.appId);
                else {
                    state.opcoesAbertas.add(bloco.dataset.appId);
                    if (typeof fetch === "function") carregarIndice().then(atualizarSugestoes).catch(() => {});
                }
                abrir.setAttribute("aria-expanded", String(!bloco.hidden));
                return;
            }
            const limpar = e.target.closest("[data-opc-limpar]");
            if (limpar) {
                const bloco = limpar.closest(".opc-bloco");
                const app = appDe(bloco);
                if (!app) return;
                bloco.querySelectorAll("[data-opc=escopo]").forEach((r) => { r.checked = r.value === ""; });
                bloco.querySelector("[data-opc=versao]").value = "";
                bloco.querySelector("[data-opc=local]").value = "";
                bloco.querySelector("[data-opc=forcar]").checked = false;
                bloco.querySelector("[data-opc=interativo]").checked = false;
                gravarOpcoesDoBloco(bloco, app);
                anunciar(`Opções de ${app.name} de volta ao padrão.`);
            }
        });
        const aoMudar = (e) => {
            const campo = e.target.closest("[data-opc]");
            if (!campo) return;
            const app = appDe(campo);
            if (app) gravarOpcoesDoBloco(campo.closest(".opc-bloco"), app);
            // Ao sair do campo da pasta, mostra o caminho como sera usado (sem "\" no fim).
            if (e.type === "change" && campo.dataset.opc === "local" && campo.getAttribute("aria-invalid") !== "true") {
                campo.value = normalizarLocal(campo.value) || campo.value.trim();
            }
        };
        el.selApps.addEventListener("input", aoMudar);
        el.selApps.addEventListener("change", aoMudar);
    }

    // Aviso dos programas do catalogo completo (nao testados), acima das abas:
    // vale para todo formato (U08). O que e so do .exe (nome do arquivo, limite)
    // so aparece com a aba .exe ativa.
    function atualizarAvisoExtras() {
        const escolhidos = appsSelecionados();
        const extras = escolhidos.filter((a) => a.extra && idGeravel(a));
        // C12: ID do catalogo completo fora de [A-Za-z0-9._+-] nao entra em
        // nenhum instalador; a tela diz quantos ficaram de fora.
        const fora = escolhidos.filter((a) => !idGeravel(a));
        const ativa = el.fmtTabs.querySelector(".fmt-tab.active");
        const noExe = !ativa || ativa.dataset.fmt === "exe";
        const linkTexto = textoExtrasForaDoLink(escolhidos);
        const opcTexto = textoOpcoes(escolhidos, ativa ? ativa.dataset.fmt : "exe");
        el.exeAvisoExtras.hidden = extras.length === 0 && fora.length === 0 && !linkTexto && !opcTexto;
        const avisoFora = fora.length === 0 ? "" : `${fora.length === 1 ? "1 programa do catálogo completo ficou" : `${fora.length} programas do catálogo completo ficaram`} de fora dos instaladores: o código do pacote tem letra ou símbolo que eles não aceitam. `;
        const umOuVarios = extras.length === 1 ? "1 programa do catálogo completo entra" : `${extras.length} programas do catálogo completo entram`;
        const naoPassou = extras.length === 1 ? "Ele não passou" : "Eles não passaram";
        let texto = "";
        if (extras.length && noExe) {
            texto = exePossivel()
                ? `${umOuVarios} no .exe${cabeNoNome(extras) ? " pelo nome do arquivo" : " (lista longa: vai dentro do arquivo)"}. ${naoPassou} pelos nossos testes: o resumo no fim mostra se ${extras.length === 1 ? "ele" : "cada um"} instalou.`
                : `Programas demais do catálogo completo para um .exe (até ${MAX_EXTRAS_ANEXO}). Use o .bat ou o PowerShell.`;
        } else if (extras.length) {
            texto = `${umOuVarios} neste arquivo. ${naoPassou} pelos nossos testes` +
                (ativa.dataset.fmt === "json" ? "." : `: o resumo no fim mostra se ${extras.length === 1 ? "ele" : "cada um"} instalou.`);
        }
        // x5: um aviso so no painel; o que vale para o link (Compartilhar lista
        // e Copiar link) vem no fim do mesmo texto.
        el.exeAvisoExtras.textContent = [avisoFora + texto, linkTexto, opcTexto].map((t) => t.trim()).filter(Boolean).join(" ");
    }

    // Opcoes por programa que o formato aberto NAO leva: no Atualizar nenhuma vale;
    // no winget import so a versao (o formato nao tem escopo, pasta, forcar nem interativo).
    function textoOpcoes(escolhidos, fmt) {
        const comOpcao = escolhidos.filter(opcoesEmUso);
        if (comOpcao.length === 0) return "";
        if (atualizando()) {
            return "No modo Atualizar as opções dos programas (versão, escopo, pasta, forçar e modo interativo) não se aplicam.";
        }
        if (fmt !== "json") return "";
        const alemDaVersao = comOpcao.filter((a) => {
            const o = normalizarOpcoes(state.opcoes.get(a.id));
            return o.escopo || o.local || o.forcar || o.interativo;
        }).length;
        if (alemDaVersao === 0) return "";
        return `${alemDaVersao === 1 ? "1 programa tem opções" : `${alemDaVersao} programas têm opções`} que o winget import não aceita (escopo, pasta, forçar e modo interativo): neste arquivo só vai a versão. Para levar todas, use o .exe, o .bat ou o PowerShell.`;
    }

    // B5: os do catalogo completo nao tem codigo, entao nao vao no link ?s=.
    function textoExtrasForaDoLink(escolhidos) {
        const n = escolhidos.filter((a) => a.extra).length;
        if (n === 0) return "";
        if (n === escolhidos.length) return "Programas do catálogo completo não vão no link da lista: para levá-los, mande o instalador.";
        return `${n === 1 ? "1 programa do catálogo completo não vai" : `${n} programas do catálogo completo não vão`} no link da lista (Compartilhar lista e Copiar link).`;
    }

    // Instalar x Atualizar. Atualizar usa "winget upgrade" no .bat, no .ps1 e no
    // comando. O .exe e o .json (winget import) so instalam, entao somem nesse modo.
    function trocarModo(modo) {
        state.modo = modo;
        el.modoToggle.querySelectorAll("[data-modo]").forEach((b) => {
            b.setAttribute("aria-checked", String(b.dataset.modo === modo));
            b.tabIndex = b.dataset.modo === modo ? 0 : -1; // roving tabindex (U09)
        });
        const soInstalar = ["exe", "json"];
        el.fmtTabs.querySelectorAll(".fmt-tab").forEach((t) => {
            t.hidden = atualizando() && soInstalar.includes(t.dataset.fmt);
        });
        const ativa = el.fmtTabs.querySelector(".fmt-tab.active");
        if (ativa && ativa.hidden) trocarFormato("bat");
        el.panelTitle.textContent = atualizando() ? "Seu atualizador está pronto" : "Seu instalador está pronto";
        el.downloadBtn.textContent = atualizando() ? "Baixar .bat de atualização" : "Baixar .bat";
        el.opcoesAtualizar.hidden = !atualizando();
        if (!el.panel.hidden) preencherPainel();
    }

    // --- Selecao compartilhavel ---------------------------------------------------
    // A selecao vai no endereco (?apps=<codigos>), com os mesmos codigos do nome
    // do .exe: mapa de bits dos "n" em base 32. Sem conta e sem servidor.
    const ALFABETO_32 = "0123456789abcdefghijklmnopqrstuv";

    function codificarApps(apps) {
        const bits = [];
        apps.forEach((a) => { bits[a.n] = 1; });
        let codigos = "";
        for (let i = 0; i * 5 < bits.length; i++) {
            let v = 0;
            for (let b = 0; b < 5; b++) if (bits[i * 5 + b]) v |= 1 << b;
            codigos += ALFABETO_32[v];
        }
        return codigos;
    }

    function decodificarApps(codigos) {
        const porN = new Map(APPS.map((a) => [a.n, a]));
        const apps = [];
        String(codigos).toLowerCase().split("").forEach((ch, i) => {
            const v = ALFABETO_32.indexOf(ch);
            if (v < 0) return;
            for (let b = 0; b < 5; b++) {
                if (v & (1 << b) && porN.has(i * 5 + b)) apps.push(porN.get(i * 5 + b));
            }
        });
        return apps;
    }

    // ?s=<codigos>[&o=<opcoes>]: o "o" e opcional, entao os links antigos (so com
    // ?s= ou ?apps=) continuam valendo, e quem abre um link novo num site velho
    // so perde as opcoes. Opcoes so da lista testada (a dos extras nao vai no link).
    function linkDaSelecao() {
        const testados = appsTestados();
        const o = codificarOpcoes(testados.map((a) => [a.n, state.opcoes.get(a.id)]).filter(([, v]) => v));
        return `${location.origin}/?s=${codificarApps(testados)}${o ? `&o=${encodeURIComponent(o)}` : ""}`;
    }

    // Opcoes vindas do link (mapa por n) -> por id do programa.
    function opcoesDoLinkPorId(compartilhados, mapaN) {
        const porId = new Map();
        compartilhados.forEach((a) => { if (mapaN.has(a.n)) porId.set(a.id, mapaN.get(a.n)); });
        return porId;
    }

    function aplicarOpcoesDoLink(porId) {
        porId.forEach((o, id) => { if (state.selected.has(id)) state.opcoes.set(id, o); });
        if (porId.size) saveSelection();
    }

    // O link leva so os codigos da lista testada: os do catalogo completo ficam
    // de fora, e isso tem que estar escrito antes de a pessoa mandar o link.
    const ROTULO_LINK = "Copiar link da seleção";

    function avisarLink(escolhidos) {
        const extras = escolhidos.filter((a) => a.extra).length;
        const soExtras = extras > 0 && extras === escolhidos.length;
        // O texto do aviso fica em #exeAvisoExtras (atualizarAvisoExtras): um so.
        el.shareBtn.disabled = soExtras;
        el.shareBtn.title = soExtras ? "O link só leva programas da nossa lista testada" : "";
        if (soExtras) el.shareBtn.textContent = ROTULO_LINK;
        const comp = document.getElementById("compartilharBtn");
        if (comp) {
            comp.disabled = soExtras;
            comp.title = el.shareBtn.title;
            if (soExtras) { fecharMenuCompartilhar(false); comp.textContent = ROTULO_COMPARTILHAR; }
        }
    }

    async function copiarLink() {
        if (appsTestados().length === 0) return;
        const url = linkDaSelecao();
        const rotulo = ROTULO_LINK;
        try {
            await navigator.clipboard.writeText(url);
            el.shareBtn.textContent = "Link copiado!";
            anunciar("Link da seleção copiado.");
        } catch {
            window.prompt("Copie o link:", url);
        }
        setTimeout(() => (el.shareBtn.textContent = rotulo), 1800);
    }

    // --- Compartilhar lista (M06/M07) -----------------------------------------
    // Celular: menu nativo (navigator.share). Sem ele: menu pequeno com Copiar
    // link e WhatsApp (wa.me com texto pronto). Nada de rastreio no link.
    const ROTULO_COMPARTILHAR = "Compartilhar lista";
    const TEXTO_COMPARTILHAR = "Montei uma lista de programas para instalar de uma vez no Windows:";

    function avisoExtrasDoLink() {
        const extras = appsSelecionados().filter((a) => a.extra).length;
        if (!extras) return "";
        return extras === 1
            ? " 1 programa do catálogo completo não vai no link."
            : ` ${extras} programas do catálogo completo não vão no link.`;
    }

    function linkWhatsApp(url) {
        return `https://wa.me/?text=${encodeURIComponent(`${TEXTO_COMPARTILHAR} ${url}`)}`;
    }

    function itensMenuCompartilhar() {
        const menu = document.getElementById("compartilharMenu");
        return menu ? [...menu.querySelectorAll("[role=menuitem]")] : [];
    }

    function abrirMenuCompartilhar() {
        const menu = document.getElementById("compartilharMenu");
        const btn = document.getElementById("compartilharBtn");
        const zap = menu.querySelector("[data-compartilhar=whatsapp]");
        zap.href = linkWhatsApp(linkDaSelecao());
        menu.hidden = false;
        btn.setAttribute("aria-expanded", "true");
        itensMenuCompartilhar()[0].focus();
    }

    function fecharMenuCompartilhar(devolverFoco) {
        const menu = document.getElementById("compartilharMenu");
        const btn = document.getElementById("compartilharBtn");
        if (!menu || menu.hidden) return;
        menu.hidden = true;
        btn.setAttribute("aria-expanded", "false");
        if (devolverFoco) btn.focus();
    }

    async function compartilharLista() {
        if (appsTestados().length === 0) return;
        const menu = document.getElementById("compartilharMenu");
        if (!menu.hidden) { fecharMenuCompartilhar(true); return; }
        const url = linkDaSelecao();
        const dados = { title: "Lista de programas para o Windows", text: TEXTO_COMPARTILHAR, url };
        if (typeof navigator.share === "function" && (typeof navigator.canShare !== "function" || navigator.canShare(dados))) {
            try {
                await navigator.share(dados);
                anunciar(`Lista compartilhada.${avisoExtrasDoLink()}`);
                return;
            } catch (e) {
                if (e && e.name === "AbortError") return; // a pessoa fechou o menu do sistema
            }
        }
        abrirMenuCompartilhar();
        anunciar(`Menu de compartilhar aberto: Copiar link ou Enviar pelo WhatsApp.${avisoExtrasDoLink()}`);
    }

    async function copiarLinkDoMenu() {
        const url = linkDaSelecao();
        const btn = document.getElementById("compartilharBtn");
        fecharMenuCompartilhar(true);
        try {
            await navigator.clipboard.writeText(url);
            btn.textContent = "Link copiado!";
            anunciar(`Link da seleção copiado.${avisoExtrasDoLink()}`);
        } catch {
            window.prompt("Copie o link:", url);
        }
        setTimeout(() => (btn.textContent = ROTULO_COMPARTILHAR), 1800);
    }

    function ligarCompartilhar() {
        const caixa = document.getElementById("compartilhar");
        const btn = document.getElementById("compartilharBtn");
        const menu = document.getElementById("compartilharMenu");
        if (!caixa || !btn || !menu) return;
        btn.addEventListener("click", compartilharLista);
        menu.addEventListener("click", (e) => {
            const item = e.target.closest("[data-compartilhar]");
            if (!item) return;
            if (item.dataset.compartilhar === "copiar") {
                copiarLinkDoMenu();
            } else {
                item.href = linkWhatsApp(linkDaSelecao());
                fecharMenuCompartilhar(true);
                anunciar(`Abrindo o WhatsApp com o link da lista.${avisoExtrasDoLink()}`);
            }
        });
        caixa.addEventListener("keydown", (e) => {
            if (menu.hidden) return;
            const itens = itensMenuCompartilhar();
            const i = itens.indexOf(document.activeElement);
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation(); // Esc fecha so o menu, nao o painel
                fecharMenuCompartilhar(true);
                anunciar("Menu de compartilhar fechado.");
            } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const passo = e.key === "ArrowDown" ? 1 : -1;
                itens[(i + passo + itens.length) % itens.length].focus();
            } else if (e.key === "Home" || e.key === "End") {
                e.preventDefault();
                itens[e.key === "Home" ? 0 : itens.length - 1].focus();
            } else if (e.key === "Tab") {
                fecharMenuCompartilhar(false);
            } else if (e.key === " " && i >= 0 && itens[i].tagName === "A") {
                e.preventDefault();
                itens[i].click();
            }
        });
        document.addEventListener("click", (e) => {
            if (!menu.hidden && !caixa.contains(e.target)) fecharMenuCompartilhar(false);
        });
    }

    // Faixa curta no topo para quem abriu um ?s= (M07/U05). Fechavel.
    function faixaDoLink(html, rotulo) {
        const velha = document.querySelector("#faixaCompartilhada");
        if (velha) velha.remove();
        const faixa = document.createElement("section");
        faixa.className = "faixa-link faixa-compartilhada";
        faixa.id = "faixaCompartilhada";
        faixa.setAttribute("aria-label", rotulo);
        faixa.innerHTML = `
            <p class="faixa-link-texto">${html}</p>
            <button type="button" class="faixa-fechar" aria-label="Fechar aviso">✕</button>`;
        faixa.querySelector(".faixa-fechar").addEventListener("click", () => {
            faixa.remove();
            focar(el.panel.hidden ? tituloDaVista() : el.panelTitle);
        });
        (document.querySelector("main") || document.body).prepend(faixa);
        return faixa;
    }

    function avisarListaRecebida(n) {
        const qtd = n === 1 ? "1 programa já marcado" : `${n} programas já marcados`;
        // O ?s= abre direto a tela de instalacao (sem o botao Gerar instalador a
        // vista), entao a faixa aponta para a lista e o botao de baixar.
        faixaDoLink(`<strong>Lista compartilhada com você:</strong> ${qtd}. Confira a lista abaixo e baixe o instalador.`, "Lista compartilhada");
        anunciar(`Lista compartilhada com você: ${qtd}.`);
    }

    function avisarLinkInvalido() {
        faixaDoLink("<strong>Este link não tem programas que reconhecemos.</strong>", "Link sem programas");
        anunciar("Este link não tem programas que reconhecemos.");
    }

    // opcoes.peloHistorico: veio do Voltar do navegador (a entrada ja saiu).
    // opcoes.focarTitulo: foco no h1 da tela que voltou (ex.: saiu o ultimo item).
    function closePanel(opcoes = {}) {
        const estavaAberto = !el.panel.hidden;
        fecharMenuCompartilhar(false);
        el.panel.hidden = true;
        updateCount();
        el.copyBtn.textContent = "Copiar";
        el.copyJsonBtn.textContent = "Copiar";
        renderVista();
        if (!estavaAberto) return;
        if (!opcoes.peloHistorico) sairDoPainelNoHistorico();
        // Devolve o foco a quem abriu (U02); se ele sumiu, ao Gerar ou ao h1.
        const destino = opcoes.focarTitulo ? tituloDaVista()
            : visivel(voltarFoco) ? voltarFoco
                : visivel(el.generateBtn) ? el.generateBtn : tituloDaVista();
        voltarFoco = null;
        focar(destino);
    }

    function trocarFormato(fmt) {
        el.fmtTabs.querySelectorAll(".fmt-tab").forEach((t) => {
            const ativo = t.dataset.fmt === fmt;
            t.classList.toggle("active", ativo);
            t.setAttribute("aria-selected", String(ativo));
            t.tabIndex = ativo ? 0 : -1; // roving tabindex (U09)
        });
        el.panel.querySelectorAll(".fmt-pane").forEach((p) => {
            p.hidden = p.dataset.pane !== fmt;
        });
        if (!el.panel.hidden) atualizarAvisoExtras();
    }

    // Setas do teclado num grupo (abas de formato, Instalar/Atualizar): o item
    // ativo e o unico na ordem do Tab; ←/→ (e ↑/↓), Home e End trocam e ativam.
    function teclasDoGrupo(e, seletor, ativar) {
        const itens = [...e.currentTarget.querySelectorAll(seletor)].filter((b) => !b.hidden);
        const atual = itens.indexOf(e.target.closest(seletor));
        if (atual < 0) return;
        const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        let prox;
        if (passo) prox = (atual + passo + itens.length) % itens.length;
        else if (e.key === "Home") prox = 0;
        else if (e.key === "End") prox = itens.length - 1;
        else return;
        e.preventDefault();
        ativar(itens[prox]);
        itens[prox].focus();
    }

    async function copiar(texto, botao, textarea) {
        try {
            await navigator.clipboard.writeText(texto);
        } catch {
            textarea.select();
            document.execCommand("copy");
        }
        botao.textContent = "Copiado!";
        anunciar("Copiado para a área de transferência.");
        setTimeout(() => (botao.textContent = "Copiar"), 1800);
    }

    function copyScript() {
        return copiar(el.scriptOutput.value, el.copyBtn, el.scriptOutput);
    }

    function toBase64Utf16LE(str) {
        const bytes = new Uint8Array(str.length * 2);
        for (let i = 0; i < str.length; i++) {
            const code = str.charCodeAt(i);
            bytes[i * 2] = code & 0xff;
            bytes[i * 2 + 1] = (code >> 8) & 0xff;
        }
        let binary = "";
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        return btoa(binary);
    }

    // .bat "poliglota": o cmd so executa ate o exit /b; o script do PowerShell
    // vai depois do marcador, em texto, e o PowerShell le o proprio .bat (caminho
    // pela variavel de ambiente, sem problema com aspa no nome da pasta). Antes ia
    // tudo em -EncodedCommand numa linha so, que passa de 32767 caracteres com
    // ~55 apps (o Windows recusa: "O sistema nao pode executar o programa").
    // Roda como comando (scriptblock), nao como arquivo .ps1: a politica de
    // execucao nao se aplica e nao precisa de Unblock-File nem bypass.
    // RC guardado antes do pause: quem roda o .bat por automacao recebe 1
    // quando algum app falhou.
    function batDoScript(script) {
        const MARCA = "<#WGTK#>";
        const ler = "$t = [IO.File]::ReadAllText($env:WGTK_BAT); & ([scriptblock]::Create($t.Substring($t.IndexOf('<#WG' + 'TK#>') + 8)))";
        return `@echo off\r\nset "WGTK_BAT=%~f0"\r\npowershell -NoProfile -Command "${ler}"\r\nset "RC=%ERRORLEVEL%"\r\npause\r\nexit /b %RC%\r\n${MARCA}\r\n${script.replace(/\r?\n/g, "\r\n")}`;
    }

    function downloadScript() {
        // .bat nao e governado pela politica de execucao do PowerShell: o arquivo
        // baixado funciona de primeira (ver batDoScript).
        const nome = atualizando() ? "win-atualizar.bat" : "win-auto.bat";
        baixarArquivo(batDoScript(el.scriptOutput.value), nome, "text/plain;charset=utf-8");
        mostrarPosDownload("bat", nome);
    }

    // --- Depois do download (M01) -------------------------------------------
    // O aviso do Windows e onde mais se desiste: logo abaixo do botao, so depois
    // do clique, o que clicar. E a origem, contra arquivo falso com o mesmo nome.
    const POS_DOWNLOAD = {
        exe: (nome) => [
            ["strong", `Pronto! Agora abra o arquivo ${nome} (está na pasta Downloads).`],
            ["", " Só abra se ele veio de winget.caiomartin.dev. O Windows vai mostrar "],
            ["strong", "“O Windows protegeu o computador”"],
            ["", ". O aviso aparece porque o arquivo é novo e não tem certificado pago. Clique em "],
            ["strong", "Mais informações"], ["", " e depois em "], ["strong", "Executar assim mesmo"],
            ["", ". Em seguida, clique em "], ["strong", "Sim"], ["", " no pedido de administrador."],
        ],
        bat: (nome) => [
            ["strong", `Pronto! Agora abra o arquivo ${nome} (pasta Downloads).`],
            ["", " Só abra se ele veio de winget.caiomartin.dev. Se o Windows perguntar "],
            ["strong", "“O fornecedor não pôde ser verificado”"],
            ["", ", clique em "], ["strong", "Executar"], ["", ". Depois, "], ["strong", "Sim"],
            ["", " no pedido de administrador."],
        ],
    };

    // O que o leitor de tela ouve ao baixar, por formato: so .exe e .bat sao
    // executados com dois cliques; o .ps1 roda pelo PowerShell e o .json nao roda.
    const ANUNCIO_DOWNLOAD = {
        exe: "Download iniciado. Abra o arquivo na pasta Downloads. Se o Windows avisar, clique em Mais informações e depois em Executar assim mesmo.",
        bat: "Download iniciado. Abra o arquivo na pasta Downloads. Se o Windows perguntar, clique em Executar.",
        ps1: "Download iniciado. Na pasta Downloads, clique com o botão direito no arquivo e escolha Executar com o PowerShell.",
        json: "Download iniciado. O arquivo não é executado: use-o no comando winget import, como mostra esta aba.",
    };

    function mostrarPosDownload(fmt, nome) {
        const botao = fmt === "exe" ? el.downloadExeBtn : el.downloadBtn;
        let caixa = document.getElementById(`posDownload-${fmt}`);
        if (!caixa) {
            caixa = document.createElement("div");
            caixa.className = "pos-download";
            caixa.id = `posDownload-${fmt}`;
            botao.after(caixa);
        }
        caixa.textContent = "";
        const p = document.createElement("p");
        POS_DOWNLOAD[fmt](nome).forEach(([tag, texto]) => {
            const no = tag ? document.createElement(tag) : document.createTextNode(texto);
            if (tag) no.textContent = texto;
            p.appendChild(no);
        });
        caixa.appendChild(p);
        caixa.hidden = false;
        anunciar(ANUNCIO_DOWNLOAD[fmt]);
    }

    function esconderPosDownload() {
        document.querySelectorAll(".pos-download").forEach((c) => { c.hidden = true; });
    }

    // --- Formatos de download ------------------------------------------------
    // Alem do .exe (ver downloadExe) e do .bat (duplo clique), o painel oferece:
    //   .ps1  -> para quem versiona/edita o script antes de rodar
    //   .json -> consumido por "winget import", o formato nativo da Microsoft

    function baixarArquivo(conteudo, nome, mime) {
        const blob = new Blob([conteudo], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = nome;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function downloadPs1() {
        // BOM UTF-8: sem ele o PowerShell 5.1 (padrao do Windows) le o arquivo
        // como ANSI e os acentos das mensagens viram lixo no console.
        baixarArquivo("\ufeff" + el.scriptOutput.value, atualizando() ? "win-atualizar.ps1" : "win-auto.ps1",
                      "text/plain;charset=utf-8");
        anunciar(ANUNCIO_DOWNLOAD.ps1);
    }

    function buildWingetImport() {
        // Formato aceito por "winget import -i arquivo.json".
        // Fontes diferentes (winget x msstore) exigem blocos Sources separados.
        const chosen = appsGeraveis();
        const porFonte = new Map();
        chosen.forEach((app) => {
            const fonte = app.source || "winget";
            if (!porFonte.has(fonte)) porFonte.set(fonte, []);
            const pacote = { PackageIdentifier: app.id };
            // O winget import so tem a versao por pacote (escopo, pasta e forcar nao existem nele).
            const o = opcoesAtivas(app);
            if (o && o.versao) pacote.Version = o.versao;
            porFonte.get(fonte).push(pacote);
        });

        const IDENTIFIER = { winget: "Microsoft.Winget.Source_8wekyb3d8bbwe",
                             msstore: "StoreEdgeFD" };
        const ARGUMENT = { winget: "https://cdn.winget.microsoft.com/cache",
                           msstore: "https://storeedgefd.dsx.mp.microsoft.com/v9.0" };

        return JSON.stringify({
            "$schema": "https://aka.ms/winget-packages.schema.2.0.json",
            CreationDate: new Date().toISOString(),
            Sources: [...porFonte.entries()].map(([fonte, pacotes]) => ({
                Packages: pacotes,
                SourceDetails: {
                    Argument: ARGUMENT[fonte] || ARGUMENT.winget,
                    Identifier: IDENTIFIER[fonte] || IDENTIFIER.winget,
                    Name: fonte,
                    Type: fonte === "msstore" ? "Microsoft.Rest" : "Microsoft.PreIndexed.Package",
                },
            })),
            WinGetVersion: "1.9.0",
        }, null, 2);
    }

    function downloadWingetImport() {
        baixarArquivo(buildWingetImport(), "winget-packages.json",
                      "application/json;charset=utf-8");
        anunciar(ANUNCIO_DOWNLOAD.json);
    }

    // --- Instalador .exe -------------------------------------------------------
    // O site e estatico, sem servidor para montar um .exe por pedido. O .exe
    // (compilado no CI a partir de stub/) e o MESMO arquivo
    // para todo mundo, e a lista de apps vai no NOME dele:
    //   win-auto_<versao "1"><modo s|i><mapa de bits base 32 dos codigos "n">.exe
    // Um arquivo unico acumula reputacao no antivirus/SmartScreen e pode ser
    // assinado. Formato espelhado em stub/config.go.
    const STUB_URL = "/src/assets/bin/winget-toolkit-stub.exe";

    // Programas do catalogo completo nao tem codigo "n": vao no fim do nome, um
    // por bloco "_<id em base 32>" (formato espelhado em stub/config.go). O
    // binario e o mesmo para todo mundo; so o nome muda.
    const ALFABETO_B32 = "abcdefghijklmnopqrstuvwxyz234567";
    const MAX_NOME_EXE = 200; // folga no caminho de 260 do Windows, com a pasta Downloads

    function idParaBase32(id) {
        const bytes = unescape(encodeURIComponent(String(id))); // UTF-8 (ids da Receita tem acento)
        let acc = 0, bits = 0, saida = "";
        for (let i = 0; i < bytes.length; i++) {
            acc = (acc << 8) | bytes.charCodeAt(i);
            bits += 8;
            while (bits >= 5) {
                saida += ALFABETO_B32[(acc >>> (bits - 5)) & 31];
                bits -= 5;
            }
            acc &= (1 << bits) - 1;
        }
        if (bits > 0) saida += ALFABETO_B32[(acc << (5 - bits)) & 31];
        return saida;
    }

    function nomeExe(apps, silent, extras = []) {
        const codigos = codificarApps(apps) || "0"; // sem app testado: nenhum bit ligado
        const blocos = extras.map((a) => `_${idParaBase32(a.id)}`).join("");
        return `win-auto_1${silent ? "s" : "i"}${codigos}${blocos}.exe`;
    }

    // Lista que nao cabe no nome vai colada no fim do .exe (formato espelhado em
    // stub/anexo.go): ids em UTF-8 separados por \n + tamanho (uint32 LE) + "WGTKEXT1".
    // So nesse caso o arquivo deixa de ser identico para todo mundo.
    const MAGICO_ANEXO = "WGTKEXT1";
    const MAX_EXTRAS_ANEXO = 2000;

    function montarAnexo(extras) {
        const corpo = new TextEncoder().encode(extras.map((a) => a.id).join("\n"));
        const saida = new Uint8Array(corpo.length + 4 + MAGICO_ANEXO.length);
        saida.set(corpo, 0);
        new DataView(saida.buffer).setUint32(corpo.length, corpo.length, true);
        saida.set(new TextEncoder().encode(MAGICO_ANEXO), corpo.length + 4);
        return saida;
    }

    // Opcoes por programa no fim do .exe (formato espelhado em stub/opcoes.go):
    // uma linha por programa com opcao, 5 campos separados por TAB:
    // id, escopo, letras (f forcar, i interativo), versao, pasta; depois o
    // tamanho (uint32 LE) e "WGTKOPT1". O "1" e a versao do bloco. Vai sempre por
    // ultimo (depois do anexo de ids) e so existe quando alguma opcao esta em uso.
    const MAGICO_OPCOES = "WGTKOPT1";

    function linhasDeOpcoes() {
        return appsGeraveis().map((app) => [app, opcoesAtivas(app)]).filter(([, o]) => o)
            .map(([app, o]) => [app.id, o.escopo, (o.forcar ? "f" : "") + (o.interativo ? "i" : ""), o.versao, o.local].join("\t"));
    }

    function montarOpcoes(linhas) {
        const corpo = new TextEncoder().encode(linhas.join("\n"));
        const saida = new Uint8Array(corpo.length + 4 + MAGICO_OPCOES.length);
        saida.set(corpo, 0);
        new DataView(saida.buffer).setUint32(corpo.length, corpo.length, true);
        saida.set(new TextEncoder().encode(MAGICO_OPCOES), corpo.length + 4);
        return saida;
    }

    function cabeNoNome(extras) {
        return nomeExe(appsTestados(), el.silentToggle.checked, extras).length <= MAX_NOME_EXE;
    }

    function extrasEscolhidos() {
        return appsGeraveis().filter((a) => a.extra);
    }

    // O .exe cabe se o nome do arquivo comporta todos os programas escolhidos.
    function exePossivel() {
        if (appsGeraveis().length === 0) return false;
        const extras = extrasEscolhidos();
        return extras.length <= MAX_EXTRAS_ANEXO;
    }

    async function downloadExe() {
        const botao = el.downloadExeBtn;
        const rotulo = botao.textContent;
        botao.disabled = true;
        botao.textContent = "Preparando...";
        try {
            const resp = await fetch(STUB_URL, { cache: "no-cache" });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const exe = new Uint8Array(await resp.arrayBuffer());
            const extras = extrasEscolhidos();
            let conteudo = exe, nome;
            if (cabeNoNome(extras)) {
                nome = nomeExe(appsTestados(), el.silentToggle.checked, extras);
            } else {
                // Nao cabe no nome: o nome leva so os testados e a lista vai no fim do arquivo.
                nome = nomeExe(appsTestados(), el.silentToggle.checked, []);
                const anexo = montarAnexo(extras);
                conteudo = new Uint8Array(exe.length + anexo.length);
                conteudo.set(exe, 0);
                conteudo.set(anexo, exe.length);
            }
            const linhasOpc = linhasDeOpcoes();
            if (linhasOpc.length) {
                const opc = montarOpcoes(linhasOpc);
                const junto = new Uint8Array(conteudo.length + opc.length);
                junto.set(conteudo, 0);
                junto.set(opc, conteudo.length);
                conteudo = junto;
            }
            baixarArquivo(conteudo, nome, "application/vnd.microsoft.portable-executable");
            botao.textContent = rotulo;
            mostrarPosDownload("exe", nome);
        } catch (err) {
            botao.textContent = "Falhou. Use o .bat";
            anunciar("Não deu para baixar o .exe. Use o .bat.");
            console.warn("instalador .exe indisponivel:", err);
            setTimeout(() => (botao.textContent = rotulo), 3000);
        } finally {
            botao.disabled = !exePossivel();
        }
    }

    // "Limpar tudo"/"Limpar selecao" (U04): limpa na hora e deixa desfazer por
    // 8 s ("Selecao limpa · Desfazer"). O foco vai para o Desfazer, que um
    // Enter ja resolve; qualquer outra mudanca na selecao descarta o desfazer.
    const DESFAZER_MS = 8000;
    let desfazer = null; // { antes, n, timer }
    let mudandoPeloDesfazer = false;

    function caixaDesfazer() {
        let caixa = document.getElementById("avisoDesfazer");
        if (!caixa) {
            caixa = document.createElement("div");
            caixa.id = "avisoDesfazer";
            caixa.className = "aviso-desfazer";
            caixa.hidden = true;
            caixa.innerHTML = '<span>Seleção limpa</span><span aria-hidden="true"> · </span><button type="button" class="link-btn" id="desfazerBtn">Desfazer</button>';
            document.body.appendChild(caixa);
        }
        if (!caixa.dataset.pronto) {
            caixa.dataset.pronto = "1";
            caixa.querySelector("button").addEventListener("click", desfazerLimpeza);
        }
        return caixa;
    }

    function clearSelection() {
        const n = appsSelecionados().length;
        if (n === 0) return;
        const antes = { selected: [...state.selected], extras: [...state.extras], avulsos: [...state.avulsos], opcoes: [...state.opcoes] };
        mudandoPeloDesfazer = true;
        state.selected.clear();
        state.extras.clear();
        state.avulsos.clear();
        aposMudarSelecao();
        mudandoPeloDesfazer = false;
        esconderDesfazer();
        const caixa = caixaDesfazer();
        caixa.hidden = false;
        desfazer = { antes, n, timer: setTimeout(esconderDesfazer, DESFAZER_MS) };
        anunciar(`Seleção limpa: ${n === 1 ? "1 programa saiu" : `${n} programas saíram`}. Para voltar, use Desfazer.`);
        focar(caixa.querySelector("button"));
    }

    function esconderDesfazer() {
        if (!desfazer) return;
        clearTimeout(desfazer.timer);
        desfazer = null;
        const caixa = document.getElementById("avisoDesfazer");
        const tinhaFoco = caixa && caixa.contains(document.activeElement);
        if (caixa) caixa.hidden = true;
        if (tinhaFoco) focar(tituloDaVista());
    }

    function desfazerLimpeza() {
        if (!desfazer) return;
        const { antes, n } = desfazer;
        state.selected = new Set(antes.selected);
        state.extras = new Map(antes.extras);
        state.avulsos = new Set(antes.avulsos);
        state.opcoes = new Map(antes.opcoes);
        mudandoPeloDesfazer = true;
        aposMudarSelecao();
        mudandoPeloDesfazer = false;
        const caixa = document.getElementById("avisoDesfazer");
        if (caixa && caixa.contains(document.activeElement)) focar(visivel(el.generateBtn) ? el.generateBtn : tituloDaVista());
        esconderDesfazer();
        anunciar(`Seleção de volta: ${n === 1 ? "1 programa" : `${n} programas`}.`);
    }

    // --- Link de selecao com selecao ja montada (B6) -------------------------
    // Abrir um ?s= nao apaga mais a lista da pessoa sem perguntar: uma faixa no
    // topo da pagina oferece Substituir, Juntar ou Manter a minha (sem confirm()).
    function perguntarLink(compartilhados, atuais, opcoesDoLink = new Map()) {
        const faixa = document.createElement("section");
        faixa.className = "faixa-link";
        faixa.id = "faixaLink";
        faixa.setAttribute("aria-label", "Link de seleção");
        const n = compartilhados.length;
        faixa.innerHTML = `
            <p class="faixa-link-texto" tabindex="-1">
                <strong>Este link traz ${n === 1 ? "1 programa" : `${n} programas`}.</strong>
                Você já tem ${atuais === 1 ? "1 programa" : `${atuais} programas`} na sua seleção.
                Substituir fica só com os do link; Juntar soma as duas listas.
            </p>
            <div class="faixa-link-acoes">
                <button type="button" class="btn btn-primary" data-escolha="substituir">Substituir</button>
                <button type="button" class="btn btn-ghost" data-escolha="juntar">Juntar</button>
                <button type="button" class="btn btn-ghost" data-escolha="manter">Manter a minha</button>
            </div>`;
        faixa.addEventListener("click", (e) => {
            const b = e.target.closest("[data-escolha]");
            if (!b) return;
            const escolha = b.dataset.escolha;
            faixa.remove();
            // A entrada da faixa no historico (x5): Manter sai dela; Substituir e
            // Juntar a reaproveitam como a entrada do painel.
            const naEntrada = Boolean(history.state && history.state.faixa);
            if (naEntrada && escolha === "manter") sairDaFaixaNoHistorico();
            else if (naEntrada) {
                try { history.replaceState({ interno: true, painel: true }, "", location.pathname); } catch { /* file:// */ }
            }
            if (escolha === "manter") {
                anunciar("Sua seleção ficou como estava.");
                focar(tituloDaVista());
                return;
            }
            if (escolha === "substituir") {
                state.selected = new Set();
                state.extras.clear();
                state.avulsos.clear();
                state.opcoes.clear();
            }
            compartilhados.forEach((a) => state.selected.add(a.id));
            aplicarOpcoesDoLink(opcoesDoLink);
            aposMudarSelecao();
            openPanel();
            anunciar(escolha === "substituir" ? `Seleção trocada pela do link. ${textoTotal()}` : `Listas juntadas. ${textoTotal()}`);
        });
        (document.querySelector("main") || document.body).prepend(faixa);
        // x5: Voltar do navegador fecha a faixa (como o painel, B8).
        try { history.pushState({ interno: true, faixa: true }, "", location.pathname); } catch { /* file:// */ }
        return faixa;
    }

    function sairDaFaixaNoHistorico() {
        if (!(history.state && history.state.faixa)) return;
        ignorarPopstate++;
        try { history.back(); } catch { ignorarPopstate--; }
        setTimeout(() => {
            if (ignorarPopstate === 0) return;
            ignorarPopstate = 0;
            depoisDoVoltar.splice(0).forEach((fn) => fn());
        }, 1000);
    }

    // x5: as faixas do ?s= so valem na tela em que apareceram. Trocar de aba,
    // rota, busca ou abrir/fechar o painel fecha todas (a do B6 vale "Manter").
    function fecharFaixasDoLink(opcoes = {}) {
        const faixas = document.querySelectorAll("#faixaLink, #faixaCompartilhada");
        if (!faixas.length) return false;
        const tinhaPergunta = Boolean(document.querySelector("#faixaLink"));
        faixas.forEach((f) => f.remove());
        if (opcoes.peloHistorico) return tinhaPergunta;
        if (opcoes.paraPainel && history.state && history.state.faixa) {
            // O painel abre por cima: a entrada da faixa vira a dele (um back()
            // aqui levaria junto a entrada que o openPanel cria em seguida).
            try { history.replaceState({ interno: true, painel: true }, "", location.pathname); } catch { /* file:// */ }
        } else {
            sairDaFaixaNoHistorico();
        }
        return tinhaPergunta;
    }

    function bindEvents() {
        el.search.addEventListener("input", (e) => {
            const antes = state.query.trim().length > 0;
            const tinhaPacote = Boolean(state.pack);
            state.query = e.target.value;
            state.pack = null;
            if (!el.panel.hidden) { el.panel.hidden = true; desmarcarPainelNoHistorico(); }
            // As abas so mudam ao entrar ou sair da busca, nao a cada tecla.
            if (tinhaPacote || antes !== (state.query.trim().length > 0)) renderTabs();
            renderVista();
        });
        el.clearBtn.addEventListener("click", clearSelection);
        el.clearSelBtn.addEventListener("click", clearSelection);
        // Busca sem resultado: limpa o termo e volta para a categoria atual.
        el.emptyLimpar.addEventListener("click", () => {
            state.query = "";
            el.search.value = "";
            renderTabs();
            renderVista();
            el.search.focus();
        });
        el.tabs.addEventListener("scroll", marcarAbasCortadas, { passive: true });
        window.addEventListener("resize", marcarAbasCortadas);

        el.generateBtn.addEventListener("click", openPanel);
        el.packVoltar.addEventListener("click", fecharPacote);
        el.packAdicionarBtn.addEventListener("click", () => {
            const pack = pacoteAberto();
            const apps = appsPorId(pack.apps);
            marcarPacote(apps, !apps.every((a) => state.selected.has(a.id)), pack);
        });
        el.packInstalarBtn.addEventListener("click", () => {
            marcarPacote(appsPorId(pacoteAberto().apps), true, pacoteAberto());
            openPanel();
        });
        el.panelClose.addEventListener("click", closePanel);
        el.addMoreBtn.addEventListener("click", closePanel);
        document.addEventListener("keydown", (e) => {
            if (e.key !== "Escape") return;
            if (!el.panel.hidden) closePanel();
        });
        el.fmtTabs.addEventListener("click", (e) => {
            const tab = e.target.closest(".fmt-tab");
            if (tab) trocarFormato(tab.dataset.fmt);
        });
        el.fmtTabs.addEventListener("keydown", (e) => teclasDoGrupo(e, ".fmt-tab", (t) => trocarFormato(t.dataset.fmt)));
        el.modoToggle.addEventListener("keydown", (e) => teclasDoGrupo(e, "[data-modo]", (b) => trocarModo(b.dataset.modo)));
        el.copyBtn.addEventListener("click", copyScript);
        el.copyJsonBtn.addEventListener("click", () =>
            copiar(el.jsonOutput.value, el.copyJsonBtn, el.jsonOutput));
        el.downloadBtn.addEventListener("click", downloadScript);
        el.downloadExeBtn.addEventListener("click", downloadExe);
        el.downloadPs1Btn.addEventListener("click", downloadPs1);
        el.downloadJsonBtn.addEventListener("click", downloadWingetImport);
        el.silentToggle.addEventListener("change", () => {
            el.scriptOutput.value = buildScript();
        });
        [el.agendarToggle].forEach((t) => t.addEventListener("change", () => {
            if (!el.panel.hidden) preencherPainel();
        }));
        el.shareBtn.addEventListener("click", copiarLink);
        ligarOpcoesDoPainel();
        ligarImportar();
        ligarCompartilhar();
        el.modoToggle.addEventListener("click", (e) => {
            const b = e.target.closest("[data-modo]");
            if (b) trocarModo(b.dataset.modo);
        });
        window.addEventListener("popstate", () => {
            // Volta que o proprio site pediu ao fechar o painel: ja tratada.
            if (ignorarPopstate > 0) {
                ignorarPopstate--;
                if (ignorarPopstate === 0) depoisDoVoltar.splice(0).forEach((fn) => fn());
                return;
            }
            // Voltar com o painel aberto so fecha o painel (B8).
            if (!el.panel.hidden) { closePanel({ peloHistorico: true }); return; }
            // Voltar com a faixa do ?s= a vista so fecha a faixa (x5).
            if (fecharFaixasDoLink({ peloHistorico: true })) {
                anunciar("Aviso do link fechado. Sua seleção ficou como estava.");
                focar(tituloDaVista());
                return;
            }
            aplicarRota(rotaDoEndereco(location.pathname));
            focar(tituloDaVista());
        });
        // Selecao igual em todas as abas e ao voltar do cache do navegador.
        window.addEventListener("storage", (e) => {
            if (e.key === null || e.key === STORAGE_KEY || e.key === EXTRAS_KEY || e.key === AVULSOS_KEY || e.key === OPCOES_KEY) recarregarSelecao(false);
        });
        window.addEventListener("pageshow", (e) => {
            if (e.persisted) recarregarSelecao(true);
        });
        el.themeToggle.addEventListener("click", toggleTheme);
    }


    // Parametros aceitos no endereco:
    //   ?s=<codigos>     link de selecao compartilhada (?apps= tambem): troca a selecao e abre a
    //                    tela de instalacao
    //   &o=<opcoes>      opcoes por programa do link (ver codificarOpcoes em apps.js)
    //   ?q=<termo>       busca (formulario das paginas de programa e da 404)
    //   ?instalar=1      abre a tela de instalacao (link "Gerar instalador"
    //                    das paginas de programa)
    function lerParametros() {
        const p = new URLSearchParams(location.search);
        // ?s= e o formato atual; ?apps= ficou dos primeiros links compartilhados.
        const codigos = p.get("s") || p.get("apps");
        const compartilhados = codigos ? decodificarApps(codigos) : [];
        const busca = (p.get("q") || "").slice(0, 80);
        const instalar = p.has("instalar");
        const veioLink = p.has("s") || p.has("apps");
        const opcoes = decodificarOpcoes(p.get("o") || "");
        if (p.has("s") || p.has("apps") || p.has("q") || instalar) {
            try { history.replaceState(null, "", location.pathname); } catch { /* file:// */ }
        }
        return { compartilhados, busca, instalar, veioLink, opcoes };
    }

    function init() {
        initTheme();
        if (el.anoAtual) el.anoAtual.textContent = String(new Date().getFullYear());
        const r = rotaDoEndereco(location.pathname);
        state.category = r.category;
        state.pack = r.pack;
        document.title = tituloDe(...paginaDoEstado());
        const { compartilhados, busca, instalar, veioLink, opcoes: opcoesN } = lerParametros();
        const opcoesDoLink = opcoesDoLinkPorId(compartilhados, opcoesN);
        if (podarSelecao()) saveSelection();
        let perguntar = false;
        let recebida = false; // M07: link aberto sem selecao anterior
        if (compartilhados.length) {
            recebida = appsSelecionados().length === 0;
            // So pergunta se o link apagaria algo da selecao atual (B6).
            const doLink = new Set(compartilhados.map((a) => a.id));
            const atuais = appsSelecionados();
            if (atuais.every((a) => doLink.has(a.id))) {
                state.selected = doLink;
                aplicarOpcoesDoLink(opcoesDoLink);
                saveSelection();
            } else {
                perguntar = atuais.length;
            }
        }
        if (busca) {
            state.query = busca;
            el.search.value = busca;
        }
        renderTabs();
        renderVista();
        updateCount();
        bindEvents();
        prepararAcessibilidade();
        if (perguntar) {
            perguntarLink(compartilhados, perguntar, opcoesDoLink);
            focar(document.querySelector("#faixaLink .faixa-link-texto"));
        } else if (compartilhados.length || (instalar && appsSelecionados().length)) {
            openPanel();
            if (recebida && !el.panel.hidden) avisarListaRecebida(compartilhados.length);
        }
        if (veioLink && !compartilhados.length) avisarLinkInvalido();
    }

    // --- Importar lista ------------------------------------------------------------
    // Arquivo do "winget export" (.json) ou IDs colados. Cada ID e conferido
    // com a lista testada (vira selecao normal) e com o catalogo completo (vira
    // extra, como a busca). Nada sai do navegador. ID com caractere fora do
    // formato do winget, ou que nao existe, e recusado e listado no resumo.
    let importarArquivo = null; // { nome, itens } do arquivo escolhido
    let importarOrigem = null; // quem abriu (o foco volta para ele)
    const MAX_RESUMO_NAO_ENCONTRADOS = 30;

    function importarEl(id) { return document.getElementById(id); }

    function abrirImportar(origem) {
        const dlg = importarEl("importarDialog");
        if (!dlg) return;
        importarOrigem = origem || null;
        importarEl("importarResumo").hidden = true;
        if (typeof dlg.showModal === "function") {
            if (!dlg.open) dlg.showModal();
        } else {
            dlg.setAttribute("open", "");
        }
        focar(importarEl("importarEscolher"));
        if (typeof fetch === "function") carregarIndice().catch(() => {}); // ja deixa o catalogo completo pronto
    }

    function fecharImportar() {
        const dlg = importarEl("importarDialog");
        if (!dlg) return;
        if (typeof dlg.close === "function") { if (dlg.open) dlg.close(); } else dlg.removeAttribute("open");
        if (importarOrigem && visivel(importarOrigem)) focar(importarOrigem);
        importarOrigem = null;
    }

    function mostrarResumoImportar(partes, erro) {
        const caixa = importarEl("importarResumo");
        caixa.hidden = false;
        caixa.classList.toggle("importar-erro", Boolean(erro));
        caixa.setAttribute("role", erro ? "alert" : "status");
        caixa.textContent = "";
        partes.forEach((p) => {
            const no = document.createElement("p");
            no.textContent = p;
            caixa.appendChild(no);
        });
        return caixa;
    }

    // Nome de ID de fora para mostrar: so texto, sem controle, curto.
    function idParaMostrar(id) {
        const limpo = String(id).replace(TEXTO_PERIGOSO, "").trim();
        return limpo.length > 60 ? limpo.slice(0, 60) + "…" : (limpo || "(vazio)");
    }

    function idImportavel(id) {
        return typeof id === "string" && id.length <= 100 && ID_WINGET.test(id) && !/[<>"'`$\\]/.test(id);
    }

    async function lerArquivoImportar(arquivo) {
        if (!arquivo) return;
        if (arquivo.size > MAX_IMPORTAR_BYTES) {
            mostrarResumoImportar(["O arquivo é grande demais (máximo 2 MB)."], true);
            return;
        }
        const bytes = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(new Uint8Array(r.result));
            r.onerror = () => reject(r.error);
            r.readAsArrayBuffer(arquivo);
        }).catch(() => null);
        if (!bytes) { mostrarResumoImportar(["Não consegui ler o arquivo."], true); return; }
        const { itens, erro } = lerImportacao(textoDeBytes(bytes));
        const info = importarEl("importarArquivoInfo");
        if (erro || itens.length === 0) {
            importarArquivo = null;
            info.hidden = true;
            mostrarResumoImportar([erro || "Não achei nenhum programa neste arquivo."], true);
            return;
        }
        importarArquivo = { nome: arquivo.name, itens };
        const comVersao = itens.filter((i) => versaoValida(i.versao) && !/^unknown$/i.test(i.versao)).length;
        info.hidden = false;
        info.textContent = `Arquivo ${idParaMostrar(arquivo.name)}: ${itens.length} programa${itens.length === 1 ? "" : "s"}` +
            (comVersao ? `, ${comVersao} com versão` : "") + ".";
        importarEl("importarResumo").hidden = true;
        anunciar(info.textContent);
    }

    async function executarImportacao() {
        const itens = [...(importarArquivo ? importarArquivo.itens : []), ...lerImportacao(importarEl("importarTexto").value).itens];
        if (itens.length === 0) {
            mostrarResumoImportar(["Escolha um arquivo do winget export ou cole os IDs dos pacotes."], true);
            return;
        }
        const botao = importarEl("importarIr");
        botao.disabled = true;
        mostrarResumoImportar(["Conferindo com o catálogo do winget..."], false);
        let indice = null;
        let indiceFalhou = false;
        try {
            indice = typeof fetch === "function" ? await carregarIndice() : null;
            indiceFalhou = !indice;
        } catch { indiceFalhou = true; }
        botao.disabled = false;
        const doIndice = new Map((indice || []).map((a) => [a.id.toLowerCase(), a]));
        const curados = new Map(APPS.map((a) => [a.id.toLowerCase(), a]));
        const manter = importarEl("importarVersoes").checked;
        const nao = [];
        const vistos = new Set();
        let adicionados = 0, jaTinha = 0, versoes = 0, versoesRecusadas = 0;
        itens.forEach((item) => {
            if (!idImportavel(item.id)) { nao.push(`${idParaMostrar(item.id)} (ID inválido)`); return; }
            const chave = item.id.toLowerCase();
            if (vistos.has(chave)) return;
            vistos.add(chave);
            const app = curados.get(chave) || doIndice.get(chave);
            if (!app) {
                nao.push(`${idParaMostrar(item.id)} (${indiceFalhou ? "não está na lista testada e o catálogo completo não carregou" : "não existe no catálogo do winget"})`);
                return;
            }
            if (state.selected.has(app.id)) jaTinha++;
            else adicionados++;
            state.selected.add(app.id);
            state.avulsos.add(app.id);
            if (app.extra) state.extras.set(app.id, app);
            // "Unknown" e o que o winget export escreve quando nao sabe a versao instalada.
            if (manter && item.versao && !/^unknown$/i.test(item.versao)) {
                if (versaoValida(item.versao)) {
                    state.opcoes.set(app.id, normalizarOpcoes({ ...normalizarOpcoes(state.opcoes.get(app.id)), versao: item.versao }));
                    versoes++;
                } else versoesRecusadas++;
            }
        });
        aposMudarSelecao();
        const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
        let linha = `${pl(adicionados, "adicionado", "adicionados")}`;
        if (jaTinha) linha += `, ${pl(jaTinha, "já estava na seleção", "já estavam na seleção")}`;
        linha += `, ${pl(nao.length, "não encontrado", "não encontrados")}`;
        if (nao.length) {
            linha += ": " + nao.slice(0, MAX_RESUMO_NAO_ENCONTRADOS).join(", ");
            if (nao.length > MAX_RESUMO_NAO_ENCONTRADOS) linha += ` e mais ${nao.length - MAX_RESUMO_NAO_ENCONTRADOS}`;
        }
        const partes = [linha + "."];
        if (manter && versoes) partes.push(`Versões do arquivo mantidas em ${pl(versoes, "programa", "programas")} (dá para mudar em Opções, na lista de selecionados).`);
        if (versoesRecusadas) partes.push(`${pl(versoesRecusadas, "versão do arquivo ficou de fora", "versões do arquivo ficaram de fora")}: formato não aceito.`);
        const caixa = mostrarResumoImportar(partes, false);
        if (adicionados + jaTinha > 0) {
            const ir = document.createElement("button");
            ir.type = "button";
            ir.className = "btn btn-primary";
            ir.textContent = "Ver o instalador";
            ir.addEventListener("click", () => { fecharImportar(); openPanel(); });
            caixa.appendChild(ir);
        }
        importarEl("importarTexto").value = "";
        importarArquivo = null;
        importarEl("importarArquivoInfo").hidden = true;
        importarEl("importarArquivo").value = "";
        anunciar(partes.join(" "));
    }

    function ligarImportar() {
        const dlg = importarEl("importarDialog");
        if (!dlg) return;
        [importarEl("importarBtn"), importarEl("importarPainelBtn")].forEach((b) => {
            if (b) b.addEventListener("click", () => abrirImportar(b));
        });
        importarEl("importarFechar").addEventListener("click", fecharImportar);
        importarEl("importarCancelar").addEventListener("click", fecharImportar);
        importarEl("importarIr").addEventListener("click", executarImportacao);
        importarEl("importarEscolher").addEventListener("click", () => importarEl("importarArquivo").click());
        importarEl("importarArquivo").addEventListener("change", (e) => lerArquivoImportar(e.target.files[0]));
        // Clicar no fundo do dialogo (fora da caixa) fecha; Esc ja fecha sozinho.
        dlg.addEventListener("click", (e) => { if (e.target === dlg) fecharImportar(); });
        dlg.addEventListener("close", () => { importarOrigem = null; });
        // Arrastar o arquivo: na caixa, ou em qualquer lugar da pagina (o navegador
        // abriria o arquivo no lugar do site).
        const temArquivo = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
        const solta = importarEl("importarSolta");
        window.addEventListener("dragover", (e) => {
            if (!temArquivo(e)) return;
            e.preventDefault();
            solta.classList.add("arrastando");
        });
        window.addEventListener("dragleave", (e) => { if (!e.relatedTarget) solta.classList.remove("arrastando"); });
        window.addEventListener("drop", (e) => {
            if (!temArquivo(e)) return;
            e.preventDefault();
            solta.classList.remove("arrastando");
            if (!dlg.open) abrirImportar(null);
            lerArquivoImportar(e.dataTransfer.files[0]);
        });
    }

    // Titulos que recebem o foco ao trocar de tela (U02) e o roving tabindex
    // das abas de formato e do Instalar/Atualizar (U09).
    function prepararAcessibilidade() {
        regiaoAnuncio();
        [el.panelTitle, el.packDetailTitle, el.gridTitle, el.home.querySelector("h1"), el.packsView.querySelector("h1")]
            .forEach((h) => { if (h) h.setAttribute("tabindex", "-1"); });
        const ativa = el.fmtTabs.querySelector(".fmt-tab.active");
        el.fmtTabs.querySelectorAll(".fmt-tab").forEach((t) => { t.tabIndex = t === ativa ? 0 : -1; });
        el.modoToggle.querySelectorAll("[data-modo]").forEach((b) => {
            b.tabIndex = b.getAttribute("aria-checked") === "true" ? 0 : -1;
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        init();
        el.wingetRetry.addEventListener("click", () => { indicePromessa = null; renderGrid(); });
        // Baixa o indice com a pagina ociosa: na primeira busca ele ja esta aqui.
        if (typeof fetch === "function") setTimeout(() => carregarIndice().catch(() => {}), 2000);
    });
})();
