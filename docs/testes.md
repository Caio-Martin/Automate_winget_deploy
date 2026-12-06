# Testes

Como o WinGet Toolkit é testado: a bateria automática que roda em todo PR e a bateria manual
num Windows 11 real.

## Bateria automática

| Arquivo | O que cobre |
|---|---|
| `tests/toolkit.test.js` | Catálogo e pacotes, geração do `.ps1`, `.bat` e `.json`, escaping contra injeção, `.exe` (nome do arquivo e códigos dos apps), CSP, CSS, regressões achadas no Windows real, textos sem traço, footer, termos proibidos no repositório |
| `tests/integracao.test.js` | Página real no jsdom: abas, aba Pacotes, busca, seleção, botão Instalar, tela de instalação, downloads, `localStorage` |
| `tests/seo.test.js` | Metadados, `robots.txt`, sitemap, lista estática do deploy, ícones |
| `stub/config_test.go` | Leitura da lista pelo nome do `.exe`, arquivo renomeado, " (1)" do navegador, catálogo hostil e ponta a ponta com o `nomeExe()` do site |

O CI roda tudo em todo PR e compila o `.exe`. O deploy só publica se a bateria passar.

### Checagens de regressão

- CSP continua `default-src 'none'` / `script-src 'self'`, sem `unsafe-inline`.
- Nenhum script, estilo ou handler inline (seria bloqueado em produção).
- Cores novas só por variável de tema, para claro e escuro seguirem funcionando.
- O escaping do PowerShell tem teste com payload hostil (`"; calc.exe; "`) e com `$(...)`.

### Bugs de teste já encontrados

1. **Classe `.home` usada sem estilo definido**: o teste de CSS apontou; virou regra explícita.
2. **Comparação entre realms**: carregar o catálogo via `vm.createContext` fazia
   `assert.deepEqual([], [])` falhar, porque arrays de contextos diferentes têm `Array.prototype`
   diferentes. Trocado por `new Function`.
3. **Escopo de `window.eval` no jsdom**: avaliar `apps.js` e `app.js` em chamadas separadas dá
   `CATEGORIES is not defined`; no navegador dois `<script>` compartilham o escopo. Passaram a ser
   avaliados juntos.

## Bateria em Windows 11 real

Windows 11 Pro 25H2, winget 1.26 a 1.29 (atualizou sozinho durante os testes). Arquivos gerados
**pelo próprio site** num Chromium (seleção, Instalar, baixar), enviados à VM com hash conferido e
executados como o usuário logado. Instalação conferida com `winget list` e `Get-AppxPackage`.

### O que passou

- `.bat`, `.ps1` (com bypass), `winget import` e `.exe`: 7-Zip, Notepad++ e SumatraPDF instalados.
- App já instalado: segue sem travar ("nenhuma versão mais nova").
- `.exe` com pacote inexistente: instala o resto, resumo "2 de 3", sai com código 1.
- `.exe` com app da Microsoft Store (WhatsApp): instala sem prompt.
- `.exe` baixado da internet (Mark of the Web), duplo clique sem admin: SmartScreen, Mais
  informações, **Executar assim mesmo**, UAC, Sim, instala; acentos e resumo corretos no console.
- `.exe`: dois downloads com listas diferentes têm o mesmo hash; Explorer, UAC e Propriedades
  mostram o ícone do logo; Propriedades mostra produto, versão e copyright; o Defender não detecta
  ameaça; arquivo renomeado dá erro claro (código 2); nome com " (1)" funciona.
- Colar o script no PowerShell funciona (a política de execução não vale para comando colado).
- `.bat` com 10, 20 e 40 apps (linha de até 16 mil caracteres): inicia normalmente.

### Bugs encontrados e corrigidos

| # | Problema na execução real | Correção |
|---|---|---|
| 1 | `.ps1` baixado não roda: "a execução de scripts foi desabilitada" | A aba ensina "botão direito, Executar com o PowerShell" e o comando com `-ExecutionPolicy Bypass` |
| 2 | `.bat`/`.ps1` diziam "Instalação concluída!" mesmo com app falhando | Resultado por app via `$LASTEXITCODE`, códigos traduzidos e resumo `[OK]/[FALHA]` |
| 3 | `.bat`/`.ps1` saíam sempre com código 0 | Saem com 1 se algo falhou; o `.bat` guarda o código antes do `pause` |
| 4 | `winget import -i` cancelava tudo por um pacote indisponível | Comando com `--ignore-unavailable --accept-package-agreements --accept-source-agreements` |
| 5 | App da Store parava em "[Y] Yes [N] No" | `--accept-package-agreements --disable-interactivity` |
| 6 | Site dizia que o `.bat` não tinha aviso; baixado, o Windows mostra "O fornecedor não pôde ser verificado" | Texto corrigido nas abas e no README |
| 7 | Janela do administrador fechava no fim e o usuário não via o resultado | Janela elevada espera Enter; a original informa se terminou com falhas |

Cada correção tem teste de regressão em `tests/toolkit.test.js`. O reteste com os arquivos
corrigidos passou nos mesmos cenários.

### Limitações conhecidas

- `.exe` e `.bat` sem assinatura continuam mostrando aviso do Windows na primeira execução.
- O winget pode se atualizar sozinho pela Store durante uma instalação e abortar o app em curso
  (código 0x80004004). Rodar de novo resolve.
