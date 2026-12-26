# Desenvolvimento

Como rodar, testar, alterar e publicar o WinGet Toolkit.

[Voltar ao README](../README.md)

## Rodar localmente

```bash
git clone https://github.com/Caio-Martin/Automate_winget_deploy.git
cd Automate_winget_deploy
python3 -m http.server 8000      # http://localhost:8000
```

Em `localhost` os ícones vêm da pasta local, então dá para trabalhar offline. Para o botão do `.exe`
funcionar localmente, compile o stub antes (`npm run build:stub`).

Para ver as páginas geradas (`/apps/`, `/pacotes/`, `/winget/`, guias, sitemaps) como no deploy, monte
o site num diretório à parte e sirva a raiz dele (nunca `file://`; os caminhos são absolutos):

```bash
D=$(mktemp -d)
cp -r index.html favicon.ico robots.txt site.webmanifest src .well-known "$D"/
python3 scripts/indice-winget.py "$D/src/dados/winget-indice.json"   # opcional: catálogo completo e /winget/
node -e "require('./scripts/seo.js').aplicar('$D', '2026-12-26', process.cwd())"
node scripts/publicar.js "$D" local                                   # opcional: ?v= e pré-renderização
cd "$D" && python3 -m http.server 8000
```

Sem o índice, a busca mostra só a lista testada e nenhuma página `/winget/` é gerada.

## Testes

```bash
npm ci --ignore-scripts   # instala o jsdom (só para teste)
npm test                  # bateria em JS (node --test tests/*.test.js) + python3 -m unittest
npm run test:stub         # testes do instalador em Go (cd stub && go test ./...)
npm run build:stub        # compila src/assets/bin/winget-toolkit-stub.exe com ícone e versão
```

Dois grupos de teste só rodam se a ferramenta existir; sem ela, aparecem como pulados (`skip`):

| Variável | Para que serve | Exemplo |
|---|---|---|
| `WGTK_PWSH` | Caminho do PowerShell 7 (`pwsh`). Faz o parse (AST) dos `.ps1`/`.bat` gerados e **executa** a lista de programas e a rotina agendada com nomes hostis (`tests/pwsh/checar-scripts.ps1`) e simula a pasta protegida da rotina semanal (`tests/pwsh/checar-agendamento.ps1`). Sem a variável, tenta `pwsh` no PATH (o `ubuntu-latest` do CI tem) | `WGTK_PWSH=~/pwsh/pwsh npm test` |
| `WGTK_PLAYWRIGHT_PY` | Python com o Playwright instalado. Roda `tests/navegador/overflow_toque.py`, que serve o repo, abre o painel a 320, 360 e 390 px com toque e com mouse e falha se algo passar da largura | `WGTK_PLAYWRIGHT_PY=~/venv/bin/python npm test` |

No Linux sem `libicu`, o `pwsh` precisa de `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1` (o teste já passa
essa variável). Para rodar tudo, sem nenhum pulado:

```bash
WGTK_PWSH=/caminho/do/pwsh WGTK_PLAYWRIGHT_PY=/caminho/do/python npm test
```

O `npm test` também roda `python3 -m unittest` em `tests/python/` (filtro do índice,
`scripts/indice-winget.py`). Isso cria pastas `__pycache__/`, que estão no `.gitignore` (com `*.pyc`):
não versione cache do Python.

Para ativar os ganchos do git (barram termos proibidos no commit), rode uma vez
`git config core.hooksPath .githooks`. O CI faz a mesma checagem nos arquivos, nas mensagens de
commit e no nome da branch.

O que cada arquivo cobre está em [Testes](testes.md). O CI roda tudo em todo PR e o deploy só
publica se a bateria passar.

### Teste em Windows real

A bateria completa foi feita numa VM Windows 11 com arquivos baixados do próprio site: os quatro
formatos, app já instalado, pacote inexistente, app da Microsoft Store, arquivo com a marca de
internet (SmartScreen e UAC) e listas de 10 a 40 apps. Resultado e bugs corrigidos em
[Testes](testes.md#bateria-em-windows-11-real).

## Adicionar um aplicativo

1. Confira o ID exato no winget: `winget search <nome>` (ou no índice oficial).
2. Acrescente em `APPS`, em `src/js/apps.js`:

   ```js
   { id: "Fabricante.Pacote", n: 79, name: "Nome exibido", pub: "Fabricante", category: "utilities", desc: "Descrição curta" },
   ```

   `n` é o código do app no nome do instalador `.exe`: use o maior `n` existente + 1. **Nunca mude
   nem reaproveite um `n`**, porque instaladores já baixados dependem dele. Ao remover um app,
   anote o `n` dele em `CODIGOS_APOSENTADOS`.

   Para app da Microsoft Store, use o ID da Store e `source: "msstore"`. O campo opcional
   `apelidos: ["vscode", "vs code"]` faz a busca achar o app por outros nomes (não muda `n` nem o
   endereço da página).
3. Salve o ícone em `src/assets/apps/<id com pontos trocados por hífen>.png`, de preferência 512 px
   (ex.: `Google.Chrome` usa `Google-Chrome.png`).
4. Gere o WebP do ícone: `python3 scripts/icones.py`.
5. Na VM de teste, rode `winget show --id <ID> -e --source <fonte>` de **todos** os apps (um bloco
   por app, precedido de `===== show --id <ID>`) e atualize os dados das páginas de programa:
   `node scripts/detalhes-winget.js <saida.txt> AAAA-MM-DD`. O campo `pub` vem do `Publisher` dessa
   saída. O teste falha se algum app ficar sem dados.
6. Rode `npm run catalogo:stub` (atualiza `stub/catalogo.go`) e rode `npm test`. O deploy falha se faltar ícone,
   nome, descrição ou se a categoria não existir.

Se o catálogo completo do winget tiver outro pacote do mesmo programa (outro instalador, 32 bits, outro
idioma), acrescente-o em `CONHECIDOS` (`apps.js`: `pacote`, `testado`, `motivo` e, se for o caso,
`idiomas: true`). A busca e a página `/winget/` passam a indicar a versão testada.

Os ícones vêm do site oficial de cada fabricante (favicon em alta resolução ou logo público). São
marcas dos fabricantes, usadas só para identificar os programas.

### Adicionar uma categoria

Acrescente em `CATEGORIES` (`apps.js`). A aba aparece sozinha, antes de Pacotes e Todos.

## Fluxo de trabalho

1. Crie uma branch a partir de `dev` (ex.: `feat/minha-mudanca`).
2. Commits no padrão `tipo(escopo): descrição` (`feat`, `fix`, `docs`, `test`, `ci`, `chore`).
3. Abra o PR para `dev`. O workflow `testes.yml` roda a bateria.
4. De `dev` para `main`: o merge publica o site no GitHub Pages.

Na primeira publicação, **Settings > Pages > Source** precisa estar em **GitHub Actions**.

## Versionamento

- **Código**: versionado no git. A versão do projeto fica em `package.json` e cada versão tem uma
  entrada no [CHANGELOG.md](../CHANGELOG.md), com data e mudanças.
- Ao fechar uma versão: atualize `package.json`, o CHANGELOG e o selo de versão do README, e crie a
  tag `v<versão>` no commit publicado.

### Versionamento da documentação

Além do git, a documentação de cada versão é arquivada no servidor de arquivos interno:

```
\\<servidor de arquivos>\WinGet-Toolkit\
├── v1.2.0\
│   ├── VERSAO.txt          versão, data, branch, commit e PR
│   ├── README.md
│   ├── CHANGELOG.md
│   ├── LICENSE
│   └── docs\               guia de uso, arquitetura, desenvolvimento e imagens
└── ...
```

Cada pasta é uma fotografia da documentação naquela versão e não é alterada depois. Os arquivos são
Markdown e abrem em qualquer editor; as imagens ficam em `docs\img`.
