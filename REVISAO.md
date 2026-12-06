# Decisões desta mudança

Documento de revisão para o PR `feat/nova-interface` → `dev`.
Registra o que foi feito, o que **não** foi feito e por quê.

---

## 1. Instalador `.exe`: implementado copiando o site de referência, **sem assinatura**

**O que foi pedido:** opção de baixar `.exe`, copiando o comportamento do site de referência.

### Como o site de referência faz (validado desmontando um `.exe` real baixado de lá)

- O site manda a lista de apps para o servidor; um serviço fechado ("Installer_Builder")
  pega um executável pronto, grava o JSON como recurso `RT_RCDATA`, **assina** com certificado
  DigiCert da Splashtop e sobe no S3. O navegador espera e baixa.
- O executável (C++, 670 KB) chama a API do WinGet direto, pede elevação sozinho
  (`--elevated-install`) e traduz os códigos de erro do winget.

### Como fica aqui (o site continua estático, sem servidor)

- `stub/`: instalador em Go, compilado no CI com ícone do logo e dados de versão (nenhum binário
  versionado). Pede administrador (UAC), roda o winget app por app com
  `--accept-package-agreements --disable-interactivity`, traduz os códigos de erro conhecidos e
  mostra um resumo; log em `%TEMP%\winget-toolkit-*.log`.
- **A lista de apps vai no nome do arquivo**, como no Ninite: `win-auto_1s00i0g.exe`. Cada app tem
  um código fixo em `apps.js`, e o nome leva um mapa de bits desses códigos. O `.exe` é idêntico para
  todo mundo (mesmo hash), então acumula reputação no antivírus e no SmartScreen e pode ser assinado.
  A primeira versão colava a lista no fim do arquivo; foi trocada porque isso muda o hash a cada
  download e invalida qualquer assinatura.
- A CSP abriu `connect-src` **só para `'self'`** (para buscar o `.exe`); há teste garantindo isso.
- O `.exe` valida a lista antes de usar: nome fora do formato, versão de formato desconhecida, lista
  vazia e catálogo com ID ou fonte inválidos são recusados; código fora do catálogo é pulado com aviso.

### O que NÃO dá para copiar: a assinatura

Sem certificado de assinatura de código, o Windows mostra **"O Windows protegeu o computador"**
na primeira execução (Mais informações → Executar assim mesmo), e antivírus heurístico pode
desconfiar. A interface avisa isso na própria aba. O `.bat` continua disponível como
alternativa sem aviso. Para tirar o aviso: Azure Trusted Signing (~US$ 10/mês, conferir se
aceita pessoa física no Brasil) ou certificado tradicional (US$ 200 a 400/ano); o build no CI
já está no ponto de receber a etapa de assinatura.

### Testes do `.exe`

- Go (`stub/config_test.go`, 10 testes): leitura pelo nome, modo interativo, " (1)" do navegador e
  maiúsculas, arquivo renomeado, versão futura do formato, código fora do catálogo, lista vazia,
  catálogo hostil, catálogo gerado válido e **ponta a ponta com o `nomeExe()` do site**.
- JS: código `n` único e estável (com amostra fixa que não pode mudar), ida e volta do nome, catálogo
  inteiro num nome curto, `stub/catalogo.go` em dia e nenhum dado colado no binário.
- Windows 11 real: dois downloads com listas diferentes têm o mesmo hash; Explorer mostra o ícone do
  logo; Propriedades mostra produto, versão 1.2.0.0 e copyright; Defender não detecta ameaça;
  SmartScreen > Executar assim mesmo > UAC > instalou 3 de 3; arquivo renomeado dá erro claro
  (código 2); nome com " (1)" funciona.

---

## 2. "Apps mais baixados": virou lista curada, e está rotulado como tal

**O que foi pedido:** destaques com os apps mais baixados.
**O que foi entregue:** seção "Mais usados" com 12 apps, **curada manualmente**.

O site não tem telemetria: nenhum contador de download, nenhum analytics, nada é enviado
para servidor: isso é uma garantia que o rodapé do site faz ao usuário. Logo **não existe
dado de "mais baixado"** para ordenar.

Em vez de inventar um ranking (ou introduzir rastreamento só para produzir o número), a
seção é editorial e diz isso na cara, abaixo do título: *"Lista curada. O site não tem
telemetria nem contador de downloads."* A ordem fica em `DESTAQUES`, em `src/js/apps.js`.

**Se quiser ranking real**, as opções são: (a) contar cliques no backend: exige servidor e
quebra a premissa de privacidade; (b) usar a contagem pública de instalações do
`winget-pkgs`, se/quando a Microsoft expor isso; (c) manter curado. Recomendo (c).

---

## 3. O que foi implementado

### Interface (layout copiado do site de referência)
Mesma ordem da home do site de referência: categorias → apps em destaque → pacotes.
- **Home nova** (aba "Início", padrão no primeiro acesso)
- **Categorias principais** em chips numa linha (como "Top Categories"), com contagem,
  levando para a grade filtrada. A seção grande de categorias no fim da página foi removida.
- **Mais usados** em cards compactos de 4 colunas: ícone, nome e fabricante
  (como "Trending Apps"); clicar no card seleciona o app
- **6 pacotes prontos** em 4 colunas, cada um listando os 5 primeiros apps e "+N mais"
  (como "Featured Packs"): Essencial do Windows, Essencial de Dev, Essencial de TI,
  Essencial de IA, Gaming, Mídia & Criação: um clique marca/desmarca o pacote inteiro
- Busca e clique em categoria trocam a home pela grade; "Início" volta para os destaques
- Responsivo: 4 colunas → 2 (até 1100 px) → 1 (até 560 px); chips quebram linha sem cortar
  texto. Conferido em 390, 768, 1100, 1440 e 1920 px.

### Formatos de download
- `.bat`: já existia (duplo clique)
- `.ps1`: novo, com BOM UTF-8 (sem o BOM, o PowerShell 5.1 lê como ANSI e os acentos quebram)
- `.json`: novo, formato `winget import -i winget-packages.json`, com `Sources` separados
  por fonte (`winget` x `msstore`), como o schema 2.0 exige

### Qualidade
- **44 testes** em `tests/`, rodando com `npm test` (`node --test`)
- CI agora **roda a suíte antes de publicar** e valida também packs/destaques
- `jsdom` é dependência **só de teste**; o site publicado continua sem dependência nenhuma

---

## 4. Bugs que a bateria pegou durante o desenvolvimento

Registrados porque os três passariam desapercebidos em revisão visual:

1. **Classe `.home` usada sem estilo definido**: o teste de CSS apontou; virou regra explícita.
2. **Comparação entre realms no próprio teste**: carregar o catálogo via `vm.createContext`
   fazia `assert.deepEqual([], [])` falhar, porque arrays de contextos diferentes têm
   `Array.prototype` diferentes. Trocado por `new Function`. Era bug do teste, não do código.
3. **Escopo de `window.eval` no jsdom**: avaliar `apps.js` e `app.js` em chamadas separadas
   dá `CATEGORIES is not defined`, porque cada `eval` cria escopo próprio para `const`,
   enquanto dois `<script>` no navegador compartilham o escopo. Passaram a ser avaliados juntos.

## 5. Checagem de regressão

- CSP continua `default-src 'none'` / `script-src 'self'`, sem `unsafe-inline`: há teste para isso
- Nenhum script, style ou handler inline foi introduzido (seria bloqueado em produção)
- Nenhuma cor nova em hex literal: tudo via variável de tema, então claro/escuro seguem funcionando
- O escaping do PowerShell tem teste com payload hostil (`"; calc.exe; "`) e com `$(...)`
- Os dois hex literais pré-existentes (fundo de ícone, linhas ~334 e ~354 do CSS) foram
  deixados como estão: são anteriores a esta mudança, e falhar por causa deles deixaria a
  suíte vermelha por motivo alheio ao PR

---

## 6. Bateria em Windows 11 real (VM de teste)

Windows 11 Pro 25H2, winget 1.26 → 1.29 (atualizou sozinho durante os testes). Arquivos gerados
**pelo próprio site** num Chromium (seleção → Instalar → baixar), enviados à VM com hash conferido
e executados como o usuário logado. Instalação conferida com `winget list` / `Get-AppxPackage`.

### Rodada 1: o que passou

- `.bat`, `.ps1` (com bypass), `winget import` e `.exe`: 7-Zip + Notepad++ + SumatraPDF instalados.
- App já instalado: segue sem travar ("nenhuma versão mais nova").
- `.exe` com pacote inexistente: instala o resto, resumo "2 de 3", sai com código 1.
- `.exe` com app da Microsoft Store (WhatsApp): instala sem prompt.
- `.exe` "baixado da internet" (Mark of the Web), duplo clique sem admin: SmartScreen →
  Mais informações → **Executar assim mesmo** → UAC amarelo (fornecedor desconhecido) → Sim →
  instala; acentos, ✓ e linhas do resumo corretos no console.
- Colar o script no PowerShell: funciona (a política de execução não vale para comando colado).
- Modo não silencioso: instala (o winget usa "silencioso com progresso" por padrão na maioria).
- `.bat` com 10, 20 e 40 apps (linha de até 16 mil caracteres): inicia normalmente.

### Rodada 1: bugs encontrados (todos corrigidos)

| # | Problema na execução real | Correção |
|---|---|---|
| 1 | `.ps1` baixado não roda: "a execução de scripts foi desabilitada" (política padrão Restricted) | Aba e cabeçalho do script ensinam "botão direito → Executar com o PowerShell" e o comando com `-ExecutionPolicy Bypass` |
| 2 | `.bat`/`.ps1` diziam "Instalação concluída!" mesmo com app falhando | Resultado por app via `$LASTEXITCODE`, códigos traduzidos (os mesmos do `.exe`) e resumo `[OK]/[FALHA]` |
| 3 | `.bat`/`.ps1` saíam sempre com código 0 | Saem com 1 se algo falhou; o `.bat` guarda o código antes do `pause` |
| 4 | `winget import -i` (comando da aba) cancelava TUDO por um pacote indisponível | Comando passa a ter `--ignore-unavailable --accept-package-agreements --accept-source-agreements` |
| 5 | App da Store parava em "[Y] Yes [N] No" e o texto mandava responder "S" | `--accept-package-agreements --disable-interactivity`; aviso do "S" removido |
| 6 | Site dizia que o `.bat` não tinha aviso; baixado, o Windows mostra "O fornecedor não pôde ser verificado" | Texto corrigido nas abas `.exe` e Batch e no README |
| 7 | Janela do administrador fechava no fim: o usuário nunca via o resultado | Janela elevada espera Enter; a original informa se terminou com falhas |

Cada correção tem teste de regressão em `tests/toolkit.test.js` (bloco "Regressões achadas rodando
os arquivos num Windows 11 real").

### Rodada 2: reteste com os arquivos corrigidos

- `.bat` com pacote inexistente: resumo `[OK] 7-Zip`, `[OK] Notepad++`, `[FALHA] … pacote não
  encontrado`, "2 de 3", código 1.
- `.bat` com WhatsApp (Store): instalou sem prompt, "2 de 2", código 0.
- `winget import` com o comando novo: pulou o pacote ausente e instalou os outros dois.
- `.bat` baixado + duplo clique: aviso → Executar → UAC → Sim → janela do administrador **fica
  aberta** com o resumo; a original mostra "Terminou com falhas: confira o resumo…".
- `.ps1` baixado (com marca de internet) pelo comando do "Executar com o PowerShell": "3 de 3", código 0.

### Limitações conhecidas

- `.exe` e `.bat` sem assinatura continuam mostrando aviso do Windows na primeira execução.
- O winget pode se atualizar sozinho pela Store durante uma instalação e abortar o app em curso
  (visto uma vez na VM: código 0x80004004). Rodar de novo resolve.

