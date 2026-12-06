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

## Testes

```bash
npm install          # instala o jsdom (só para teste)
npm test             # 89 testes em JS
npm run test:stub    # 8 testes do instalador em Go
npm run build:stub   # compila src/assets/bin/winget-toolkit-stub.exe com ícone e versão
```

| Arquivo | O que cobre |
|---|---|
| `tests/toolkit.test.js` | Catálogo e pacotes, geração do `.ps1`, `.bat` e `.json`, escaping contra injeção, `.exe` (nome do arquivo e códigos dos apps), CSP, CSS, regressões achadas no Windows real, textos sem traço, footer |
| `tests/integracao.test.js` | Página real no jsdom: abas, aba Pacotes, busca, seleção, botão Instalar, tela de instalação, downloads, `localStorage` |
| `tests/seo.test.js` | Metadados, `robots.txt`, sitemap, lista estática do deploy, ícones |
| `stub/config_test.go` | Leitura da lista pelo nome do `.exe`, arquivo renomeado, " (1)" do navegador, catálogo hostil e ponta a ponta com o `nomeExe()` do site |

O CI roda tudo em todo PR. O deploy só publica se a bateria passar.

### Teste em Windows real

A bateria completa foi feita numa VM Windows 11 com arquivos baixados do próprio site: os quatro
formatos, app já instalado, pacote inexistente, app da Microsoft Store, arquivo com a marca de
internet (SmartScreen e UAC) e listas de 10 a 40 apps. Resultado e bugs corrigidos em
[REVISAO.md, seção 6](../REVISAO.md#6-bateria-em-windows-11-real-vm-de-teste).

## Adicionar um aplicativo

1. Confira o ID exato no winget: `winget search <nome>` (ou no índice oficial).
2. Acrescente em `APPS`, em `src/js/apps.js`:

   ```js
   { id: "Fabricante.Pacote", n: 77, name: "Nome exibido", category: "utilities", desc: "Descrição curta" },
   ```

   `n` é o código do app no nome do instalador `.exe`: use o maior `n` existente + 1. **Nunca mude
   nem reaproveite um `n`**, porque instaladores já baixados dependem dele. Ao remover um app,
   anote o `n` dele em `CODIGOS_APOSENTADOS`.

   Para app da Microsoft Store, use o ID da Store e `source: "msstore"`.
3. Salve o ícone em `src/assets/apps/<id com pontos trocados por hífen>.png`, de preferência 512 px
   (ex.: `Google.Chrome` usa `Google-Chrome.png`).
4. Rode `npm run catalogo:stub` (atualiza `stub/catalogo.go`), atualize o [CATALOGO.md](../CATALOGO.md) e rode `npm test`. O deploy falha se faltar ícone,
   nome, descrição ou se a categoria não existir.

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

Além do git, a documentação de cada versão é arquivada no servidor de arquivos do homelab:

```
\\192.168.1.103\dfs\Hermes\WinGet-Toolkit\
├── v1.2.0\
│   ├── VERSAO.txt          versão, data, branch, commit e PR
│   ├── README.md
│   ├── CHANGELOG.md
│   ├── CATALOGO.md
│   ├── REVISAO.md
│   ├── LICENSE
│   └── docs\               guia de uso, arquitetura, desenvolvimento e imagens
└── ...
```

Cada pasta é uma fotografia da documentação naquela versão e não é alterada depois. Os arquivos são
Markdown e abrem em qualquer editor; as imagens ficam em `docs\img`.
