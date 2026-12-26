<p align="center">
  <img src="src/assets/brand/og-image.jpg" alt="WinGet Toolkit: escolha os programas e instale tudo de uma vez no Windows" width="100%" />
</p>

<h1 align="center">WinGet Toolkit</h1>

<p align="center">
  <strong>Escolha os programas e instale tudo de uma vez no Windows, com o winget.</strong><br />
  <a href="https://winget.caiomartin.dev/">winget.caiomartin.dev</a> ·
  <a href="docs/guia-de-uso.md">Guia de uso</a> ·
  <a href="CHANGELOG.md">Versões</a>
</p>

<p align="center">
  <img alt="versão" src="https://img.shields.io/badge/vers%C3%A3o-1.2.0-1769ff" />
  <img alt="licença" src="https://img.shields.io/badge/licen%C3%A7a-MIT-1769ff" />
  <img alt="testes" src="https://img.shields.io/badge/testes-JS%20%2B%20Go-2ea043" />
  <img alt="Windows" src="https://img.shields.io/badge/Windows-10%201809%2B%20%7C%2011-0078d4" />
</p>

O WinGet Toolkit é um site estático onde você marca os programas que quer num PC novo e baixa um
instalador pronto. Ele usa o [winget](https://learn.microsoft.com/windows/package-manager/winget/),
o gerenciador de pacotes oficial do Windows, que baixa cada programa do fabricante e confere o hash
do instalador antes de executar.

Gratuito e sem cadastro. **Nada é enviado para servidor nenhum**: a lista, o script e o `.exe` são
montados no seu navegador.

![Tela inicial (print anterior a 26/12/2026, desatualizado)](docs/img/home.png)

## Sumário

1. [Funcionalidades](#funcionalidades)
2. [Como usar](#como-usar)
3. [Formatos de instalação](#formatos-de-instalação)
4. [Avisos do Windows](#avisos-do-windows)
5. [Requisitos](#requisitos)
6. [Privacidade e segurança](#privacidade-e-segurança)
7. [Documentação completa](#documentação-completa)
8. [Para desenvolvedores](#para-desenvolvedores)
9. [Versões](#versões)
10. [Créditos e licença](#créditos-e-licença)

## Funcionalidades

- **81 programas testados**, em 6 categorias mais a Receita Federal, com ícone, fabricante real e
  descrição. Todos foram instalados numa máquina Windows 11 de teste, inclusive os da **Receita
  Federal** (IRPF e SPED).
- **Catálogo completo do winget na busca**: o que não está na lista testada aparece num bloco à
  parte, vindo do índice oficial do winget, com o selo "não testado", e entra no `.exe` e nos
  scripts (não no link da lista). Quando um pacote repete um programa testado, o card indica
  "Use a versão testada".
- **Em português**: Firefox do pacote pt-BR e WinRAR com o instalador pt-BR.
- **11 pacotes prontos** que marcam vários programas de uma vez: Essencial do Windows, Jogos,
  Trabalho e escritório, PC da família, Estudante, Essencial de TI, Formatação de cliente,
  Essencial de Dev, Essencial de IA, Receita Federal e Mídia & Criação.
- **Recomendados**: lista curada na tela inicial, e **perguntas frequentes**.
- **Uma página para cada programa testado** (`/apps/<nome>/`), com o comando pronto para copiar, e
  **endereço próprio** para cada pacote e categoria, com o "voltar" do navegador funcionando.
- **Páginas dos pacotes mais usados do winget**: 11.915 páginas em `/winget/<id>/`, com a lista
  completa em [`/winget/`](https://winget.caiomartin.dev/winget/).
- **Busca** sem acento, por nome, apelido ("vscode", "zap", "7zip"), fabricante, categoria,
  descrição ou ID do winget.
- **Instalar ou atualizar**: no modo Atualizar, o `.bat` e o PowerShell rodam `winget upgrade` nos
  programas selecionados e podem **repetir toda semana** numa tarefa agendada do Windows.
- **Guias**: o que instalar depois de formatar, como usar o winget, atualizar todos os programas,
  "winget não é reconhecido" e passar os programas para outro PC.
- **Quatro formatos**: instalador `.exe`, `.bat`, PowerShell (`.ps1`) e `winget import` (`.json`).
- **Instala o winget se faltar**: o `.exe`, o `.bat` e o PowerShell baixam a versão oficial da
  Microsoft antes dos programas.
- **Compartilhar a lista**: copie o link ou mande pelo WhatsApp (no celular, pelo menu do sistema).
  Quem abre já tem a seleção anterior protegida: escolhe Substituir, Juntar ou Manter a minha.
- **Desfazer** depois de limpar a seleção.
- **Resumo no fim** de cada instalação, app por app, com o motivo de cada falha.
- **Tema claro e escuro**, layout para celular e seleção salva no navegador.
- **Pronto para buscadores**: `sitemap.xml`, `robots.txt`, dados estruturados e imagem de compartilhamento.

| Aba Pacotes | Tema claro |
|---|---|
| ![Aba Pacotes (print desatualizado)](docs/img/pacotes.png) | ![Tema claro (print desatualizado)](docs/img/tema-claro.png) |

## Como usar

1. Abra **[winget.caiomartin.dev](https://winget.caiomartin.dev/)**.
2. Escolha um **pacote pronto** (aba Pacotes), navegue pelas abas de categoria ou use a **busca**.
3. Marque os apps no botão redondo de cada card, ou abra um pacote e clique em **Instalar**.
4. Na barra que aparece no rodapé da tela, clique em **Gerar instalador**, escolha o formato e baixe.
   Para atualizar programas que já estão instalados, escolha **Atualizar** no topo da tela.
5. Rode o arquivo no PC de destino e aceite o pedido de administrador. No fim aparece o resumo.

![Tela de instalação (print anterior a 26/12/2026, desatualizado)](docs/img/tela-instalar.png)

O passo a passo completo, com os avisos do Windows em cada formato, está no
**[Guia de uso](docs/guia-de-uso.md)**.

## Formatos de instalação

| Formato | Como rodar | Para quem |
|---|---|---|
| **Instalador `.exe`** | Dois cliques (não renomeie o arquivo) | Quem quer o caminho mais simples |
| **Arquivo `.bat`** | Dois cliques | Quem prefere um aviso do Windows mais simples que o do `.exe` |
| **PowerShell `.ps1`** | Colar no PowerShell, ou botão direito no arquivo > **Executar com o PowerShell** | Quem quer ler ou editar antes |
| **winget import (`.json`)** | `winget import -i winget-packages.json --ignore-unavailable --accept-package-agreements --accept-source-agreements` | Quem já usa o winget |

Todos os formatos pedem administrador sozinhos, aceitam os termos do winget e dos pacotes (você já
escolheu instalar ao marcar o app) e seguem para o próximo app quando um falha. No modo
**Atualizar** só aparecem o `.bat` e o PowerShell.

Quem prefere o terminal acha o comando `winget install` pronto para copiar na página de cada
programa e de cada pacote.

## Avisos do Windows

O `.exe` e o `.bat` não têm assinatura digital, então o Windows avisa na primeira execução de um
arquivo baixado da internet:

| Arquivo | O que aparece | O que fazer |
|---|---|---|
| `.exe` | "O Windows protegeu o computador" (SmartScreen) | **Mais informações** > **Executar assim mesmo** |
| `.bat` | "O fornecedor não pôde ser verificado" | **Executar** |
| Os dois | Controle de Conta de Usuário | **Sim** |

| SmartScreen do `.exe` | Resumo do `.exe` |
|---|---|
| ![SmartScreen](docs/img/windows-smartscreen-executar.png) | ![Resumo do .exe](docs/img/windows-exe-resumo.png) |

Prints tirados num Windows 11 25H2 real durante a bateria de testes
([relatório](docs/testes.md#bateria-em-windows-11-real)).

## Requisitos

- Windows 10 versão 1809 ou mais recente, Windows 11 ou Windows Server 2025.
- **App Installer** (winget). Se faltar ou estiver quebrado, o .exe, o .bat e o .ps1 baixam a versão oficial
  (release do winget no GitHub, com as dependências da arquitetura) e instalam antes dos programas.
  O .exe usa o `dism.exe`; os scripts, o `Add-AppxPackage`. O winget import precisa do winget já instalado.
- Permissão para aprovar o pedido de administrador (UAC).
- Internet no PC de destino: o winget baixa cada instalador do fabricante.

## Privacidade e segurança

- O site não tem servidor, banco de dados, telemetria nem contador de downloads.
- A seleção fica só no `localStorage` do seu navegador.
- Política de segurança (CSP) restrita: nenhum script de terceiros; o site só busca arquivos dele
  mesmo.
- Nomes e IDs entram no script como texto entre aspas simples, que o PowerShell não executa, porque
  o script roda como administrador. IDs do catálogo completo com acento ou símbolo ficam de fora.
- A rotina semanal fica em `%ProgramData%\WinGetToolkit`, numa pasta que só Administradores alteram.
- O winget confere o **hash** de cada instalador antes de executar.
- Achou uma falha de segurança? Veja como relatar em [SECURITY.md](SECURITY.md).

## Documentação completa

| Documento | Conteúdo |
|---|---|
| [Guia de uso](docs/guia-de-uso.md) | Passo a passo com prints: seleção, formatos, avisos do Windows, resumo e celular |
| [Arquitetura](docs/arquitetura.md) | Como o site gera cada formato, o `.exe` sem servidor, decisões, CSP, SEO e publicação |
| [Desenvolvimento](docs/desenvolvimento.md) | Rodar local, testes, adicionar app, publicar e versionar a documentação |
| [Testes](docs/testes.md) | Bateria automática e relatório da bateria em Windows 11 real |
| [Versões](CHANGELOG.md) | O que mudou em cada versão |
| [Segurança](SECURITY.md) | Como relatar uma falha de segurança e o que está no escopo |

## Para desenvolvedores

```bash
npm ci --ignore-scripts # jsdom, só para testes e pre-render (o site não tem dependência)
npm test               # bateria em JS (catálogo, scripts, páginas, SEO)
npm run test:stub      # testes do instalador .exe (Go)
npm run build:stub     # compila o .exe (ícone e versão) em src/assets/bin/
python3 -m http.server # abre o site em http://localhost:8000
```

```
index.html                  página (ponto de entrada)
src/js/apps.js              catálogo, pacotes prontos e mais usados
src/js/app.js               interface e geração dos instaladores
src/js/tema.js              aplica o tema salvo antes da primeira pintura
src/js/pagina.js            interação das páginas geradas (/apps/, /winget/)
src/css/style.css           estilos (tema claro e escuro, responsivo)
src/assets/                 logo, ícones dos apps, fonte e imagem de compartilhamento
stub/                       fonte do instalador .exe em Go (o binário é compilado no CI)
scripts/seo.js              gera as páginas, os sitemaps e a lista estática dos apps no deploy
scripts/indice-winget.py    gera o índice do catálogo completo (com filtro de IDs e textos)
scripts/catalogo-stub.js    gera stub/catalogo.go (códigos dos apps) a partir de apps.js
scripts/build-stub.sh       compila o .exe com ícone e dados de versão
tests/                      testes de dados, interface (jsdom), SEO, pwsh/, python/ e navegador/
docs/                       documentação e prints
.github/workflows/          testes em todo PR e publicação no GitHub Pages
.github/dependabot.yml      atualização semanal de npm, actions e Go
.well-known/security.txt    contato de segurança publicado no site
```

Detalhes em [Desenvolvimento](docs/desenvolvimento.md) e [Arquitetura](docs/arquitetura.md).

## Versões

O código é versionado no git. As mudanças de cada versão estão no [CHANGELOG](CHANGELOG.md), e a
documentação de cada versão também é arquivada no servidor de arquivos interno
([como funciona](docs/desenvolvimento.md#versionamento-da-documentação)).

![Rodapé](docs/img/footer.png)

## Créditos e licença

**Criado por [Caio Martin](https://caiomartin.dev).**

© 2026 Caio Martin do Nascimento. Código aberto sob a [licença MIT](LICENSE).

Os ícones em `src/assets/apps/` são marcas dos respectivos fabricantes, usadas só para identificar
os programas. A fonte Nunito é distribuída sob a [SIL Open Font License](src/assets/fonts/OFL-Nunito.txt).
