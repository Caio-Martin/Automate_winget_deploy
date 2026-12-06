# WinGet Toolkit

**🔗 [winget.caiomartin.dev](https://winget.caiomartin.dev/)** — escolha os programas e instale tudo de
uma vez no Windows via [`winget`](https://learn.microsoft.com/windows/package-manager/winget/).

Marque os softwares nos cards e baixe um instalador pronto: **`.exe`**, **`.bat`**, **PowerShell**
ou **`winget import`**. Gratuito, sem cadastro, e nada é enviado para servidor nenhum: o site
monta o instalador no seu navegador.

Não há backend — o site é HTML/CSS/JS puro; o `.exe` é montado no navegador sobre um stub compilado no CI.

> 📋 **[Veja o catálogo completo](CATALOGO.md)** — os 76 aplicativos por categoria, com ícone,
> Package ID do winget e descrição.

## Como usar

1. Abra `index.html` no navegador (duplo clique ou `start index.html` no PowerShell), ou
   sirva a pasta com qualquer servidor estático (ex: `python -m http.server`, ou publique
   via GitHub Pages).
2. Na tela inicial, escolha um **pacote pronto** (marca vários apps de uma vez) ou navegue
   pelas categorias / use a busca.
3. Marque os softwares no botão redondo de cada card (ou clicando no card). A barra flutuante
   embaixo mostra o que está marcado; clique nela para ver e editar a lista.
4. Clique em **Instalar**.
5. Quatro formatos, em abas (mesma ordem do site de referência):
   - **Instalador (`.exe`)** — dois cliques e pronto: pede administrador, instala app por app e
     mostra um resumo. Não tem assinatura digital, então o Windows avisa na primeira vez
     ("Mais informações → Executar assim mesmo").
   - **Batch (`.bat`)** — duplo clique. O Windows mostra um aviso mais simples ("O fornecedor não
     pôde ser verificado" → Executar) e o script pede administrador sozinho.
   - **PowerShell (`.ps1`)** — para quem quer ler/editar/versionar antes de rodar.
   - **Winget Import (`.json`)** — `winget import -i winget-packages.json --ignore-unavailable --accept-package-agreements --accept-source-agreements`.

> O `.exe` é montado no navegador: o site baixa um instalador fixo (compilado no CI a partir
> de [`stub/`](stub/), nenhum binário vai versionado) e cola a lista de apps no fim dele.
> Detalhes e limitações em [`REVISAO.md`](REVISAO.md).

O script detecta sozinho se a sessão já é de Administrador. Se não for, ele abre uma nova janela do
PowerShell elevada (via UAC) para rodar a instalação — sem precisar de `Set-ExecutionPolicy -Bypass`
nem de qualquer configuração extra, porque o conteúdo é executado como comando (`-Command`), não como
um arquivo `.ps1` assinado/bloqueado.

O arquivo baixado é um `.bat` (não `.ps1`) que internamente chama `powershell -EncodedCommand`. Isso
importa porque arquivos `.ps1` baixados do navegador ganham a "Zona de Segurança da Internet" (Mark of
the Web) do Windows e ficam bloqueados por exigirem assinatura digital — mesmo em máquinas configuradas
como `RemoteSigned`, não só nas com a política `Restricted` de fábrica. Arquivos `.bat` não passam por
esse mecanismo do PowerShell, e `-EncodedCommand` roda como comando, não como script — então o `.bat`
baixado já funciona de primeira, em qualquer máquina, sem `Unblock-File` e sem mexer em política de
execução.

> O script aceita automaticamente o termo inicial do winget (`--accept-source-agreements`), que só
> aparece na primeira vez que a máquina usa o winget. Ele **não** aceita termos de licença de pacotes
> específicos (`--accept-package-agreements`) — se algum app exigir isso, vai aparecer um prompt
> pedindo para aceitar; fique de olho na janela do PowerShell e responda quando solicitado.

## Requisitos na máquina de destino

- Windows 10 1709+ ou Windows 11 com o **App Installer** (winget) atualizado.
- Permissão para aprovar o UAC (elevação de Administrador) na máquina onde o script roda.

## Estrutura do projeto

```
.github/workflows/
└── deploy-pages.yml           # roda os testes e publica no GitHub Pages a cada push na main
index.html                     # marcação da página (ponto de entrada)
robots.txt / favicon.ico       # publicados na raiz; o sitemap.xml é gerado no deploy
scripts/seo.js                 # deploy: sitemap.xml + lista estática dos apps no HTML
package.json                   # scripts de teste e devDependencies (jsdom) — nada em produção
README.md
REVISAO.md                     # decisões de projeto (.exe sem assinatura, destaques curados)
stub/                          # instalador .exe em Go (compilado no CI, nunca versionado)
LICENSE
tests/
├── toolkit.test.js            # catálogo, packs, geração de script/JSON/bat, escaping, CSP
├── integracao.test.js         # render e interação reais da página via jsdom
└── seo.test.js                # metadados, robots.txt, sitemap e catálogo estático
src/
├── css/
│   └── style.css              # estilos (tema claro/escuro, responsivo)
├── js/
│   ├── apps.js                # catálogo + PACKS (pacotes prontos) + DESTAQUES
│   └── app.js                 # lógica: home, filtros, seleção, geração e downloads
└── assets/
    ├── brand/                 # identidade visual — logo, favicon, ícones da interface
    │   └── logo.svg
    └── apps/                  # ícones dos aplicativos do catálogo (1 PNG por item)
        └── *.png
```

## Testes

```bash
npm install   # instala jsdom (só para teste; o site não tem dependência)
npm test      # node --test "tests/*.test.js"
```

São 82 testes em JS e 8 em Go. Os principais: `toolkit.test.js` valida dados e geração de arquivos
(incluindo escaping contra injeção no PowerShell gerado, que roda elevado), e
`integracao.test.js` carrega o `index.html` num DOM real e clica na interface, provando
que a página monta e responde. O CI roda a suíte antes de publicar.

A separação entre `assets/brand/` e `assets/apps/` é proposital: `brand/` guarda o que é
do próprio projeto (logo, favicon), enquanto `apps/` contém **somente** os ícones dos
softwares do catálogo — todos juntos num único diretório, com o nome derivado do ID do
winget.

## Publicação

O site é publicado no **GitHub Pages** por
[`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml). O gatilho é
qualquer push na `main` — ou seja, **todo PR de `dev` → `main` que for mergeado republica o
site**. Também dá para republicar na mão pelo botão *Run workflow* na aba Actions.

Antes de publicar, a pipeline valida o catálogo: se algum app em `apps.js` estiver sem o PNG
correspondente, com categoria inválida ou sem nome/descrição, o deploy falha em vez de
subir um card quebrado.

> Na primeira execução é preciso que **Settings → Pages → Source** esteja como
> **GitHub Actions**. O workflow tenta ativar isso sozinho (`enablement: true`), mas se a
> conta não permitir, basta trocar manualmente uma vez.

### De onde vêm os ícones

Abrindo o `index.html` localmente (`file://` ou `localhost`), os ícones vêm da pasta
`src/assets/apps/` do disco — assim dá para trabalhar offline e ver a troca de um ícone na
hora.

Já no site publicado eles vêm do próprio repositório na branch `main`, servidos pelo
jsDelivr. A pipeline substitui `@main` pelo SHA do commit publicado, então cada versão do
site tem a sua própria URL de ícone e o cache do CDN nunca devolve uma imagem de uma versão
anterior. Os PNGs continuam indo junto no deploy: se o CDN estiver fora do ar, a página cai
para a cópia local antes de recorrer às iniciais do nome.

## Adicionando novos aplicativos

Edite `src/js/apps.js` e acrescente um item ao array `APPS`:

```js
{ id: "Fabricante.NomeDoPacote", name: "Nome exibido", category: "utilities", desc: "Descrição curta" }
```

O `id` deve ser o **Package Identifier** do winget (confira com `winget search <nome>` ou em
[winget.run](https://winget.run/)). As categorias disponíveis estão em `CATEGORIES`
no mesmo arquivo.

Depois, salve o ícone em `src/assets/apps/<id-com-pontos-trocados-por-hifen>.png` (ex: o app
`Google.Chrome` usa `src/assets/apps/Google-Chrome.png`). Se o arquivo não existir, a página
cai automaticamente para um ícone com as iniciais do nome.

## Sobre os ícones

Os ícones em `src/assets/apps/` foram baixados do favicon oficial do site de cada fabricante (via
`https://www.google.com/s2/favicons`) ou, quando o favicon não era representativo, direto
do asset público do próprio projeto. São marcas registradas de seus respectivos
fabricantes, incluídas aqui apenas para identificação visual dos softwares na interface.

## Licença

Projeto interno de automação de deploy de software via winget.
