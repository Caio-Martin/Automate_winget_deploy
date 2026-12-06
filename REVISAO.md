# Decisões desta mudança

Documento de revisão para o PR `feat/nova-interface` → `dev`.
Registra o que foi feito, o que **não** foi feito e por quê.

---

## 1. Download em `.exe` — não implementado (e a recomendação é não implementar)

**O que foi pedido:** opção de baixar `.exe`.
**O que foi entregue:** `.ps1` e `.json` (winget import), além do `.bat` que já existia.

### Por que não dá para gerar `.exe` aqui

O site é estático e roda inteiro no navegador — não há servidor nem etapa de build.
Gerar um executável exige um compilador/linker, que não existe em JavaScript no browser.

A única alternativa tecnicamente viável seria **concatenar um stub `.exe` pré-compilado**
(versionado no repositório) com o payload do script, fazendo o stub ler o próprio final do
arquivo em tempo de execução. Isso funciona, mas traz quatro problemas sérios:

| Problema | Consequência prática |
|---|---|
| Binário sem assinatura de código | SmartScreen exibe "aplicativo não reconhecido" e bloqueia por padrão |
| Comportamento `exe → lê o próprio tail → executa PowerShell` | É a assinatura comportamental clássica de *dropper*; antivírus heurístico marca |
| Binário versionado no repo | Quebra a premissa do projeto (sem build, sem dependência, auditável lendo o fonte) |
| Manutenção | Alguém precisa recompilar e re-hospedar o stub a cada mudança |

### O que o `.bat` já resolve

O requisito real por trás do pedido é **"quero dar duplo clique e instalar"**. O `.bat`
atual faz exatamente isso: duplo clique, roda, pede elevação sozinho. Não é governado pela
política de execução do PowerShell e usa `-EncodedCommand`, então não precisa de
`Unblock-File` nem bypass. Em capacidade, o `.exe` não adicionaria nada — só os quatro
problemas acima.

A interface explica isso ao usuário no rodapé do painel, em vez de apenas omitir a opção.

**Se você quiser `.exe` mesmo assim**, o caminho honesto é um passo de build no CI
(IExpress ou PS2EXE rodando em runner Windows) publicando o executável como *release asset*
assinado — não gerado no navegador. É uma mudança de arquitetura, não um ajuste de UI, e
precisa de um certificado de assinatura de código para valer a pena.

---

## 2. "Apps mais baixados" — virou lista curada, e está rotulado como tal

**O que foi pedido:** destaques com os apps mais baixados.
**O que foi entregue:** seção "Mais usados" com 12 apps, **curada manualmente**.

O site não tem telemetria: nenhum contador de download, nenhum analytics, nada é enviado
para servidor — isso é uma garantia que o rodapé do site faz ao usuário. Logo **não existe
dado de "mais baixado"** para ordenar.

Em vez de inventar um ranking (ou introduzir rastreamento só para produzir o número), a
seção é editorial e diz isso na cara, abaixo do título: *"Lista curada — o site não tem
telemetria nem contador de downloads."* A ordem fica em `DESTAQUES`, em `src/js/apps.js`.

**Se quiser ranking real**, as opções são: (a) contar cliques no backend — exige servidor e
quebra a premissa de privacidade; (b) usar a contagem pública de instalações do
`winget-pkgs`, se/quando a Microsoft expor isso; (c) manter curado. Recomendo (c).

---

## 3. O que foi implementado

### Interface (layout copiado do site de referência)
Mesma ordem da home do site de referência: categorias → apps em destaque → pacotes.
- **Home nova** (aba "Início", padrão no primeiro acesso)
- **Categorias principais** em chips numa linha (como "Top Categories"), com contagem,
  levando para a grade filtrada. A seção grande de categorias no fim da página foi removida.
- **Mais usados** em cards compactos de 4 colunas — ícone, nome e fabricante
  (como "Trending Apps"); clicar no card seleciona o app
- **6 pacotes prontos** em 4 colunas, cada um listando os 5 primeiros apps e "+N mais"
  (como "Featured Packs"): Essencial do Windows, Essencial de Dev, Essencial de TI,
  Essencial de IA, Gaming, Mídia & Criação — um clique marca/desmarca o pacote inteiro
- Busca e clique em categoria trocam a home pela grade; "Início" volta para os destaques
- Responsivo: 4 colunas → 2 (até 1100 px) → 1 (até 560 px); chips quebram linha sem cortar
  texto. Conferido em 390, 768, 1100, 1440 e 1920 px.

### Formatos de download
- `.bat` — já existia (duplo clique)
- `.ps1` — novo, com BOM UTF-8 (sem o BOM, o PowerShell 5.1 lê como ANSI e os acentos quebram)
- `.json` — novo, formato `winget import -i winget-packages.json`, com `Sources` separados
  por fonte (`winget` x `msstore`), como o schema 2.0 exige

### Qualidade
- **44 testes** em `tests/`, rodando com `npm test` (`node --test`)
- CI agora **roda a suíte antes de publicar** e valida também packs/destaques
- `jsdom` é dependência **só de teste**; o site publicado continua sem dependência nenhuma

---

## 4. Bugs que a bateria pegou durante o desenvolvimento

Registrados porque os três passariam desapercebidos em revisão visual:

1. **Classe `.home` usada sem estilo definido** — o teste de CSS apontou; virou regra explícita.
2. **Comparação entre realms no próprio teste** — carregar o catálogo via `vm.createContext`
   fazia `assert.deepEqual([], [])` falhar, porque arrays de contextos diferentes têm
   `Array.prototype` diferentes. Trocado por `new Function`. Era bug do teste, não do código.
3. **Escopo de `window.eval` no jsdom** — avaliar `apps.js` e `app.js` em chamadas separadas
   dá `CATEGORIES is not defined`, porque cada `eval` cria escopo próprio para `const`,
   enquanto dois `<script>` no navegador compartilham o escopo. Passaram a ser avaliados juntos.

## 5. Checagem de regressão

- CSP continua `default-src 'none'` / `script-src 'self'`, sem `unsafe-inline` — há teste para isso
- Nenhum script, style ou handler inline foi introduzido (seria bloqueado em produção)
- Nenhuma cor nova em hex literal: tudo via variável de tema, então claro/escuro seguem funcionando
- O escaping do PowerShell tem teste com payload hostil (`"; calc.exe; "`) e com `$(...)`
- Os dois hex literais pré-existentes (fundo de ícone, linhas ~334 e ~354 do CSS) foram
  deixados como estão: são anteriores a esta mudança, e falhar por causa deles deixaria a
  suíte vermelha por motivo alheio ao PR
