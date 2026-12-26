# Arquitetura

Como o WinGet Toolkit funciona por dentro.

[Voltar ao README](../README.md)

## Visão geral

O site é **estático**: HTML, CSS e JavaScript puros, publicados no GitHub Pages atrás da
Cloudflare (`winget.caiomartin.dev`). Não há servidor, banco de dados nem dependência em produção.
Tudo o que o usuário baixa é gerado no navegador.

```
 navegador                                     PC de destino (Windows)
 ┌──────────────────────────────┐              ┌────────────────────────────────┐
 │ apps.js  (catálogo)          │              │ win-auto_….exe / .bat / .ps1   │
 │ app.js   (interface)         │  download    │   pede administrador (UAC)     │
 │   ├ buildScript()  -> .ps1   ├─────────────►│   winget install --id ... -e   │
 │   ├ .bat  (EncodedCommand)   │              │   resumo app por app           │
 │   ├ buildWingetImport() .json│              │ winget-packages.json           │
 │   └ nomeExe() lista no nome  │              │   winget import ...            │
 └──────────────────────────────┘              └────────────────────────────────┘
```

## Arquivos principais

| Arquivo | Papel |
|---|---|
| `index.html` | Estrutura da página, metadados de SEO e política de segurança (CSP) |
| `src/js/apps.js` | `CATEGORIES`, `APPS` (catálogo, com o código fixo `n` de cada app), `PACKS` (pacotes prontos) e `DESTAQUES` (mais usados) |
| `src/js/app.js` | Interface (abas, aba Pacotes, busca, seleção, tela de instalação) e geradores |
| `src/css/style.css` | Visual com variáveis de tema (claro e escuro) e layout responsivo |
| `stub/` | Instalador `.exe` em Go |
| `scripts/seo.js` | Passo do deploy que gera `sitemap.xml` e a lista estática dos apps |
| `scripts/catalogo-stub.js` | Gera `stub/catalogo.go` (códigos dos apps) a partir de `apps.js` |
| `scripts/build-stub.sh` | Compila o `.exe` com ícone e dados de versão |

## Interface

- **Estado**: `state.selected` (IDs marcados, salvos no `localStorage`), `state.category`,
  `state.query`, `state.pack` e `state.modo` (`instalar` ou `atualizar`). Toda mudança de seleção passa por `aposMudarSelecao()`, que atualiza cards, packs,
  destaques, a aba Pacotes, a página do pacote, a barra do rodapé e a tela de instalação de uma vez.
- **Abas**: Início, as categorias, **Pacotes** (antes de Todos) e Todos. Cada app tem uma
  categoria real; **Essencial** é uma vitrine (`ESSENCIAIS` em `apps.js`) e repete apps que moram em
  outras abas (o Chrome está em Essencial e em Navegadores). A grade usa `appsDaCategoria()`, a
  mesma do build; a busca e Todos mostram cada app uma vez. A aba Pacotes reusa
  `renderPacks()` num container próprio (`#packsViewGrid`). Em telas menores a linha rola e a borda
  direita esmaece (classe `tem-mais`).
- **Página do pacote** (`#packDetail`): abre ao clicar num pacote (`state.pack`); cabeçalho com
  selos e ações, apps em grade de 4 colunas (2 até 1100 px, 1 até 560 px).
- **Barra do rodapé** (`#actionBar`): fixa embaixo, só com algum app marcado e fora da tela de
  instalação; tem a quantidade, Limpar seleção e Gerar instalador (acesso à tela de download).
- **Endereços**: cada categoria (`/categorias/<slug>/`) e pacote (`/pacotes/<slug>/`, lista em
  `/pacotes/`) tem endereço próprio. Dentro do site as abas e os pacotes trocam o endereço com
  `history.pushState`, e o `popstate` restaura a tela: o "voltar" do navegador funciona. Ao abrir um
  endereço direto, `rotaDoEndereco()` escolhe a tela. Endereços e títulos saem de `enderecoDe()` e
  `tituloDe()`, em `apps.js`, os mesmos que o build usa. **Nunca mude um slug publicado.**
- **Parâmetros**: `?apps=<códigos>` (link da seleção, os mesmos códigos do nome do `.exe`) troca a
  seleção e abre a tela de instalação; `?q=<termo>` busca; `?instalar=1` abre a tela de instalação.
- **Instalar × Atualizar**: no modo Atualizar o `.bat` e o `.ps1` usam `winget upgrade`,
  e "não está instalado" (-1978335212) conta como "nada a atualizar", não como falha. O `.exe` e o
  `.json` só instalam e somem nesse modo.
- **Comando** (só nas páginas de programa e de pacote; a aba saiu do painel):
  `winget install -e <flags> <ID> <ID> ...`. O winget aceita vários pacotes soltos na mesma linha
  (`--id` aceita um só); conferido na VM de teste com o winget 1.29, inclusive misturando winget e
  Microsoft Store.
- **Fabricante**: campo `pub` de cada app, tirado do `winget show` na VM de teste.
- **Idioma**: campo `locale` só nos apps que publicam instalador por idioma (hoje o WinRAR). O
  winget trata `--locale` como filtro, sem cair para outro idioma: em app sem instalador pt-BR o
  comando falha. Por isso o script passa `--locale` app por app, e o comando de uma linha põe esses
  apps numa linha própria. O Firefox em português é outro pacote (`Mozilla.Firefox.pt-BR`).
- **Agendar** (modo Atualizar): "repetir toda semana" atualiza os programas selecionados e grava a rotina em `%ProgramData%\WinGetToolkit\atualizar.ps1` e registra a
  tarefa `WinGetToolkit-Atualizar` (usuário atual, elevada, domingo 12h, `StartWhenAvailable`).
  Cada execução grava `atualizacao.log` na mesma pasta. Como a tarefa roda como Administrador, a pasta
  tem dono Administradores e só Administradores e SYSTEM escrevem (Usuários só leem); a ACL é aplicada
  e conferida antes de gravar a rotina (`PS_PASTA_PROTEGIDA` em `apps.js`). Pasta que não passa na
  conferência (outro dono, escrita de terceiros, link) é renomeada para `.antiga-<data>`. Quem tinha a
  versão antiga (rotina em `%LOCALAPPDATA%`) tem a tarefa recriada e a rotina antiga apagada.
- **Atalho de programa portátil**: no menu Iniciar de todos os usuários só se o programa estiver em
  `%ProgramFiles%`; o portátil em `%LOCALAPPDATA%` ganha atalho no menu do usuário atual.
- **Índice do catálogo completo** (`scripts/indice-winget.py`): só entram IDs `[A-Za-z0-9._+-]` (até 100
  caracteres) e nomes/apelidos/fabricantes saem sem controle, aspas tipográficas e invisíveis; o deploy
  confere de novo e não publica o índice se algo passar.
- **Ícones dos apps**: WebP de 96 px em `src/assets/icones/`, servidos pelo próprio site e gerados
  por `scripts/icones.py` a partir dos PNG originais em `src/assets/apps/`. Se um ícone não carregar,
  o card mostra as iniciais do nome. No deploy as URLs recebem `?v=<commit>`.

## Geração dos formatos

### PowerShell (`buildScript`)

O script tem duas partes:

1. **`$payload`**: a lista de apps e o laço que roda
   `winget install --id <id> --source <fonte> -e --accept-source-agreements --accept-package-agreements --disable-interactivity [--silent]`,
   guarda o `$LASTEXITCODE` de cada app, traduz os códigos conhecidos do winget e mostra o resumo.
   Sai com 1 se algum app falhou.
2. **Elevação**: se a sessão não é de administrador, o script reabre o `$payload` num PowerShell
   elevado (`Start-Process -Verb RunAs`) passando o código em Base64 (`-EncodedCommand`). Assim
   espaços e aspas não quebram o comando. A janela elevada espera Enter antes de fechar, e o código
   de saída dela volta para a janela original.

Nomes e IDs entram no script por `psLiteral()`, como texto entre aspas simples: ali o PowerShell não
interpreta `$`, `$()` nem acento grave. As aspas simples, inclusive as tipográficas `‘ ’ ‚ ‛` (que o
PowerShell também aceita como aspa), são dobradas, e controle e quebras de linha saem. Os nomes do
catálogo completo ainda perdem as aspas tipográficas, os caracteres de controle e os invisíveis
(`TEXTO_PERIGOSO`), e o ID de lá só entra com `A-Z a-z 0-9 . _ + -` (`idGeravel()`; o stub confere de
novo). Sem isso, um nome malicioso no catálogo executaria código como administrador.

### `.bat`

Uma linha `powershell -NoProfile -EncodedCommand <script em Base64 UTF-16LE>`, seguida de `pause` e
`exit /b` com o código de saída do PowerShell. Como o conteúdo vai como comando, a política de
execução do PowerShell não se aplica. Foi testado com 40 apps (linha de 16 mil caracteres).

### `winget import` (`buildWingetImport`)

JSON no esquema `winget-packages.schema.2.0`, com um bloco `Sources` por fonte (`winget` e `msstore`).

### `.exe` sem servidor: a lista vai no nome do arquivo

O site é estático, sem servidor para montar um `.exe` por pedido. O `.exe` é
**o mesmo arquivo para todo mundo**; a lista de apps vai no **nome** dele.

1. Cada app tem um código fixo `n` em `apps.js` (nunca muda nem é reaproveitado; códigos de apps
   removidos ficam em `CODIGOS_APOSENTADOS`).
2. `scripts/catalogo-stub.js` gera `stub/catalogo.go` com esses códigos. O teste falha se o arquivo
   gerado estiver desatualizado.
3. `scripts/build-stub.sh` compila `stub/` (Go) para Windows com ícone do logo, versão do
   `package.json`, nome do produto e copyright (go-winres). Nenhum binário fica no repositório.
4. Ao clicar em baixar, o navegador busca o `.exe` e salva com o nome gerado por `nomeExe()`:

   ```
   win-auto_<versão "1"><modo "s" silencioso | "i" interativo><códigos em base 32>.exe
   ```

   Os códigos são um mapa de bits: o caractere *i* guarda os bits 5*i* a 5*i*+4, e o bit *k* ligado
   significa o app de código *k*. Cada 5 códigos somam 1 caractere: com o maior código hoje (85), a lista inteira cabe em 18.
5. Ao rodar, o `.exe` lê o próprio nome (ignora o " (1)" que o navegador acrescenta em download
   repetido), confere os apps no catálogo embutido e só então executa. Código que não existe mais
   no catálogo é avisado e pulado. Arquivo renomeado dá erro claro pedindo para baixar de novo.
6. Ele se reabre como administrador (`ShellExecute` com `runas`), roda o winget app por app com as
   mesmas opções do script e grava o log em `%TEMP%`.
7. **Janela, sem console.** Compilado com `-H=windowsgui` e manifesto `gui` (controles comuns v6).
   A janela é o TaskDialog do próprio Windows (`janela_windows.go`, via syscall, sem dependência):
   barra de progresso, programa atual, fase e Cancelar; depois, o resumo com link para o log.
   O winget roda com `CREATE_NO_WINDOW`. Sem console o winget não imprime a barra dele, então o
   progresso do download é medido (`download_windows.go`): `HEAD` na URL anunciada em
   "Downloading <url>" dá o tamanho, e o arquivo que cresce em `%TEMP%\WinGet` dá o quanto
   chegou. As fases saem da saída do winget, em inglês ou português (`progresso.go`, testado no
   Linux). Cancelar termina o programa atual e pula o resto (código 5).

**Por que o nome e não o conteúdo:** com um único binário, o antivírus e o SmartScreen acumulam
reputação num só hash, e o arquivo pode ser assinado. Colar dados no fim de um `.exe` assinado
invalida a assinatura.

Códigos de saída do `.exe`: 0 sucesso, 1 algum app falhou, 2 lista inválida, 3 administrador
recusado, 4 winget não encontrado, 5 cancelado.

**Sem assinatura digital**, o Windows mostra o SmartScreen na primeira execução. Para tirar o
aviso é preciso um certificado de assinatura de código; como o binário é único, basta assinar
uma vez por versão no CI (ver [Decisões](#decisões)).

## Decisões

### Assinatura do `.exe`

Sem certificado de assinatura de código, o Windows mostra **"O Windows protegeu o computador"** na
primeira execução, e antivírus heurístico pode desconfiar. A interface avisa isso na própria aba, e
o `.bat` continua disponível como alternativa. Para tirar o aviso: Azure Trusted Signing (cerca de
US$ 10/mês, conferir se aceita pessoa física no Brasil) ou certificado tradicional (US$ 200 a
400/ano). Como o binário é único, a assinatura entra como uma etapa do CI, uma vez por versão.

### "Recomendados" é lista curada

O site não tem telemetria: nenhum contador de download, nenhum analytics. Logo não existe dado de
"mais baixado" para ordenar. Em vez de inventar um ranking ou rastrear usuários, a seção é editorial
e diz isso abaixo do título. A ordem fica em `DESTAQUES`, em `src/js/apps.js`.

## Segurança

- **CSP** na meta tag (o GitHub Pages não permite cabeçalhos próprios):
  `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; manifest-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'`.
  As páginas de programa e a 404 usam `form-action 'self'`: a busca delas é um formulário GET para a home.
  `connect-src 'self'` existe só para buscar o stub do `.exe`, e um teste garante que continua assim.
- Nenhum script ou estilo inline. A fonte Nunito é servida pelo próprio site.
- O JSON-LD (`application/ld+json`) é bloco de dados, não código, e a CSP não o bloqueia.
- Textos do catálogo entram no HTML por `escapeHtml()`.

## SEO e indexação

- `title`, `description`, `canonical` (`https://winget.caiomartin.dev/`), Open Graph e Twitter com
  imagem JPEG 1200x630 de 57 KB (`src/assets/brand/og-image.jpg`).
- JSON-LD: `WebApplication` gratuita, `FAQPage` (o mesmo texto das perguntas frequentes visíveis) e
  `ItemList` dos recomendados na home; `BreadcrumbList` e `ItemList` nas páginas de pacote e
  categoria; `BreadcrumbList` e `SoftwareApplication` nas páginas de programa.
- Um `h1` visível por tela (as telas ocultas não contam), sem pular nível de título.
- `robots.txt` libera tudo, exceto o binário do `.exe`, e aponta o sitemap.
- No deploy, `scripts/seo.js`:
  - gera as páginas estáticas com `scripts/paginas.js`: `/pacotes/`, uma por pacote e por categoria
    (cópias do `index.html` com title, description, canonical e JSON-LD próprios), uma por programa
    (`/apps/<slug>/`: comando de instalar e atualizar, pacotes e programas relacionados) e a `404.html` com busca;
  - gera o `sitemap.xml` com todos esses endereços e a data do commit;
  - troca o marcador `<!-- SEO:CATALOGO -->` por uma lista estática dos apps, com link para a página
    de cada um, dentro de `<noscript>`.
- Gera também os **guias** (`/guias/` e um por guia), escritos em `scripts/dados/guias.js`. Links
  `app:<ID>` e `pacote:<slug>` viram o endereço certo; ID ou slug inexistente derruba o build.
- Os dados do `winget show` na VM de teste ficam em `scripts/dados/winget.json`, gerado por
  `scripts/detalhes-winget.js`, e alimentam o JSON-LD das páginas de programa (a seção visível de
  detalhes saiu).
- Em seguida, `scripts/publicar.js`:
  - **versiona os arquivos**: `style.css`, `apps.js`, `app.js` e os ícones passam a ser pedidos com
    `?v=<commit>`. Antes disso, a Cloudflare (cache de 4 h) entregou o `index.html` novo com o
    `app.js` antigo e a home abriu vazia;
  - **publica o SHA-256 do `.exe`** na aba do instalador (e em `winget-toolkit-stub.exe.sha256`);
    se o passo anterior do deploy enviou o arquivo ao VirusTotal (`VT_API_KEY`), linka a análise;
  - **pré-renderiza** as abas e o `<main>` de cada página do app (home, pacotes, pacote, categoria)
    abrindo-a no jsdom no endereço dela. A primeira pintura já sai com o tamanho final e a página
    não "pula" (CLS 0).

## Publicação

| Workflow | Quando | O que faz |
|---|---|---|
| `testes.yml` | Todo push e PR | Testes JS, testes Go e compilação do stub |
| `deploy-pages.yml` | Push na `main` | Testes, validação do catálogo, compilação do stub, `seo.js`, `publicar.js` (versão nos arquivos e home pré-renderizada) e publica no Pages |

O domínio `winget.caiomartin.dev` é um CNAME para `caio-martin.github.io`, com proxy da Cloudflare,
SSL Full (strict) e HTTPS obrigatório.
