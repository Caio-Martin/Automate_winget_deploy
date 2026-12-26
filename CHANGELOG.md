# Versões

Todas as mudanças relevantes do WinGet Toolkit, por versão. O código de cada versão está no git; a
documentação de cada versão também fica arquivada no servidor de arquivos interno.

## Próxima versão (em desenvolvimento)

- **Página própria para todos os principais com ícone** (eram 1000): os 11.915 principais com ícone, fora da lista
  testada, ganham página em `/winget/<id>/`. A lista `/winget/` continua numa página só (cerca de 1,1 MB de HTML)
  e tudo segue no sitemap (cerca de 12.000 endereços). Os 1000 primeiros não mudam de endereço.

- **Telas mais enxutas**: saíram o subtítulo e os 3 passos do topo da home (o título fica), a contagem e o aviso
  do bloco "No catálogo completo do winget" na busca (o limite de 30 resultados continua) e o aviso do App
  Installer da tela "Seu instalador está pronto" (o .exe, o .bat e o PowerShell seguem instalando o winget
  quando falta).

- **+1000 ícones no catálogo completo**: a busca passa a mostrar o logo oficial de 2998 pacotes (eram 1998).
  Os novos entram no fim da lista dos mais usados, então as páginas `/winget/` não mudam de endereço.

- **Páginas dos 1000 pacotes mais usados do winget**: cada um ganha página própria em `/winget/<id>/`
  (comando de instalar e atualizar, "Adicionar à seleção" e links para outros pacotes), mais a lista em
  `/winget/`. Tudo entra no sitemap. As páginas saem do índice gerado no deploy; sem ele, nada é gerado.
- **Próximo passo claro na tela inicial**: passo a passo curto embaixo do título (marcar, gerar, executar) e
  a barra de baixo sempre à vista, com a dica "Marque os programas que quer instalar" e o botão desativado
  até a primeira escolha.
- **Títulos sem texto vazio no HTML**: os títulos das telas de pacote e de grade saem com texto padrão em vez
  de vazios até o JavaScript preencher.

PRs [#9](https://github.com/Caio-Martin/Automate_winget_deploy/pull/9), da fase 1 e das fases 2 a 4
da auditoria.

- **Busca no catálogo completo não some mais em silêncio**: quando o índice dos pacotes não carregava (erro
  na CDN logo após publicar, rede ruim, resposta cortada), a busca dizia "Nada encontrado, confira a grafia".
  Agora o índice tem até 3 tentativas (a segunda sem o `?v=` da versão), é baixado com a página ociosa, a
  tela mostra "Carregando o catálogo completo..." e, se falhar de vez, avisa e oferece "Tentar de novo".
- **Catálogo completo no `.exe`**: programas de fora da lista testada (como o WinBox da MikroTik) passam
  a poder ir no `.exe`. O mesmo binário serve para todos: o nome do arquivo leva, depois dos códigos
  testados, um bloco `_<id em base 32>` por programa. Sem número fixo: o que não cabe no nome (caminho de 260 do Windows) vai colado no fim do `.exe`; o caso comum continua sendo o mesmo binário. O stub confere o formato de cada id antes de
  chamar o winget. Só acima de 2000 programas o botão do `.exe` desliga.
- **Programa portátil ganha atalho**: pacotes `portable` (zip ou `.exe` solto) só recebem um apelido no
  PATH do winget, sem atalho, e quem procurava o programa concluía que "não instalou". O `.bat`, o `.ps1`
  e o `.exe` criam o atalho no menu Iniciar quando o programa tem janela e, quando é só linha de comando,
  dizem como usar. O resumo do `.exe` deixa de afirmar que tudo já aparece no menu Iniciar.
- **PowerShell colado**: a aba PowerShell termina com quebra de linha e sem linhas em branco. Antes, a
  última `}` ficava esperando Enter (prompt `>>`) e nada rodava.
- **Catálogo (75 apps)**: entram **ChatGPT** (`OpenAI.ChatGPT`) e **Codex** (`OpenAI.Codex`), também
  no pacote Essencial de IA; saem **LibreOffice**, **Sumatra PDF** e **GOG Galaxy**. Os códigos dos
  removidos ficam aposentados e o `.exe` continua instalando-os quando o instalador foi baixado antes.
- **Spotify** passa a vir da Microsoft Store: o pacote `Spotify.Spotify` recusa rodar como administrador.
- **Winget Import (`.json`)**: fonte da Store com o identificador certo (`StoreEdgeFD`); antes o
  `winget import` abortava com "Source required for import is not installed: msstore".
- Ícone novo do **Windows App**; "Mais usados" com Office no lugar de PowerToys, Git, Notepad++,
  Everything, ShareX e Discord; tela inicial sem "Categorias principais".
- **Desempenho (fase 1 da auditoria)**: ícones em WebP de 96 px servidos pelo próprio site (de 2,4 MB
  para 220 KB, sem o jsDelivr); abas e tela inicial pré-renderizadas no build e fonte pré-carregada
  (CLS de 0,78 para 0); arquivos versionados com o commit (`?v=`), o que impede a Cloudflare de
  misturar versões depois do deploy. Novo job confere o site no ar após publicar.
- **Ícones para fixar o site** (barra lateral, atalho, celular) com fundo sólido e `site.webmanifest`;
  o logo deixa de aparecer pequeno perto dos outros.
- Rodapé: requisito corrigido para Windows 10 **1809** (era 1709), sem "Todos os direitos
  reservados", sem os links do código e do catálogo; nome no copyright leva a caiomartin.dev.
  `CATALOGO.md` removido. Java 8 entra em "Mais usados".
- **Textos (fase 2)**: título principal com a frase de valor; "programas" e "instalador" em todo o
  site; "Mais usados" vira "Recomendados" e "Gaming" vira "Jogos"; a tela de instalação explica como
  conferir o winget; busca sem resultado mostra o termo e "Limpar busca"; foco de teclado visível.
  Fabricante real em todos os 75 apps, conferido com `winget show` na VM de teste.
- **Recursos (fase 3)**: aba **Comando** (uma linha com todos os IDs) e modo **Atualizar**
  (`winget upgrade`), os dois conferidos na VM; **link da seleção** para abrir a mesma lista em
  outro computador; endereço próprio para cada categoria e pacote, com o "voltar" do navegador.
- **SEO (fase 4)**: 89 páginas geradas no build, uma por programa (comando, versão, licença, site,
  pacotes e relacionados), pacote e categoria, com JSON-LD e no sitemap; **perguntas frequentes**
  com `FAQPage`; **404 própria** com busca; imagem de compartilhamento de 263 KB para 57 KB.
- **Essencial como vitrine**: cada app tem uma categoria real, e a aba Essencial repete os
  principais (o Chrome aparece em Essencial e em Navegadores, o WhatsApp em Comunicação). Na busca
  e em Todos cada app aparece uma vez.
- **Pacotes revisados** pelo uso real: o Essencial do Windows ficou com o que qualquer pessoa usa
  (Chrome, WhatsApp, WinRAR em português, Acrobat Reader, VLC e Office); novo pacote **Trabalho e
  escritório**; o de TI perdeu WiFiman, Revo e Windows App e ganhou AnyDesk, Everything e
  Notepad++; Dev ganhou Docker; Jogos e Mídia ficaram mais enxutos. Agora são 8 pacotes.
- **Instalador `.exe` sem tela preta**: janela do próprio Windows com barra de progresso, o
  programa atual, o andamento do download em MB, botão Cancelar e resumo no fim com link para o
  log. Testado na VM: duplo clique, UAC, progresso, resumo e cancelamento.
- **Revisão externa**:
  - **Português primeiro**: o Firefox passa a vir do pacote `Mozilla.Firefox.pt-BR` e o WinRAR
    pede o instalador pt-BR (`--locale pt-BR`). Na VM, só o WinRAR publica instalador por idioma
    entre os 71 apps do winget; os demais seguem o idioma do Windows sozinhos.
  - **Receita Federal**: categoria e pacote com IRPF 2026, Sped Contábil, Sped
    Fiscal, EFD-Contribuições e ECF. O `.exe` passa a aceitar IDs com acento. O Receitanet BX fica
    de fora até o winget corrigir o pacote (hash do instalador desatualizado).
  - **Java**: Temurin 8 (livre também para empresas) nos Recomendados e no pacote de TI; o Java 8
    da Oracle continua no catálogo, com o aviso de que é grátis só para uso pessoal.
  - **Atualizar tudo** (`winget upgrade --all`) e **Repetir toda semana** (tarefa agendada do
    Windows, com log em `%LOCALAPPDATA%\WinGetToolkit`).
  - Link da seleção em `?s=` (o `?apps=` continua funcionando).
  - **Guia** "O que instalar depois de formatar o Windows".
  - **SHA-256 do `.exe`** publicado na tela de download; com o segredo `VT_API_KEY`, o deploy
    envia o arquivo ao VirusTotal e o site linka a análise.

## v1.2.0 (06/12/2026)

PR [#7](https://github.com/Caio-Martin/Automate_winget_deploy/pull/7).

### Novo

- **Instalador `.exe`** em Go compilado no CI, com o ícone do logo e dados de versão. É o mesmo
  arquivo para todo mundo: a lista de apps vai no nome (`win-auto_<códigos>.exe`),
  o que permite acumular reputação no antivírus e assinar no futuro.
- **Formatos PowerShell (`.ps1`) e Winget Import (`.json`)**, além do `.bat`.
- **Tela inicial** com categorias principais, "Mais usados" e **pacotes prontos** (Essencial do
  Windows, Dev, TI, IA, Gaming, Mídia & Criação).
- **Nova seleção**: botão redondo no card e tela "Seus apps estão prontos"
  com abas de formato e lista dos selecionados.
- **Aba Pacotes**, antes de Todos, e **página de cada pacote**: título, descrição, selos, Instalar,
  Adicionar à seleção e os apps em grade com fabricante e ID.
- **Barra fixa no rodapé da tela** com a quantidade de selecionados, Limpar seleção e Gerar script;
  só aparece com algum app marcado.
- **Abas de categoria centralizadas**; cabeçalho sem contagem de apps, categorias e pacotes.
- **Footer novo** em colunas, com faixa própria e centralizada para o copyright.
- **Resumo app por app** no fim do `.bat` e do `.ps1`, com os mesmos motivos de falha do `.exe`.
- **SEO**: `canonical`, Open Graph com imagem PNG, JSON-LD, `robots.txt`, `sitemap.xml` e lista
  estática dos apps gerados no deploy; `favicon.ico` e ícones PNG.
- **Catálogo**: OpenVPN Connect, OpenVPN, AnyDesk e TeamViewer (76 apps).
- Fonte Nunito servida pelo próprio site; lupa da busca em SVG.
- Documentação completa com prints (`docs/`).

### Corrigido (achados rodando no Windows 11 real)

- `.ps1` baixado não rodava pela política de execução padrão: o site e o script explicam como rodar.
- `.bat` e `.ps1` diziam "Instalação concluída!" mesmo com falha e saíam sempre com código 0.
- `winget import` cancelava tudo por um pacote indisponível: o comando passa a usar `--ignore-unavailable`.
- App da Microsoft Store parava pedindo "[Y] Yes [N] No", e o texto mandava responder "S".
- A janela do administrador fechava no fim e o resumo sumia.
- O site dizia que o `.bat` não tinha aviso do Windows; ele tem ("O fornecedor não pôde ser verificado").
- A tela inicial não sumia durante a busca (`display` anulava o `hidden`).

### Alterado

- Arquivos baixados passam a se chamar `win-auto_<códigos>.exe`, `win-auto.bat` e `win-auto.ps1`.
- Chips de categoria sem contagem.
- Removida a barra flutuante de apps selecionados.
- Nenhum texto do site usa traço como separador.

### Testes

- 92 testes em JS e 10 em Go, rodando em todo PR e antes de cada publicação.
- Bateria manual em VM Windows 11 25H2 com os quatro formatos ([relatório](docs/testes.md)).

## v1.1.0 (25/11/2026)

PR [#4](https://github.com/Caio-Martin/Automate_winget_deploy/pull/4) e
[#5](https://github.com/Caio-Martin/Automate_winget_deploy/pull/5).

### Corrigido

- Geração do `.bat`: o script passa a ir em Base64 (`-EncodedCommand`) para a janela elevada.
  Antes, o PowerShell quebrava o texto nos espaços e a janela abria e fechava sem instalar nada.

### Novo

- Política de segurança (CSP) e metadados de compartilhamento na página.
- O deploy valida o catálogo e recusa ID fora do formato do winget, caracteres perigosos em nome
  ou descrição e fonte desconhecida.
- Ícones de vários apps trocados por versões em resolução maior.

## v1.0.0 (22/11/2026)

PR [#1](https://github.com/Caio-Martin/Automate_winget_deploy/pull/1),
[#2](https://github.com/Caio-Martin/Automate_winget_deploy/pull/2) e
[#3](https://github.com/Caio-Martin/Automate_winget_deploy/pull/3).

### Novo

- Primeira versão: catálogo de aplicativos em cards selecionáveis, gerando um script PowerShell
  que instala tudo pelo winget, com pedido de administrador automático.
- Tema claro e escuro, busca e categorias.
- Publicação automática no GitHub Pages a cada push na `main`.
