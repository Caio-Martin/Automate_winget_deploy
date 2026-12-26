# Guia de uso

Passo a passo para escolher os programas, baixar o instalador e rodar no Windows. Os prints do
Windows foram tirados num Windows 11 25H2 real.

> **Prints do site desatualizados.** Os prints da interface (tela inicial, pacotes, busca, painel e
> celular) são de antes de 26/12/2026: mostram textos e botões antigos ("Monte seu PC novo em um
> clique", "Gerar script", "Seus apps estão prontos" e os nomes antigos das abas). O texto deste guia descreve a
> tela atual. Cada print antigo está marcado abaixo.

[Voltar ao README](../README.md)

## Sumário

1. [Tela inicial](#1-tela-inicial)
2. [Encontrar os programas](#2-encontrar-os-programas)
3. [Lista testada e catálogo completo](#3-lista-testada-e-catálogo-completo)
4. [Marcar e revisar a seleção](#4-marcar-e-revisar-a-seleção)
5. [Compartilhar a lista](#5-compartilhar-a-lista)
6. [Escolher o formato](#6-escolher-o-formato)
7. [Rodar o instalador `.exe`](#7-rodar-o-instalador-exe)
8. [Rodar o arquivo `.bat`](#8-rodar-o-arquivo-bat)
9. [Rodar o PowerShell `.ps1`](#9-rodar-o-powershell-ps1)
10. [Usar o `winget import`](#10-usar-o-winget-import)
11. [Atualizar e repetir toda semana](#11-atualizar-e-repetir-toda-semana)
12. [Ler o resumo](#12-ler-o-resumo)
13. [No celular](#13-no-celular)
14. [Problemas comuns](#14-problemas-comuns)

## 1. Tela inicial

![Tela inicial (print desatualizado)](img/home.png)

*Print desatualizado: o título, o subtítulo e o botão "Gerar script" mudaram.*

- O título é **"Instale todos os programas do PC novo de uma vez"**.
- **Recomendados**: lista curada dos programas mais comuns num PC novo. O site não tem telemetria,
  então a lista é escolhida à mão, não contada.
- **Pacotes prontos**: coleções que marcam vários programas com um clique.
- **Perguntas frequentes** no fim da página: o que o instalador faz no PC, se vem vírus ou
  propaganda, se é grátis, uso em vários PCs ou na empresa e o que fazer se um programa falhar.
- No topo, o botão de sol ou lua troca entre tema claro e escuro. A escolha fica salva e vale em
  todas as páginas, já na abertura (sem piscar branco).

## 2. Encontrar os programas

**Abas.** Abaixo da busca ficam as abas: Início, Essencial, Navegadores, Utilitários,
Desenvolvimento, Comunicação, Mídia & Jogos, **Pacotes** e Todos. Em tela estreita a linha de abas
rola para o lado.

**Pacotes.** A aba Pacotes mostra os 11 pacotes prontos, nesta ordem: Essencial do Windows, Jogos,
Trabalho e escritório, **PC da família**, **Estudante**, Essencial de TI, **Formatação de
cliente**, Essencial de Dev, Essencial de IA, Receita Federal e Mídia & Criação. Os três em negrito
entraram em 26/12/2026 e só têm programas da lista testada:

| Pacote | Programas |
|---|---|
| PC da família | Chrome, WhatsApp, VLC, Acrobat Reader, 7-Zip, Spotify, Zoom, AnyDesk, Malwarebytes |
| Estudante | Chrome, Office, Acrobat Reader, Google Drive, Zoom, Teams, Obsidian, Discord, Spotify |
| Formatação de cliente | Chrome, WhatsApp, WinRAR, Acrobat Reader, VLC, K-Lite, Java 8 (Temurin), AnyDesk, CrystalDiskInfo |

O botão **Adicionar à seleção** do card marca o pacote inteiro; com tudo marcado, ele vira
**Remover da seleção**. Remover um pacote não tira os programas que você marcou um a um nem os que
fazem parte de outro pacote que continua marcado.

![Aba Pacotes (print desatualizado)](img/pacotes.png)

*Print desatualizado: mostra 8 pacotes.*

Clicar no pacote abre a **página do pacote**: título, descrição, quantidade de programas e os
programas em grade, cada um com fabricante e ID do winget. **Instalar** marca todos e vai direto para
a tela de instalação; **Adicionar à seleção** só marca. Dá para desmarcar um programa pelo botão
redondo do card.

![Página do pacote (print desatualizado)](img/pacote.png)

*Print desatualizado.*

**Busca.** Digite no campo do topo. A busca:

- **ignora acento e maiúsculas**: "contabil" acha o Sped Contábil;
- entende **apelidos**: "vscode" e "vs code" acham o Visual Studio Code, "7zip" acha o 7-Zip, "zap"
  acha o WhatsApp, "imposto de renda" acha o IRPF, "office" e "word" acham o Microsoft 365;
- procura também no **fabricante** ("Igor Pavlov" acha o 7-Zip), no **ID do winget**, na
  **categoria** ("navegadores") e na descrição;
- põe primeiro o que bate com o nome (igual, depois começando pelo termo, depois contendo o termo).

Os programas da lista testada aparecem na hora. Logo abaixo vem o bloco **No catálogo completo do
winget** (até 30 resultados), que espera você parar de digitar por um instante antes de procurar.
Se o catálogo não carregar, a tela avisa e mostra **Tentar de novo**. Sem nada encontrado, aparece
o termo buscado e **Limpar busca**.

![Busca (print desatualizado)](img/busca.png)

![Categoria Utilitários (print desatualizado)](img/categoria.png)

*Prints desatualizados.*

**Páginas de programa.** Cada programa testado tem página própria em `/apps/<nome>/`, com o comando
`winget install` pronto para copiar, os pacotes de que faz parte e os programas relacionados. Os
programas mais usados do catálogo completo têm página em `/winget/<id>/`, e a lista de todos está em
[`/winget/`](https://winget.caiomartin.dev/winget/). Nos dois tipos de página, **Adicionar à
seleção** marca o programa e **Gerar instalador (N)** leva para a tela de instalação.

## 3. Lista testada e catálogo completo

O site tem dois tipos de programa:

| | Lista testada | Catálogo completo do winget |
|---|---|---|
| O que é | 81 programas instalados um a um num Windows 11 de teste | Os demais pacotes do repositório oficial do winget |
| Onde aparece | Abas, pacotes, Recomendados e busca | Só na busca, no bloco "No catálogo completo do winget", e nas páginas `/winget/` |
| No painel | Normal | Com o selo **não testado** e um aviso acima das abas de formato |
| No link da lista | Vai | **Não vai** (o aviso do painel diz quantos ficaram de fora) |
| No `.exe`, `.bat`, `.ps1` e `.json` | Vai | Vai, desde que o ID do pacote use só letras sem acento, números e `. _ + -` |

Alguns pacotes do catálogo completo repetem um programa da lista testada com outro instalador,
outra arquitetura ou outro idioma (por exemplo `Spotify.Spotify`, que recusa instalar como
administrador, `Google.Chrome.EXE`, o Firefox em inglês ou o Teams antigo). No card deles aparece
**"Use a versão testada: <nome>"**, e clicar no card ou no botão redondo marca o programa testado.
A página `/winget/` desses pacotes mostra o mesmo aviso, com link para a versão testada.

Quando um programa do catálogo completo tem acento, símbolo ou letra de outro alfabeto no ID, ele
fica de fora dos instaladores e o painel avisa. Isso protege contra pacotes que imitam o nome de
outro. Os programas da Receita Federal com acento no ID continuam na lista testada.

## 4. Marcar e revisar a seleção

- Clique no **botão redondo** do card, ou no próprio card. Marcado, ele fica preenchido com ✓ e o
  card ganha borda azul.
- A **barra fixa no rodapé da tela** mostra a quantidade, **Limpar seleção** e **Gerar instalador
  (N)**, que abre a tela de instalação. Sem nada marcado, o botão fica desativado e a barra mostra a
  dica "Clique nos programas que você quer. Depois, gere o instalador." ("Toque", em tela de toque).
- A seleção fica salva no navegador: dá para fechar a aba e continuar depois. Com o site aberto em
  duas abas, a seleção é a mesma nas duas. Programas que saíram do catálogo são tirados da seleção
  sozinhos.
- **Desfazer**: depois de **Limpar seleção** (na barra) ou **Limpar tudo** (no painel), aparece
  **"Seleção limpa · Desfazer"** por 8 segundos. Desfazer devolve a seleção inteira. Qualquer outra
  mudança na seleção descarta o desfazer.
- Na tela de instalação, a lista **Programas selecionados** permite remover itens pelo ✕, voltar
  para escolher mais em **Adicionar mais** e desmarcar tudo em **Limpar tudo**.
- O botão **Voltar** do navegador fecha a tela de instalação e volta para onde você estava. **Esc**
  e o **✕** do topo também fecham.

## 5. Compartilhar a lista

Na tela de instalação, ao lado de **Programas selecionados**:

- **Copiar link da seleção** copia um endereço (`https://winget.caiomartin.dev/?s=<códigos>`) que
  abre a mesma lista em outro computador, sem conta.
- **Compartilhar lista**: no celular, abre o menu de compartilhar do sistema. No computador, abre um
  menu com **Copiar link** e **Enviar pelo WhatsApp**. O link não tem rastreio.

Os programas do catálogo completo não vão no link; para levá-los, mande o instalador. Se a seleção
só tem programas do catálogo completo, os dois botões ficam desativados.

**Quem abre o link:**

- Sem seleção no navegador: a lista é marcada, a tela de instalação abre e uma faixa no topo diz
  **"Lista compartilhada com você: N programas já marcados. Confira a lista abaixo e baixe o
  instalador."**
- Com outra seleção já marcada: a faixa diz quantos programas o link traz e quantos você já tem, e
  oferece **Substituir** (fica só com os do link), **Juntar** (soma as duas listas) ou **Manter a
  minha**. Nada é apagado antes da escolha. O botão Voltar do navegador ou trocar de tela fecha a
  faixa sem mudar sua seleção.
- Link sem nenhum programa reconhecido: a faixa diz **"Este link não tem programas que
  reconhecemos."** e a seleção não muda.

## 6. Escolher o formato

Clique em **Gerar instalador**. A tela **"Seu instalador está pronto"** tem, no topo, a escolha
entre **Instalar** e **Atualizar** (seção 11) e quatro abas de formato. As abas e a escolha
Instalar/Atualizar também mudam pelas setas do teclado.

![Tela de instalação (print desatualizado)](img/tela-instalar.png)

*Print desatualizado: mostra o título antigo, os nomes antigos das abas e não tem Compartilhar lista.*

| Aba | Quando usar |
|---|---|
| **Instalador (.exe)** | Caminho mais simples: dois cliques |
| **Arquivo `.bat`** | Também dois cliques, com aviso do Windows mais simples |
| **PowerShell** | Para ler ou editar o script antes, ou colar direto no PowerShell |
| **winget import** | Para quem já usa o winget e quer o formato nativo (`.json`) |

Embaixo dos botões do `.exe` e do `.bat` ficam os selos: grátis, sem cadastro; programas baixados do
fabricante ou da Microsoft Store; lista testada no Windows 11; código aberto. Cada aba tem um vídeo
curto mostrando o uso.

Se a seleção tem programas do catálogo completo, um aviso acima das abas diz quantos entram nos
instaladores, quantos ficaram de fora e que eles não vão no link.

**Instalação silenciosa** (marcada por padrão) pede aos instaladores que não abram janelas. Mesmo
desmarcada, a maioria dos pacotes instala sem perguntar nada, porque esse é o padrão do winget.

## 7. Rodar o instalador `.exe`

1. Clique em **Baixar instalador (.exe)**. O nome é algo como `win-auto_1s00i0g.exe`. **Não
   renomeie:** a lista de programas vai no nome do arquivo. Logo abaixo do botão aparece o que
   fazer em seguida. Só abra o arquivo se ele veio de `winget.caiomartin.dev`.
2. Abra o arquivo na pasta Downloads. Como ele não tem assinatura digital paga, o Windows mostra
   **"O Windows protegeu o computador"** (SmartScreen). Clique em **Mais informações**:

   ![SmartScreen](img/windows-smartscreen.png)

3. Confira "Fornecedor desconhecido" e clique em **Executar assim mesmo**:

   ![Executar assim mesmo](img/windows-smartscreen-executar.png)

4. No pedido de administrador, clique em **Sim**:

   ![UAC do .exe](img/windows-uac-exe.png)

5. Abre a janela do WinGet Toolkit, sem tela preta: **Instalando 2 de 3**, o programa atual, o que
   ele está fazendo (*Baixando: 12,3 MB de 40,0 MB*, *Instalando...*) e a barra de progresso.
   **Cancelar** termina o programa atual e pula os seguintes (interromper um instalador no meio
   pode deixar o programa quebrado).
6. No fim, o resumo diz quantos programas instalaram e o resultado de cada um. O link **abrir o log
   da instalação** mostra o log completo, em `%TEMP%\winget-toolkit-<data>-<hora>-<número>.log`.

   ![Resumo do .exe](img/windows-exe-resumo.png)

## 8. Rodar o arquivo `.bat`

1. Clique em **Baixar .bat** (`win-auto.bat`). Logo abaixo do botão aparece o que fazer em
   seguida. Só abra o arquivo se ele veio de `winget.caiomartin.dev`.
2. Abra o arquivo na pasta Downloads. O Windows pergunta **"O fornecedor não pôde ser verificado.
   Tem certeza de que deseja executar este software?"**. Clique em **Executar**:

   ![Aviso do .bat](img/windows-bat-aviso.png)

3. No pedido de administrador (Windows PowerShell, editor Microsoft Windows), clique em **Sim**.
4. A instalação roda na janela **Administrador: Windows PowerShell**, que fica aberta com o resumo
   até você apertar Enter:

   ![Resumo do .bat](img/windows-bat-resumo.png)

5. A primeira janela informa se tudo deu certo ou se houve falhas, e espera uma tecla.

## 9. Rodar o PowerShell `.ps1`

Dois jeitos:

- **Colar**: na aba PowerShell, clique em **Copiar**, abra o PowerShell (não precisa ser como
  administrador), cole e aperte Enter.
- **Arquivo baixado**: clique em **Baixar .ps1**, depois clique com o botão direito no
  `win-auto.ps1` > **Executar com o PowerShell**.

> Dois cliques no `.ps1` só abrem o arquivo no Bloco de Notas, e `powershell -File win-auto.ps1` é
> bloqueado pela política padrão do Windows ("a execução de scripts foi desabilitada"). Se preferir
> a linha de comando, use `powershell -ExecutionPolicy Bypass -File .\win-auto.ps1`.

O script pede administrador sozinho e mostra o mesmo resumo do `.bat`.

## 10. Usar o `winget import`

Na aba **winget import**, baixe o `winget-packages.json` e rode, num terminal:

```powershell
winget import -i winget-packages.json --ignore-unavailable --accept-package-agreements --accept-source-agreements
```

O arquivo não é executado sozinho: ele só serve para esse comando. Sem `--ignore-unavailable`, um
único pacote indisponível (fora do repositório, ou programa da Store que não existe na sua região)
**cancela a importação inteira**. As outras duas opções evitam que o winget pare perguntando sobre
os termos. Este formato precisa do winget já instalado.

## 11. Atualizar e repetir toda semana

No topo da tela de instalação, escolha **Atualizar** para atualizar os programas selecionados que
já estão instalados (`winget upgrade`). O título muda para "Seu atualizador está pronto" e só
ficam as abas **Arquivo .bat** e **PowerShell** (o `.exe` e o `winget import` só instalam). Programa
que não está instalado aparece como "nada a atualizar", não como falha.

**Repetir toda semana** cria uma tarefa agendada do Windows (`WinGetToolkit-Atualizar`) que atualiza
os mesmos programas todo domingo ao meio-dia, sem janela. Se o PC estiver desligado nessa hora, ela
roda quando ele ligar.

- A rotina e o log ficam em **`%ProgramData%\WinGetToolkit`** (`atualizar.ps1` e
  `atualizacao.log`). A pasta só pode ser alterada por Administradores e pelo sistema; os usuários
  comuns só leem o log. Assim ninguém sem permissão troca o que a tarefa roda como administrador.
- Se essa pasta já existia com outras permissões, ela é renomeada para
  `WinGetToolkit.antiga-<data>` e uma nova é criada. Nada lá dentro é apagado; pode apagar à mão
  depois.
- Quem criou a tarefa antes de 26/12/2026 tem a rotina em `%LOCALAPPDATA%\WinGetToolkit`. Ao rodar
  um arquivo novo com Repetir toda semana, a tarefa é recriada no lugar novo e a rotina antiga é
  apagada (o log antigo fica).
- Para desligar, num PowerShell como administrador:
  `Unregister-ScheduledTask -TaskName "WinGetToolkit-Atualizar"`.

## 12. Ler o resumo

O `.exe`, o `.bat` e o `.ps1` terminam com um resumo programa por programa:

| Mensagem | Significado | Conta como sucesso? |
|---|---|---|
| instalado | Instalou agora | Sim |
| já instalado (nenhuma versão mais nova) | O programa já estava na versão mais recente | Sim |
| instalado; reinicie o Windows para concluir | Falta reiniciar | Sim |
| atualizado | Modo Atualizar: atualizou agora | Sim |
| já está na versão mais recente | Modo Atualizar: nada novo | Sim |
| não está instalado; nada a atualizar | Modo Atualizar: o programa não está no PC | Sim |
| programa portátil: atalho criado no menu Iniciar | Programa sem instalador; ganhou atalho | Sim |
| pacote não encontrado no winget | ID inexistente ou retirado do repositório | Não |
| outro instalador em andamento | Windows Update ou outra instalação rodando | Não |
| aplicativo em uso | Feche o programa e rode de novo | Não |
| hash do instalador não confere | Download corrompido ou pacote alterado | Não |
| falhou (código ...) | Outro erro do winget ou do instalador | Não |

Programas portáteis ganham atalho no menu Iniciar de todos os usuários quando ficam em Arquivos de
Programas; quando ficam na pasta do usuário, o atalho vai só para o menu desse usuário.

Para quem automatiza: os três saem com código **0** quando tudo deu certo e **1** quando algum
programa falhou. O `.exe` usa também 2 (lista inválida ou arquivo renomeado), 3 (administrador
recusado), 4 (winget não encontrado) e 5 (instalação cancelada).

## 13. No celular

O site funciona no celular para montar a lista e mandar para o PC, pelo **Compartilhar lista**
(seção 5) ou baixando o arquivo e enviando. As abas viram uma linha com rolagem lateral, os botões
têm tamanho de toque e, com o celular deitado, o cabeçalho rola junto com a página.

| Tela inicial | Aba Pacotes |
|---|---|
| ![Celular (print desatualizado)](img/celular.png) | ![Pacotes no celular (print desatualizado)](img/celular-pacotes.png) |

*Prints desatualizados.*

## 14. Problemas comuns

| Sintoma | Causa e solução |
|---|---|
| "winget não encontrado" | O `.exe`, o `.bat` e o PowerShell instalam o winget sozinhos; rode de novo com internet. Só o `winget import` precisa dele já instalado |
| "não achei a lista de apps no nome deste arquivo" | O `.exe` foi renomeado. Baixe de novo pelo site e mantenha o nome |
| "A permissão de administrador foi recusada" | O pedido de administrador foi negado. Rode de novo e clique em Sim |
| "O Windows protegeu o computador" | Aviso do SmartScreen para arquivo sem assinatura paga: **Mais informações** > **Executar assim mesmo** (seção 7). Só faça isso com arquivo baixado de `winget.caiomartin.dev` |
| Um programa falhou com "outro instalador em andamento" | Espere o Windows Update terminar e rode de novo; o que já foi instalado aparece como "já instalado" |
| O `.ps1` não abre ao dar dois cliques | Use botão direito > Executar com o PowerShell (seção 9) |
| `winget import` não instalou nada | Faltou `--ignore-unavailable` e um pacote estava indisponível (seção 10) |
| Um programa da busca não entrou no instalador | O ID dele tem acento ou símbolo; o aviso do painel diz quantos ficaram de fora (seção 3) |
| O link da lista abriu sem alguns programas | Programas do catálogo completo não vão no link; mande o instalador (seção 5) |
| "Agendamento semanal: não foi possível agendar" | A pasta `%ProgramData%\WinGetToolkit` não pôde ser protegida; nada foi agendado. Rode de novo como administrador |
| Instalação parou no meio com erro estranho logo após um update | O winget pode se atualizar sozinho pela Store e interromper a instalação em curso. Rode de novo |
