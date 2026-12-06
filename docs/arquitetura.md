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
 │ apps.js  (catálogo)          │              │ win-auto.exe / .bat / .ps1     │
 │ app.js   (interface)         │  download    │   pede administrador (UAC)     │
 │   ├ buildScript()  -> .ps1   ├─────────────►│   winget install --id ... -e   │
 │   ├ .bat  (EncodedCommand)   │              │   resumo app por app           │
 │   ├ buildWingetImport() .json│              │ winget-packages.json           │
 │   └ montarExe() stub + lista │              │   winget import ...            │
 └──────────────────────────────┘              └────────────────────────────────┘
```

## Arquivos principais

| Arquivo | Papel |
|---|---|
| `index.html` | Estrutura da página, metadados de SEO e política de segurança (CSP) |
| `src/js/apps.js` | `CATEGORIES`, `APPS` (catálogo), `PACKS` (pacotes prontos) e `DESTAQUES` (mais usados) |
| `src/js/app.js` | Interface (abas, menu Categoria, busca, seleção, tela de instalação) e geradores |
| `src/css/style.css` | Visual com variáveis de tema (claro e escuro) e layout responsivo |
| `stub/` | Instalador `.exe` em Go |
| `scripts/seo.js` | Passo do deploy que gera `sitemap.xml` e a lista estática dos apps |

## Interface

- **Estado**: `state.selected` (IDs marcados, salvos no `localStorage`), `state.category` e
  `state.query`. Toda mudança de seleção passa por `aposMudarSelecao()`, que atualiza cards, packs,
  destaques, o selo do botão Instalar e a tela de instalação de uma vez.
- **Menu Categoria**: montado em `montarCampoCategoria()` a partir de `GRUPOS_CATEGORIA`. Categoria
  nova que não estiver em nenhum grupo cai automaticamente em "Outras", então o menu nunca esconde
  uma categoria.
- **Abas**: sem ícone, para caberem inteiras a partir de 1280 px. Em telas menores a linha rola e a
  borda direita esmaece (classe `tem-mais`).
- **Ícones dos apps**: locais (`src/assets/apps/`) ao abrir em `localhost`; no site publicado vêm do
  jsDelivr fixados no commit do deploy, com o arquivo local como reserva e as iniciais do nome como
  último recurso.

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

Nomes e IDs entram no script por `escapePs()`, que neutraliza aspas, acento grave e `$()`. Sem isso,
um nome malicioso no catálogo executaria código como administrador.

### `.bat`

Uma linha `powershell -NoProfile -EncodedCommand <script em Base64 UTF-16LE>`, seguida de `pause` e
`exit /b` com o código de saída do PowerShell. Como o conteúdo vai como comando, a política de
execução do PowerShell não se aplica. Foi testado com 40 apps (linha de 16 mil caracteres).

### `winget import` (`buildWingetImport`)

JSON no esquema `winget-packages.schema.2.0`, com um bloco `Sources` por fonte (`winget` e `msstore`).

### `.exe` sem servidor (`montarExe`)

O site de referência monta o `.exe` num servidor e assina. Aqui o site é estático, então:

1. O CI compila `stub/` (Go) para Windows e publica o binário em `src/assets/bin/`. Nenhum binário
   fica no repositório.
2. Ao clicar em baixar, o navegador busca esse stub e cola a lista no fim:

   ```
   [stub .exe][JSON da lista][tamanho do JSON: uint32 little endian]["WGTKCFG1"]
   ```

3. Ao rodar, o stub lê o próprio arquivo de trás para frente, valida a lista (ID no formato do
   winget, fonte `winget` ou `msstore`, lista não vazia, tamanho coerente) e só então executa.
4. Ele se reabre como administrador (`ShellExecute` com `runas`), roda o winget app por app com as
   mesmas opções do script, mostra o resumo e grava o log em `%TEMP%`.

Códigos de saída do `.exe`: 0 sucesso, 1 algum app falhou, 2 lista inválida, 3 administrador
recusado, 4 winget não encontrado.

**Sem assinatura digital**, o Windows mostra o SmartScreen na primeira execução. Para tirar o
aviso seria preciso um certificado de assinatura de código; o build do CI já está pronto para
receber essa etapa ([detalhes](../REVISAO.md)).

## Segurança

- **CSP** na meta tag (o GitHub Pages não permite cabeçalhos próprios):
  `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://cdn.jsdelivr.net data:; font-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'`.
  `connect-src 'self'` existe só para buscar o stub do `.exe`, e um teste garante que continua assim.
- Nenhum script ou estilo inline. A fonte Nunito é servida pelo próprio site.
- O JSON-LD (`application/ld+json`) é bloco de dados, não código, e a CSP não o bloqueia.
- Textos do catálogo entram no HTML por `escapeHtml()`.

## SEO e indexação

- `title`, `description`, `canonical` (`https://winget.caiomartin.dev/`), Open Graph e Twitter com
  imagem PNG 1200x630 (`src/assets/brand/og-image.png`).
- JSON-LD `WebApplication` gratuita.
- `robots.txt` libera tudo, exceto o binário do `.exe`, e aponta o sitemap.
- No deploy, `scripts/seo.js` gera o `sitemap.xml` com a data do commit e substitui o marcador
  `<!-- SEO:CATALOGO -->` por uma lista estática dos apps dentro de `<noscript>`, para o buscador
  ler os nomes sem depender do JavaScript.

## Publicação

| Workflow | Quando | O que faz |
|---|---|---|
| `testes.yml` | Todo push e PR | Testes JS, testes Go e compilação do stub |
| `deploy-pages.yml` | Push na `main` | Testes, validação do catálogo, compilação do stub, `seo.js`, fixa os ícones no commit e publica no Pages |

O domínio `winget.caiomartin.dev` é um CNAME para `caio-martin.github.io`, com proxy da Cloudflare,
SSL Full (strict) e HTTPS obrigatório.
