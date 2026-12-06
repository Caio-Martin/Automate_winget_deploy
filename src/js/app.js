(function () {
    "use strict";

    const STORAGE_KEY = "winget-toolkit-selection";
    const THEME_KEY = "winget-toolkit-theme";

    // --- Origem dos icones ---------------------------------------------------
    // Publicado, os icones sao servidos do proprio repositorio na branch main
    // via jsDelivr. Usamos o CDN e nao o raw.githubusercontent porque este
    // ultimo e limitado por taxa e nao foi feito para trafego de producao.
    //
    // A pipeline de deploy substitui "@main" pelo SHA do commit publicado, de
    // modo que cada versao do site tenha sua propria URL de icone e o cache do
    // CDN nunca devolva uma imagem desatualizada.
    const REMOTE_ICON_BASE =
        "https://cdn.jsdelivr.net/gh/Caio-Martin/Automate_winget_deploy@main/src/assets/apps/";
    const LOCAL_ICON_BASE = "src/assets/apps/";

    // Abrindo o arquivo direto (file://) ou servindo em localhost, usa os PNGs
    // do disco: da para trabalhar offline e ver a troca de um icone na hora.
    const isLocal =
        location.protocol === "file:" ||
        /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    const ICON_BASE = isLocal ? LOCAL_ICON_BASE : REMOTE_ICON_BASE;

    const TAB_ICONS = {
        home: '<path d="M3 9.5 12 3l9 6.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V9.5z"></path>',
        star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>',
        globe: '<circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>',
        tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>',
        code: '<polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline>',
        chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>',
        film: '<rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line><line x1="2" y1="7" x2="7" y2="7"></line><line x1="2" y1="17" x2="7" y2="17"></line><line x1="17" y1="17" x2="22" y2="17"></line><line x1="17" y1="7" x2="22" y2="7"></line>',
        grid: '<rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect>',
    };

    function tabIconSvg(name) {
        const inner = TAB_ICONS[name] || TAB_ICONS.grid;
        return `<svg class="tab-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    }

    const state = {
        selected: new Set(loadSelection()),
        category: "home",
        query: "",
    };

    const el = {
        tabs: document.getElementById("categoryTabs"),
        grid: document.getElementById("appGrid"),
        home: document.getElementById("homeView"),
        packGrid: document.getElementById("packGrid"),
        destaqueGrid: document.getElementById("destaqueGrid"),
        catChips: document.getElementById("categoryChips"),
        search: document.getElementById("searchInput"),
        count: document.getElementById("selectedCount"),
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
        catalogStats: document.getElementById("catalogStats"),
        categoryBtn: document.getElementById("categoryBtn"),
        categoryBtnValue: document.getElementById("categoryBtnValue"),
        categoryMenu: document.getElementById("categoryMenu"),
        anoAtual: document.getElementById("anoAtual"),
        // Tela "seus apps estao prontos"
        fmtTabs: document.getElementById("fmtTabs"),
        jsonOutput: document.getElementById("jsonOutput"),
        copyJsonBtn: document.getElementById("copyJsonBtn"),
        selApps: document.getElementById("selApps"),
        selAppsTitle: document.getElementById("selAppsTitle"),
        addMoreBtn: document.getElementById("addMoreBtn"),
    };

    const CHECK_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';

    function loadSelection() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    }

    function saveSelection() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.selected]));
        } catch {
            /* localStorage indisponível, ignora */
        }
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

    // Grupos do campo "Categoria" (antes das abas). Categoria nova que nao
    // estiver aqui cai em "Outras", entao o campo nunca esconde uma categoria.
    const GRUPOS_CATEGORIA = [
        { label: "Dia a dia", keys: ["essential", "browsers", "comm"] },
        { label: "Trabalho", keys: ["utilities", "dev"] },
        { label: "Lazer", keys: ["media"] },
    ];

    // Monta o menu agrupado. Botoes comuns (role=menuitem): aparecem em print,
    // video e em qualquer sistema com o mesmo visual, o que um <select> nativo
    // nao garante.
    function montarCampoCategoria() {
        const menu = el.categoryMenu;
        menu.innerHTML = "";
        const porChave = new Map(CATEGORIES.map((c) => [c.key, c]));
        const usadas = new Set(["all"]);
        const grupos = [{ label: "Navegar", cats: [{ key: "home", label: "Início", icon: "home" },
                                                    { key: "all", label: "Todos os apps", icon: "grid" }] }];
        GRUPOS_CATEGORIA.forEach((g) => {
            const cats = g.keys.map((k) => porChave.get(k)).filter(Boolean);
            cats.forEach((c) => usadas.add(c.key));
            grupos.push({ label: g.label, cats });
        });
        const outras = CATEGORIES.filter((c) => !usadas.has(c.key));
        if (outras.length) grupos.push({ label: "Outras", cats: outras });

        grupos.filter((g) => g.cats.length).forEach((g) => {
            const bloco = document.createElement("div");
            bloco.className = "cat-menu-group";
            bloco.setAttribute("role", "group");
            bloco.setAttribute("aria-label", g.label);
            const titulo = document.createElement("span");
            titulo.className = "cat-menu-title";
            titulo.textContent = g.label;
            bloco.appendChild(titulo);
            g.cats.forEach((c) => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "cat-menu-item";
                b.setAttribute("role", "menuitem");
                b.dataset.cat = c.key;
                b.innerHTML = `${tabIconSvg(c.icon)}<span>${escapeHtml(c.label)}</span>`;
                b.addEventListener("click", () => {
                    fecharMenuCategoria();
                    irPara(c.key);
                });
                bloco.appendChild(b);
            });
            menu.appendChild(bloco);
        });
    }

    function abrirMenuCategoria(abrir) {
        el.categoryMenu.hidden = !abrir;
        el.categoryBtn.setAttribute("aria-expanded", String(abrir));
        if (abrir) {
            const ativo = el.categoryMenu.querySelector(".cat-menu-item.active") ||
                el.categoryMenu.querySelector(".cat-menu-item");
            if (ativo) ativo.focus();
        }
    }

    function fecharMenuCategoria() {
        if (!el.categoryMenu.hidden) abrirMenuCategoria(false);
    }

    function nomeCategoria(chave) {
        if (chave === "home") return "Início";
        if (chave === "all") return "Todos os apps";
        const c = CATEGORIES.find((x) => x.key === chave);
        return c ? c.label : "Início";
    }

    function renderTabs() {
        const buscandoAgora = state.query.trim().length > 0;
        el.categoryBtnValue.textContent = buscandoAgora ? "Busca" : nomeCategoria(state.category);
        el.categoryMenu.querySelectorAll(".cat-menu-item").forEach((b) => {
            b.classList.toggle("active", !buscandoAgora && b.dataset.cat === state.category);
        });
        el.tabs.innerHTML = "";
        const searching = state.query.trim().length > 0;
        const abas = [{ key: "home", label: "Início", icon: "home" }, ...CATEGORIES];
        abas.forEach((cat) => {
            const btn = document.createElement("button");
            btn.className = "tab" + (!searching && cat.key === state.category ? " active" : "");
            btn.type = "button";
            // Sem icone: o menu "Categoria" ja mostra os icones, e assim todas as
            // abas cabem numa linha ao lado do campo e do botao Instalar.
            btn.innerHTML = `<span>${escapeHtml(cat.label)}</span>`;
            btn.addEventListener("click", () => {
                irPara(cat.key);
            });
            el.tabs.appendChild(btn);
        });
        marcarAbasCortadas();
    }

    function marcarAbasCortadas() {
        const t = el.tabs;
        t.classList.toggle("tem-mais", t.scrollWidth - t.scrollLeft > t.clientWidth + 2);
    }

    function irPara(categoria) {
        state.category = categoria;
        state.query = "";
        el.search.value = "";
        el.panel.hidden = true;
        renderTabs();
        renderVista();
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    // A home e a grade sao mutuamente exclusivas: busca ou categoria mostram a
    // grade; "Inicio" sem busca mostra os destaques.
    function renderVista() {
        const buscando = state.query.trim().length > 0;
        const naHome = state.category === "home" && !buscando;
        el.home.hidden = !naHome;
        el.grid.hidden = naHome;
        if (naHome) {
            el.emptyState.hidden = true;
            renderHome();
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

    // Ordem copiada do site de referência: categorias em chips no topo, depois os
    // apps em destaque e por ultimo os pacotes.
    function renderHome() {
        renderCategoryChips();
        renderDestaques();
        renderPacks();
    }

    function criarIcone(app) {
        const img = document.createElement("img");
        img.src = ICON_BASE + cssSafe(app.id) + ".png";
        img.alt = "";
        img.loading = "lazy";
        ligarFallbackIcone(img, app);
        return img;
    }

    const PACK_PREVIA = 5;

    function renderPacks() {
        el.packGrid.innerHTML = "";
        PACKS.forEach((pack) => {
            const apps = appsPorId(pack.apps);
            const todosMarcados = apps.length > 0 && apps.every((a) => state.selected.has(a.id));
            const resto = apps.length - PACK_PREVIA;

            const card = document.createElement("article");
            card.className = "pack-card" + (todosMarcados ? " selected" : "");
            card.innerHTML = `
                <div class="pack-head">
                    ${tabIconSvg(pack.icon)}
                    <h3>${escapeHtml(pack.label)}</h3>
                </div>
                <p class="pack-desc">${escapeHtml(pack.desc)}</p>
                <ul class="pack-list"></ul>
                ${resto > 0 ? `<span class="pack-more">+${resto} mais</span>` : ""}
                <div class="pack-foot">
                    <span class="pack-count">${apps.length} apps</span>
                    <button class="btn btn-sm" type="button">${todosMarcados ? "Remover" : "Adicionar"}</button>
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

            card.querySelector("button").addEventListener("click", () => {
                const marcar = !todosMarcados;
                apps.forEach((a) => {
                    if (marcar) state.selected.add(a.id);
                    else state.selected.delete(a.id);
                });
                aposMudarSelecao();
            });

            el.packGrid.appendChild(card);
        });
    }

    // Fabricante a partir do Package Identifier ("Google.Chrome" -> "Google").
    // Apps da Microsoft Store tem id opaco (ex. 9NKSQGP7F2NH), sem fabricante.
    function fabricante(app) {
        if (app.source === "msstore" || !app.id.includes(".")) return "Microsoft Store";
        return app.id.split(".")[0];
    }

    // Card compacto no estilo "Trending Apps" do site de referência: icone, nome e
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

    // --- Selecao no padrao do site de referência ---------------------------------------
    // Botao redondo no canto do card: vazio (so o aro) quando livre, cheio com
    // um check quando marcado; o card ganha borda na cor de destaque. Diferente
    // do site de referência, clicar em qualquer ponto do card tambem marca, porque aqui
    // nao existe pagina de detalhe do app para o clique levar.
    function botaoSelecao(app) {
        return `<button type="button" class="sel-check" aria-pressed="false"
                    aria-label="Selecionar ${escapeHtml(app.name)}">${CHECK_SVG}</button>`;
    }

    function ligarSelecao(card, app) {
        aplicarEstadoCard(card, state.selected.has(app.id));
        card.addEventListener("click", (e) => {
            if (e.target.closest("a")) return;
            alternarApp(app.id);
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
        if (vai) state.selected.add(id);
        else state.selected.delete(id);
        aposMudarSelecao();
    }

    function aposMudarSelecao() {
        saveSelection();
        document.querySelectorAll("[data-app-id]").forEach((c) => {
            aplicarEstadoCard(c, state.selected.has(c.dataset.appId));
        });
        if (!el.home.hidden) renderPacks();
        updateCount();
        if (!el.panel.hidden) preencherPainel();
    }

    function renderDestaques() {
        el.destaqueGrid.innerHTML = "";
        appsPorId(DESTAQUES).forEach((app) => {
            el.destaqueGrid.appendChild(criarCardMini(app));
        });
    }

    function renderCategoryChips() {
        el.catChips.innerHTML = "";
        CATEGORIES.filter((c) => c.key !== "all").forEach((cat) => {
            const btn = document.createElement("button");
            btn.className = "cat-chip";
            btn.type = "button";
            btn.innerHTML = `
                <span class="cat-chip-label">${escapeHtml(cat.label)}</span>
                ${tabIconSvg(cat.icon)}
            `;
            btn.addEventListener("click", () => irPara(cat.key));
            el.catChips.appendChild(btn);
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

    function matchesFilter(app) {
        const q = state.query.trim().toLowerCase();
        if (q) {
            // Com busca ativa, ignora a categoria selecionada e varre o catalogo inteiro.
            return app.name.toLowerCase().includes(q) ||
                app.desc.toLowerCase().includes(q) ||
                app.id.toLowerCase().includes(q);
        }
        return state.category === "all" || app.category === state.category;
    }

    // Se o CDN estiver fora do ar, ainda existe uma copia dos icones publicada
    // junto com o site: tenta ela antes de desistir. So depois das duas
    // falharem o card cai para as iniciais do nome.
    function ligarFallbackIcone(img, app) {
        let tentouLocal = ICON_BASE === LOCAL_ICON_BASE;
        img.addEventListener("error", function aoFalhar() {
            if (!tentouLocal) {
                tentouLocal = true;
                img.src = LOCAL_ICON_BASE + cssSafe(app.id) + ".png";
                return;
            }
            img.removeEventListener("error", aoFalhar);
            const fallback = document.createElement("span");
            fallback.className = "card-icon-fallback";
            fallback.textContent = initials(app.name);
            img.replaceWith(fallback);
        });
    }

    // Card da grade (categoria/busca): mesmo controle de selecao dos destaques.
    function criarCardApp(app) {
        const card = document.createElement("div");
        card.className = "card";
        card.dataset.appId = app.id;

        card.innerHTML = `
            <span class="card-icon" aria-hidden="true">
                <img src="${ICON_BASE}${cssSafe(app.id)}.png" alt="" loading="lazy" />
            </span>
            <span class="card-body">
                <span class="card-name">${escapeHtml(app.name)}</span>
                <span class="card-pub">${escapeHtml(fabricante(app))}</span>
                <span class="card-desc" title="${escapeHtml(app.desc)}">${escapeHtml(app.desc)}</span>
            </span>
            ${botaoSelecao(app)}
        `;

        ligarFallbackIcone(card.querySelector(".card-icon img"), app);
        ligarSelecao(card, app);
        return card;
    }

    function renderGrid() {
        const filtered = APPS.filter(matchesFilter);
        el.grid.innerHTML = "";
        el.emptyState.hidden = filtered.length !== 0;
        filtered.forEach((app) => el.grid.appendChild(criarCardApp(app)));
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

    // Sem barra flutuante: a contagem fica num selo no botao "Instalar", na
    // linha das abas (que e fixa no topo junto com o cabecalho).
    function updateCount() {
        const n = state.selected.size;
        el.count.textContent = String(n);
        el.count.hidden = n === 0;
        el.generateBtn.setAttribute("aria-label",
            n === 0 ? "Instalar (nenhum app selecionado)" : `Instalar ${n} ${n === 1 ? "app selecionado" : "apps selecionados"}`);
        el.generateBtn.disabled = n === 0;
        el.clearBtn.disabled = n === 0;
    }

    function appsSelecionados() {
        // Ordem do catalogo, para a lista nao "pular" a cada clique.
        return APPS.filter((a) => state.selected.has(a.id));
    }

    function buildScript() {
        const chosen = APPS.filter((a) => state.selected.has(a.id));
        const silent = el.silentToggle.checked;
        // --accept-package-agreements: sem ele, pacotes com termo proprio (os
        // da Microsoft Store, por ex.) param num prompt "[Y] Yes [N] No" no
        // meio da instalacao. Quem escolheu o app no site ja decidiu instala-lo;
        // o .exe faz o mesmo.
        const flags = ["-e", "--accept-source-agreements", "--accept-package-agreements",
                       "--disable-interactivity"];
        if (silent) flags.push("--silent");
        const flagsStr = flags.join(" ");

        const now = new Date();
        const stamp = now.toLocaleString("pt-BR");

        const lines = [];
        lines.push("<#");
        lines.push("  Script gerado automaticamente pelo WinGet Toolkit");
        lines.push(`  Gerado em: ${stamp}`);
        lines.push(`  Total de aplicativos: ${chosen.length}`);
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
            const source = app.source || "winget";
            lines.push(`        [PSCustomObject]@{ Nome = "${escapePs(app.name)}"; Id = "${escapePs(app.id)}"; Source = "${escapePs(source)}" }`);
        });
        lines.push("    )");
        lines.push("");
        lines.push("    # Codigos de saida do winget (os mesmos que o .exe traduz).");
        lines.push("    $motivos = @{");
        lines.push('        -1978335189 = "ja instalado (nenhuma versao mais nova)"');
        lines.push('        -1978335212 = "pacote nao encontrado no winget"');
        lines.push('        -1978334967 = "instalado; reinicie o Windows para concluir"');
        lines.push('        -1978334975 = "outro instalador em andamento (ex. Windows Update)"');
        lines.push('        -1978334965 = "aplicativo em uso; feche-o e tente de novo"');
        lines.push('        -1978335215 = "hash do instalador nao confere"');
        lines.push("    }");
        lines.push("    $contaComoOk = @(0, -1978335189, -1978334967)");
        lines.push("");
        lines.push('    Write-Host "Iniciando instalacao de $($apps.Count) aplicativo(s)..." -ForegroundColor Cyan');
        lines.push("    $resultado = @()");
        lines.push("    foreach ($app in $apps) {");
        lines.push('        Write-Host "`n>> Instalando $($app.Nome) ($($app.Id))..." -ForegroundColor Yellow');
        lines.push(`        winget install --id $($app.Id) --source $($app.Source) ${flagsStr}`);
        lines.push("        $rc = $LASTEXITCODE");
        lines.push('        if ($rc -eq 0) { $msg = "instalado" }');
        lines.push("        elseif ($motivos.ContainsKey($rc)) { $msg = $motivos[$rc] }");
        lines.push('        else { $msg = "falhou (codigo $rc)" }');
        lines.push("        $resultado += [PSCustomObject]@{ Nome = $app.Nome; Ok = ($contaComoOk -contains $rc); Msg = $msg }");
        lines.push("    }");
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
        lines.push("    $bytes = [System.Text.Encoding]::Unicode.GetBytes($codigo)");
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

        return lines.join("\n");
    }

    // Dentro de uma string "..." o PowerShell interpreta tres coisas: a propria
    // aspa (encerra a string), o acento grave (escape) e o cifrao (expande
    // variavel e, em $(...), EXECUTA codigo). Escapar so a aspa deixaria passar
    // $(...) — e o script gerado roda elevado. A ordem importa: o acento grave
    // vem primeiro, senao escaparia os escapes inseridos logo abaixo.
    function escapePs(str) {
        return String(str)
            .replace(/`/g, "``")
            .replace(/"/g, '""')
            .replace(/\$/g, "`$");
    }

    // A tela de instalacao substitui a home/grade, como a /generate do site de referência.
    function openPanel() {
        el.home.hidden = true;
        el.grid.hidden = true;
        el.emptyState.hidden = true;
        el.panel.hidden = false;
        preencherPainel();
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function preencherPainel() {
        if (state.selected.size === 0) {
            closePanel();
            return;
        }
        el.scriptOutput.value = buildScript();
        el.jsonOutput.value = buildWingetImport();
        const escolhidos = appsSelecionados();
        el.selAppsTitle.textContent = `Apps selecionados (${escolhidos.length})`;
        el.selApps.innerHTML = "";
        escolhidos.forEach((app) => {
            const card = document.createElement("div");
            card.className = "sel-app";
            card.innerHTML = `
                <span class="card-icon sel-app-icon" aria-hidden="true"></span>
                <span class="sel-app-body">
                    <span class="sel-app-name">${escapeHtml(app.name)}</span>
                    <span class="sel-app-desc">${escapeHtml(app.desc)}</span>
                </span>
                <button type="button" class="sel-tray-x" aria-label="Remover ${escapeHtml(app.name)}">✕</button>
            `;
            card.querySelector(".sel-app-icon").appendChild(criarIcone(app));
            card.querySelector("button").addEventListener("click", () => alternarApp(app.id, false));
            el.selApps.appendChild(card);
        });
    }

    function closePanel() {
        el.panel.hidden = true;
        el.copyBtn.textContent = "Copiar";
        el.copyJsonBtn.textContent = "Copiar";
        renderVista();
    }

    function trocarFormato(fmt) {
        el.fmtTabs.querySelectorAll(".fmt-tab").forEach((t) => {
            const ativo = t.dataset.fmt === fmt;
            t.classList.toggle("active", ativo);
            t.setAttribute("aria-selected", String(ativo));
        });
        el.panel.querySelectorAll(".fmt-pane").forEach((p) => {
            p.hidden = p.dataset.pane !== fmt;
        });
    }

    async function copiar(texto, botao, textarea) {
        try {
            await navigator.clipboard.writeText(texto);
        } catch {
            textarea.select();
            document.execCommand("copy");
        }
        botao.textContent = "Copiado!";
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

    function downloadScript() {
        // Empacota o script como .bat chamando "powershell -EncodedCommand".
        // .bat nao e governado pela politica de execucao do PowerShell, e
        // -EncodedCommand roda como comando (nao como arquivo .ps1 assinado/bloqueado),
        // entao o arquivo baixado ja funciona de primeira, sem Unblock-File e sem bypass.
        const encoded = toBase64Utf16LE(el.scriptOutput.value);
        // RC guardado antes do pause: quem roda o .bat por automacao recebe
        // 1 quando algum app falhou (o pause nao altera, mas o exit /b deixa
        // explicito qual codigo sai).
        const batContent = `@echo off\r\npowershell -NoProfile -EncodedCommand ${encoded}\r\nset "RC=%ERRORLEVEL%"\r\npause\r\nexit /b %RC%\r\n`;
        baixarArquivo(batContent, "win-auto.bat", "text/plain;charset=utf-8");
    }

    // --- Formatos de download ------------------------------------------------
    // Alem do .bat (duplo clique, ja funcionava), o painel oferece:
    //   .ps1  -> para quem versiona/edita o script antes de rodar
    //   .json -> consumido por "winget import", o formato nativo da Microsoft
    //
    // Sobre .exe: NAO e gerado aqui, de proposito. Compilar binario exige
    // toolchain (impossivel no navegador) e a alternativa -- concatenar um stub
    // pre-compilado com o payload -- produziria um executavel sem assinatura
    // que le o proprio final e dispara PowerShell: exatamente a assinatura
    // comportamental que SmartScreen e antivirus bloqueiam. O .bat entrega o
    // mesmo duplo clique sem nenhuma dessas desvantagens. Ver REVISAO.md.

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
        baixarArquivo("\ufeff" + el.scriptOutput.value, "win-auto.ps1",
                      "text/plain;charset=utf-8");
    }

    function buildWingetImport() {
        // Formato aceito por "winget import -i arquivo.json".
        // Fontes diferentes (winget x msstore) exigem blocos Sources separados.
        const chosen = APPS.filter((a) => state.selected.has(a.id));
        const porFonte = new Map();
        chosen.forEach((app) => {
            const fonte = app.source || "winget";
            if (!porFonte.has(fonte)) porFonte.set(fonte, []);
            porFonte.get(fonte).push({ PackageIdentifier: app.id });
        });

        const IDENTIFIER = { winget: "Microsoft.Winget.Source_8wekyb3d8bbwe",
                             msstore: "Microsoft.Winget.MSStore.Source_8wekyb3d8bbwe" };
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
    }

    // --- Instalador .exe (copia do "Download installer" do site de referência) ---------
    // O site de referência monta o .exe no servidor. Aqui o site e estatico, entao o
    // navegador baixa um executavel fixo (compilado no CI a partir de stub/)
    // e cola a lista de apps no fim dele:
    //   [stub][JSON][uint32 LE tamanho do JSON]["WGTKCFG1"]
    // O stub le esse trailer de si mesmo. Formato espelhado em stub/config.go.
    const STUB_URL = "src/assets/bin/winget-toolkit-stub.exe";
    const EXE_MAGIC = "WGTKCFG1";

    function buildExeConfig() {
        return {
            v: 1,
            silent: el.silentToggle.checked,
            apps: appsSelecionados().map((a) => ({ id: a.id, name: a.name, source: a.source || "winget" })),
        };
    }

    function montarExe(stubBytes, config) {
        const json = new TextEncoder().encode(JSON.stringify(config));
        const trailer = new Uint8Array(12);
        new DataView(trailer.buffer).setUint32(0, json.length, true);
        trailer.set(new TextEncoder().encode(EXE_MAGIC), 4);
        const out = new Uint8Array(stubBytes.length + json.length + trailer.length);
        out.set(stubBytes, 0);
        out.set(json, stubBytes.length);
        out.set(trailer, stubBytes.length + json.length);
        return out;
    }

    async function downloadExe() {
        const botao = el.downloadExeBtn;
        const rotulo = botao.textContent;
        botao.disabled = true;
        botao.textContent = "Preparando...";
        try {
            const resp = await fetch(STUB_URL, { cache: "no-cache" });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const stub = new Uint8Array(await resp.arrayBuffer());
            const exe = montarExe(stub, buildExeConfig());
            baixarArquivo(exe, "win-auto.exe", "application/vnd.microsoft.portable-executable");
            botao.textContent = rotulo;
        } catch (err) {
            botao.textContent = "Falhou. Use o .bat";
            console.warn("instalador .exe indisponivel:", err);
            setTimeout(() => (botao.textContent = rotulo), 3000);
        } finally {
            botao.disabled = false;
        }
    }

    function clearSelection() {
        state.selected.clear();
        aposMudarSelecao();
    }

    function bindEvents() {
        el.search.addEventListener("input", (e) => {
            state.query = e.target.value;
            if (!el.panel.hidden) el.panel.hidden = true;
            renderTabs();
            renderVista();
        });
        el.clearBtn.addEventListener("click", clearSelection);
        el.tabs.addEventListener("scroll", marcarAbasCortadas, { passive: true });
        window.addEventListener("resize", marcarAbasCortadas);
        el.categoryBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            abrirMenuCategoria(el.categoryMenu.hidden);
        });
        document.addEventListener("click", (e) => {
            if (!el.categoryMenu.hidden && !e.target.closest(".cat-field")) fecharMenuCategoria();
        });
        el.generateBtn.addEventListener("click", openPanel);
        el.panelClose.addEventListener("click", closePanel);
        el.addMoreBtn.addEventListener("click", closePanel);
        document.addEventListener("keydown", (e) => {
            if (e.key !== "Escape") return;
            if (!el.categoryMenu.hidden) {
                fecharMenuCategoria();
                el.categoryBtn.focus();
            } else if (!el.panel.hidden) closePanel();
        });
        el.fmtTabs.addEventListener("click", (e) => {
            const tab = e.target.closest(".fmt-tab");
            if (tab) trocarFormato(tab.dataset.fmt);
        });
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
        el.themeToggle.addEventListener("click", toggleTheme);
    }

    function renderCatalogStats() {
        const totalCategories = CATEGORIES.length - 1; // exclui "Todos"
        el.catalogStats.textContent =
            `· ${APPS.length} aplicativos em ${totalCategories} categorias · ${PACKS.length} pacotes prontos`;
    }

    function init() {
        initTheme();
        if (el.anoAtual) el.anoAtual.textContent = String(new Date().getFullYear());
        montarCampoCategoria();
        renderTabs();
        renderVista();
        updateCount();
        renderCatalogStats();
        bindEvents();
    }

    document.addEventListener("DOMContentLoaded", init);
})();
