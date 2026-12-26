# Testes

Como o WinGet Toolkit é testado: a bateria automática (Node, PowerShell, Python e Go), que roda em
todo PR, e o roteiro manual num Windows 11 real (VM 103).

[Voltar ao README](../README.md)

## Como rodar

| O que | Comando | Observação |
|---|---|---|
| Bateria do site | `npm test` | `node --test "tests/*.test.js"`. Precisa do `jsdom` (`npm ci --ignore-scripts`); sem ele os testes de página avisam "rode `npm install`" |
| Com PowerShell 7 | `WGTK_PWSH=/caminho/do/pwsh npm test` | Sem a variável, procura `pwsh` no PATH (o `ubuntu-latest` do CI tem). Sem nenhum, os testes `(pwsh)` são pulados |
| Com Playwright | `WGTK_PLAYWRIGHT_PY=/caminho/do/python npm test` | Python com o pacote `playwright` e o Chromium instalados. Sem a variável, o teste de largura do painel é pulado |
| Tudo, sem pulados | `WGTK_PWSH=/caminho/do/pwsh WGTK_PLAYWRIGHT_PY=/caminho/do/python npm test` | No fim, confira `# skipped 0` |
| Filtro do índice (Python) | `python3 -m unittest discover -s tests/python` | O `npm test` já roda isso. Cria `__pycache__/`, que não se versiona |
| Stub Go do `.exe` | `npm run test:stub` (ou `cd stub && go test ./...`) | O CI roda junto com o `npm test`. Pega erro de nome de `.exe` que o Node não vê |
| Termos proibidos | `bash scripts/termos-proibidos.sh arvore` | Também `mensagem <arquivo>` (mensagem de commit) e `historico <base>` |

No Linux sem `libicu`, o `pwsh` precisa de `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1`; o teste já passa
essa variável ao chamar o PowerShell.

O CI (`.github/workflows/testes.yml`) confere os termos proibidos, roda `npm test` e
`npm run test:stub` e compila o `.exe` em todo PR. O deploy só publica se a bateria passar e, depois
de publicar, confere o site no ar.

## Bateria automática

Os testes de página (jsdom) carregam o `index.html` real com `apps.js` e `app.js`, clicam como uma
pessoa e leem os arquivos gerados. Os de build montam o site num diretório temporário com
`scripts/seo.js` e `scripts/publicar.js`, como o deploy faz.

### Catálogo e dados

| Arquivo | O que cobre |
|---|---|
| `tests/toolkit.test.js` (parte do catálogo) | Ícone de todo app (PNG e WebP 96 px, sem CDN), IDs únicos e no formato do winget, nomes sem caractere que escape string ou HTML, categorias, fonte `winget`/`msstore`, pacotes sem ID inexistente ou repetido, destaques |
| `tests/dados-catalogo.test.js` | `CONHECIDOS` (pacote do catálogo completo que repete um testado: "Use a versão testada"), variantes de idioma (canonical, fora do sitemap), `rel=nofollow` no "Gerar instalador", `robots.txt` sem `/src/dados/`, pacotes novos só com apps testados |
| `tests/melhorias.test.js` | Conteúdo dos Recomendados e dos pacotes (Essencial do Windows, Essencial de TI, Mídia & Criação, Trabalho e escritório, Receita Federal), FAQ, aba Essencial, ícones novos |
| `tests/otimizacao.test.js` | App da vitrine Essencial também na categoria real, "Todos" sem repetição, pacotes com tema coerente, endereços antigos de pacote continuam |
| `tests/revisao.test.js` | `--locale` só no WinRAR, Java Oracle e Temurin, Receita Federal com IDs com acento, link `?s=` (e o antigo `?apps=`), modo Atualizar, tarefa semanal, guias, sem SHA-256 do `.exe` no site |
| `tests/fases.test.js` (parte dos dados) | Fabricante de todo app vindo do `winget show` da VM, slugs únicos, `detalhes-winget.js` |

### Busca, seleção e interface

| Arquivo | O que cobre |
|---|---|
| `tests/integracao.test.js` | Home (pacotes, destaques, categorias), aba Início ativa, Adicionar/Remover pacote, barra fixa com dica, aba Pacotes antes de Todos, busca e estado vazio, categorias, painel com os downloads, instalação silenciosa, `localStorage`, nenhum erro de console |
| `tests/busca-selecao.test.js` | Busca sem acento e sem caixa (testados e catálogo completo), fabricante, categoria, apelidos e ordem de relevância; poda de IDs inexistentes; seleção entre abas (`storage`) e na volta do cache (`pageshow`); aviso do link com extras; espera antes de buscar no catálogo completo |
| `tests/catalogo-completo.test.js` | Índice baixado só na busca, seção própria, extras no script, no `.json` e no `.exe` mas não no link, nome do `.exe` com extras em base 32, ID com acento ou homoglifo fora dos instaladores, lista longa anexada ao `.exe`, índice fora do ar (Tentar de novo), atalho de portátil, principais com ícone |
| `tests/compartilhar.test.js` | Menu Compartilhar (Copiar link, WhatsApp, teclado, Esc, clique fora), `navigator.share`, faixa "Lista compartilhada com você", Substituir/Juntar/Manter, link sem código válido, Voltar do navegador fecha a faixa |
| `tests/interacao.test.js` | Anúncios para leitor de tela (`#anuncio`), foco ao abrir e fechar a tela de instalação, Esc e Voltar, Desfazer depois de limpar (8 s), remoção de pacote sem tirar o que é de outro, setas nas abas de formato e no Instalar/Atualizar, textos pós-download do `.bat` e do `.exe`, botão da página do programa |
| `tests/fases.test.js` (parte da interface) | Rotas `/pacotes/` e `/categorias/` com Voltar, um `h1` por tela, `?q=` e `?instalar=1`, painel sem a aba Comando, home sem subtítulo, vídeos tutoriais, `--scope machine` no winget 1.30 |
| `tests/f1-correcoes.test.js` | Correções do QA: fabricante com escape (`decodificarFabricante`), clique no card CONHECIDO, variantes do Firefox, "café" não acha McAfee, singular/plural, anúncio por formato, termos do README e do guia, CSS do painel. Com `WGTK_PLAYWRIGHT_PY`, roda `tests/navegador/overflow_toque.py`: painel a 320, 360 e 390 px com toque e com mouse, sem passar da largura |
| `tests/visual-a11y.test.js` | Contraste AA nos dois temas, tema escuro igual com e sem `data-theme`, alvos de toque e reflow no celular, movimento reduzido, lista `/winget/` em linhas simples, tema salvo aplicado no `<head>` |
| `tests/conteudo-x2.test.js` | FAQ (8 perguntas, JSON-LD igual ao visível), selos dos botões, rodapé (privacidade e guias), termos padronizados ("winget import", "arquivo .bat"), guias novos |

### Scripts gerados (`.ps1`, `.bat`, `.json`)

| Arquivo | O que cobre |
|---|---|
| `tests/toolkit.test.js` (parte dos scripts) | Só os apps marcados, `--silent`, fonte da Store, elevação, `psLiteral` (aspas simples que nada interpreta), nomes hostis (aspas tipográficas, `$()`, crase, quebra de linha), ID do catálogo completo só com `[A-Za-z0-9._+-]`, rotina semanal em `%ProgramData%` protegida antes de gravar e migração da antiga, atalho de portátil só no menu certo, `.bat` com o script depois do `exit /b` e payload comprimido na elevação, instalação do winget quando falta, `winget import` com JSON válido |
| `tests/pwsh/checar-scripts.ps1` | Chamado pelo teste `script (pwsh)`: confere o AST do `.ps1` e da rotina agendada e executa a lista de apps e a rotina com winget falso. Nenhum arquivo `PWN_*` pode aparecer |
| `tests/pwsh/checar-agendamento.ps1` | Chamado pelo teste `agendar (pwsh)`: simula a pasta protegida com icacls, `Get-Acl` e tarefa agendada falsos (migração, pasta plantada, link, pasta já protegida, corrida, ACL que não pegou). Não prova a ACL real do NTFS: isso só na VM |
| `tests/toolkit.test.js` (regressões da VM) | Testes `script (VM)`, `bat (VM)` e `site (VM)`: os bugs achados no Windows real (abaixo) não voltam |

### Instalador `.exe`

| Arquivo | O que cobre |
|---|---|
| `tests/toolkit.test.js` (parte do `.exe`) | Código `n` único e estável, app removido continua instalando pelo `.exe` antigo, nome do arquivo com a lista e o modo (ida e volta), `stub/catalogo.go` em dia com `apps.js`, regex do stub igual ao formato do site, anexo só quando a lista não cabe no nome |
| `tests/otimizacao.test.js` (parte do `.exe`) | Compilado como app de janela, com manifesto de interface, winget sem console e progresso nativo |
| `stub/config_test.go` | Lista lida do nome, arquivo renomeado (mensagem clara), " (1)" do navegador, formato futuro, código fora do catálogo, catálogo hostil, nome igual ao `nomeExe()` do site, ID com acento e idioma, extras (maiúsculas, fora do ASCII, repetidos, hostis, sem teto fixo) |
| `stub/anexo_test.go` | Lista anexada ao fim do `.exe`: corrompida recusada, hostil barrada, sem duplicar com o nome |
| `stub/atalho_test.go` | Atalho de portátil: pasta do pacote, programa com janela, só linha de comando, menu do usuário para portátil em `%LOCALAPPDATA%` |
| `stub/log_test.go` | Log com nome aleatório dentro da pasta, sem seguir link plantado |
| `stub/progresso_test.go` | Leitura do progresso do winget em português e inglês, unidades, percentual geral |
| `stub/winget_test.go` | Instalação do winget quando falta: argumentos do `dism`, arquitetura, dependências só da arquitetura certa |

### Build, SEO e publicação

| Arquivo | O que cobre |
|---|---|
| `tests/seo.test.js` | Título, description, canonical, `lang`, `h1`, Open Graph e Twitter, `og:image` 1200x630, JSON-LD e FAQPage, manifest, favicon, `robots.txt`, sitemap, `seo.js` no site montado, deploy publica `robots.txt` e `favicon.ico` |
| `tests/seo-paginas.test.js` | Títulos únicos (até 60) e descriptions (até 155) em todo o site, diferenciais de nomes repetidos, Open Graph nas páginas geradas, links internos entre `/apps/` e `/winget/`, sitemap em índice, JSON-LD sem avaliação inventada |
| `tests/paginas-winget.test.js` | Sem índice nenhuma página `/winget/`; com índice, uma por principal com ícone, mais a lista, todas no sitemap; nenhum curado duplicado |
| `tests/fases.test.js` (parte das páginas) | Uma página por programa, pacote e categoria, `title`/description/canonical próprios, JSON-LD, `noscript`, 404 sem indexação, `pagina.js` grava na mesma seleção |
| `tests/publicar.test.js` | `?v=<commit>` em CSS, JS e ícones, recusa versão inválida, home pré-renderizada sem duplicar ao redesenhar, deploy confere o site no ar |
| `tests/toolkit.test.js` (parte do HTML/CSS) | CSP sem `unsafe-inline` nem `eval`, nenhum script ou estilo inline, todo `getElementById` com elemento, `hidden` vence `display`, toda classe usada existe no CSS, cores por variável de tema, textos sem traço como separador, rodapé |
| `tests/python/test_indice_winget.py` | `scripts/indice-winget.py`: IDs ruins (homoglifo, acento, `& , ! $ '`, espaço, mais de 100 caracteres) ficam de fora, nomes perdem controle, aspas tipográficas e invisíveis, nomes reais preservados, fabricante com escape decodificado ou zerado, script inteiro com msix falso |

## Teste de termos proibidos

O site, o repositório, as mensagens de commit e os PRs não citam concorrentes nem o site de
referência de layout. A regra mora em `scripts/termos-proibidos.sh` (os termos ficam partidos no
próprio arquivo, para ele não conter o texto que procura) e é aplicada em três lugares:

- `tests/toolkit.test.js`, teste "repositorio: nenhum arquivo versionado menciona termo proibido",
  com a mesma regex;
- ganchos do git em `.githooks/` (`pre-commit` roda `arvore`, `commit-msg` roda `mensagem`), ativados
  com `git config core.hooksPath .githooks`;
- CI, em todo PR (`arvore` e `historico` dos commits do PR).

Termo novo entra no script. Antes de commitar: `bash scripts/termos-proibidos.sh arvore` e
`bash scripts/termos-proibidos.sh mensagem <arquivo da mensagem>`.

## Roteiro manual na VM 103 (Windows 11 real)

O que o Linux não prova (ACL real do NTFS, tarefa agendada, UAC, winget de verdade) se confere na
VM 103 `vm-test`: Windows 11 Pro, usuário `adm` (admin), PowerShell 5.1 e winget 1.30. Última
rodada: 26/12/2026; passaram os itens 2, 3.1 a 3.4 e 4 (o 3.5 não se aplica).

### 1. Preparar

1. Tire um snapshot só de disco com a VM desligada, ligue e abra a sessão do `adm` (confira com `quser`).
2. Gere os arquivos **pelo próprio site** da branch (download no navegador, ou jsdom capturando os
   Blobs de `downloadBtn`/`downloadPs1Btn`, que sai idêntico). O `.exe` sai de
   `npm run build:stub` e precisa ter o nome que o site daria (`win-auto_<códigos>.exe`).
3. Envie à VM (servidor HTTP local e `Invoke-WebRequest`) e confira o SHA-256.
4. Para o usuário comum, crie uma conta local só em Usuários com senha gerada dentro da VM e dê
   `SeBatchLogonRight` (secedit) para rodar tarefa com ela. Sem isso a tarefa fica em 267011, calada.

### 2. Instalar (regressão)

Com 7-Zip, Notepad++ e VLC, um formato por vez, desinstalando entre eles:

1. `.ps1` (`powershell -NoProfile -ExecutionPolicy Bypass -File ...`): `[OK]` nos 3 e
   `3 de 3 concluido(s)`, saída 0.
2. `.bat` (`cmd /c arquivo.bat < nul`): mesmo resultado, `RC=0`.
3. `.exe` elevado: janela "Pronto: 3 de 3 programas instalados", log em
   `%TEMP%\winget-toolkit-<data>-<aleatório>.log`.
4. Em todos, `winget list -e --id <ID>` acha os 3.

Rodadas anteriores também conferiram o `winget import`, app já instalado, pacote inexistente
("2 de 3", saída 1), app da Store sem prompt, o `.exe` baixado da internet (SmartScreen, Mais
informações, Executar assim mesmo, UAC), arquivo renomeado (código 2) e nome com " (1)".

### 3. Atualizar e repetir toda semana

1. **Instalação nova** (Atualizar + "repetir toda semana", 7-Zip): resumo
   `[OK] Agendamento semanal domingo 12h; log em C:\ProgramData\WinGetToolkit`.
   `icacls C:\ProgramData\WinGetToolkit` lista só Administradores e SISTEMA (F) e Usuários (RX),
   sem herança; dono Administradores. Tarefa `\WinGetToolkit-Atualizar` com `powershell.exe` pelo
   caminho completo, início no próximo domingo. `Start-ScheduledTask` grava
   `atualizacao.log` com `7-Zip: codigo ...`.
2. **Migração**: rode antes um script da versão antiga (rotina em `%LOCALAPPDATA%`) e depois o novo.
   A tarefa continua uma só e aponta para `%ProgramData%`; `%LOCALAPPDATA%\WinGetToolkit\atualizar.ps1`
   some; o log antigo fica.
3. **Usuário comum**: gravar, criar, renomear ou apagar na pasta e mexer na ACL dá acesso negado;
   ler o log funciona.
4. **Pasta plantada e junção**: o comum cria a pasta (com rotina maliciosa) ou uma junção no lugar.
   O script novo, como admin, renomeia para `WinGetToolkit.antiga-<data>` sem abrir nada, cria a
   pasta real com a ACL certa, e a rotina plantada nunca roda. Rodar 2 vezes seguidas reaproveita a
   pasta.
5. Rodar sem elevar não se aplica: o script pede o UAC sozinho e, recusado, para antes de agendar.

### 4. Programa portátil (atalho)

Com o WinBox (`Mikrotik.Winbox`, catálogo completo):

- elevado, o winget 1.30 recusa o escopo de usuário e o script tenta de novo com `--scope machine`:
  `[OK] WinBox instalado (programa portatil: atalho criado no menu Iniciar)`, atalho no menu de
  todos (o `.exe` está em Program Files);
- instalado em escopo de usuário (sem elevar, `--scope user`), o atalho vai para o menu do usuário
  atual (`%APPDATA%\Microsoft\Windows\Start Menu\Programs`) e não para o de todos.

### 5. Fechar

Apague a tarefa, `C:\ProgramData\WinGetToolkit*`, as pastas de teste e a conta comum, volte o
snapshot e apague o snapshot criado no passo 1.

### Bugs que o Windows real já pegou

Cada um tem teste de regressão em `tests/toolkit.test.js` ou `tests/fases.test.js`.

| # | Problema na execução real | Correção |
|---|---|---|
| 1 | `.ps1` baixado não roda: "a execução de scripts foi desabilitada" | O painel ensina "botão direito, Executar com o PowerShell" e o comando com `-ExecutionPolicy Bypass` |
| 2 | Resumo dizia "concluída" mesmo com app falhando | Resultado por app via `$LASTEXITCODE`, códigos traduzidos e resumo `[OK]`/`[FALHA]` |
| 3 | `.bat`/`.ps1` saíam sempre com código 0 | Saem com 1 se algo falhou; o `.bat` guarda o código antes do `pause` |
| 4 | `winget import` cancelava tudo por um pacote indisponível | `--ignore-unavailable --accept-package-agreements --accept-source-agreements` |
| 5 | App da Store parava em "[Y] Yes [N] No" | `--accept-package-agreements --disable-interactivity` |
| 6 | O site dizia que o `.bat` não tinha aviso do Windows | Textos do painel e do README corrigidos |
| 7 | Janela do administrador fechava sem mostrar o resultado | Janela elevada espera Enter |
| 8 | winget 1.30 recusa pacote de escopo de usuário como administrador | Nova tentativa com `--scope machine` |
| 9 | Linha de comando do `.bat` passava de 32.767 caracteres com muitos apps | Script em texto depois do `exit /b` e payload comprimido na elevação |

### Limitações conhecidas

- `.exe` e `.bat` sem assinatura mostram aviso do Windows na primeira execução.
- O winget pode se atualizar sozinho pela Store durante uma instalação e abortar o app em curso
  (0x80004004). Rodar de novo resolve.
- `winget uninstall` de um portátil não apaga o atalho que o Toolkit criou.
- Colar o script no PowerShell foi conferido à mão numa rodada antiga; não dá para repetir pela
  tarefa agendada da VM.
- WinBox pelo `.bat` e pelo `.exe` não foi testado (no winget 1.30 elevado cai no mesmo ramo do `.ps1`).
