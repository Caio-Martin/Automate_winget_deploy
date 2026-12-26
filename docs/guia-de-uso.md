# Guia de uso

Passo a passo para escolher os programas, baixar o instalador e rodar no Windows. Os prints da
interface são do site; os do Windows foram tirados num Windows 11 25H2 real.

[Voltar ao README](../README.md)

## Sumário

1. [Tela inicial](#1-tela-inicial)
2. [Encontrar os programas](#2-encontrar-os-programas)
3. [Marcar e revisar a seleção](#3-marcar-e-revisar-a-seleção)
4. [Escolher o formato](#4-escolher-o-formato)
5. [Rodar o instalador `.exe`](#5-rodar-o-instalador-exe)
6. [Rodar o `.bat`](#6-rodar-o-bat)
7. [Rodar o PowerShell `.ps1`](#7-rodar-o-powershell-ps1)
8. [Usar o `winget import`](#8-usar-o-winget-import)
9. [Ler o resumo](#9-ler-o-resumo)
10. [No celular](#10-no-celular)
11. [Problemas comuns](#11-problemas-comuns)

## 1. Tela inicial

![Tela inicial](img/home.png)

- **Mais usados**: lista curada dos programas mais comuns num PC novo. O site não tem telemetria,
  então a lista é escolhida à mão, não contada.
- **Pacotes prontos**: coleções que marcam vários apps com um clique (Essencial do Windows,
  Essencial de Dev, Essencial de TI, Essencial de IA, Gaming e Mídia & Criação).
- No topo, o botão de sol ou lua troca entre tema claro e escuro.

## 2. Encontrar os programas

**Abas.** Abaixo da busca ficam as abas: Início, Essencial, Navegadores, Utilitários,
Desenvolvimento, Comunicação, Mídia & Jogos, **Pacotes** e Todos.

**Pacotes.** A aba Pacotes mostra todos os pacotes prontos. O botão **Adicionar** do card marca o
pacote inteiro; **Remover** desmarca.

![Aba Pacotes](img/pacotes.png)

Clicar no pacote abre a **página do pacote**: título, descrição, quantidade de apps e os apps em
grade, cada um com fabricante e ID do winget. **Instalar** marca todos e vai direto para a tela de
instalação; **Adicionar à seleção** só marca. Dá para desmarcar um app pelo botão redondo do card.

![Página do pacote](img/pacote.png)

**Busca.** Procura por nome, descrição ou ID do winget. O que não está na lista testada aparece
num bloco à parte, do catálogo completo do winget. Ex.: "vpn", "pdf", "remoto".

![Busca](img/busca.png)

![Categoria Utilitários](img/categoria.png)

## 3. Marcar e revisar a seleção

- Clique no **botão redondo** do card, ou no próprio card. Marcado, ele fica preenchido com ✓ e o
  card ganha borda azul.
- Com algum app marcado, aparece uma **barra fixa no rodapé da tela** com a quantidade, **Limpar
  seleção** e **Gerar script**, que abre a tela de instalação.
- A seleção fica salva no navegador: dá para fechar a aba e continuar depois.
- Na tela de instalação, a lista "Apps selecionados" permite remover itens pelo ✕, desmarcar tudo
  em **Limpar tudo** e voltar para escolher mais em **Adicionar mais**.

## 4. Escolher o formato

Clique em **Instalar**. A tela "Seus apps estão prontos" tem quatro abas:

![Tela de instalação](img/tela-instalar.png)

| Formato | Quando usar |
|---|---|
| **Instalador (`.exe`)** | Caminho mais simples: dois cliques |
| **Arquivo `.bat`** | Também dois cliques, com aviso do Windows mais simples |
| **PowerShell** | Para ler ou editar o script antes, ou colar direto no PowerShell |
| **winget import (`.json`)** | Para quem já usa o winget e quer o formato nativo |

**Instalação silenciosa** (marcada por padrão) pede aos instaladores que não abram janelas. Mesmo
desmarcada, a maioria dos pacotes instala sem perguntar nada, porque esse é o padrão do winget.

## 5. Rodar o instalador `.exe`

1. Baixe o arquivo (o nome é algo como `win-auto_1s00i0g.exe`) e dê dois cliques. **Não renomeie:**
   a lista de apps vai no nome do arquivo. O ícone é o logo do WinGet Toolkit.
2. Como o arquivo não tem assinatura digital, o Windows mostra **"O Windows protegeu o
   computador"**. Clique em **Mais informações**:

   ![SmartScreen](img/windows-smartscreen.png)

3. Confira "Fornecedor desconhecido" e clique em **Executar assim mesmo**:

   ![Executar assim mesmo](img/windows-smartscreen-executar.png)

4. No pedido de administrador, clique em **Sim**:

   ![UAC do .exe](img/windows-uac-exe.png)

5. Abre a janela do WinGet Toolkit, sem console: **Instalando 2 de 3**, o programa atual, o que
   ele está fazendo (*Baixando: 12,3 MB de 40,0 MB*, *Instalando...*) e a barra de progresso.
   **Cancelar** termina o programa atual e pula os seguintes (interromper um instalador no meio
   pode deixar o programa quebrado).
6. No fim, o resumo diz quantos programas instalaram e o resultado de cada um. O link **abrir o
   log da instalação** mostra o log completo (`%TEMP%\winget-toolkit-<data>.log`).

   ![Resumo do .exe](img/windows-exe-resumo.png)

## 6. Rodar o `.bat`

1. Baixe o `win-auto.bat` e dê dois cliques.
2. O Windows pergunta **"O fornecedor não pôde ser verificado. Tem certeza de que deseja executar
   este software?"**. Clique em **Executar**:

   ![Aviso do .bat](img/windows-bat-aviso.png)

3. No pedido de administrador (Windows PowerShell, editor Microsoft Windows), clique em **Sim**.
4. A instalação roda na janela **Administrador: Windows PowerShell**, que fica aberta com o resumo
   até você apertar Enter:

   ![Resumo do .bat](img/windows-bat-resumo.png)

5. A primeira janela informa se tudo deu certo ou se houve falhas, e espera uma tecla.

## 7. Rodar o PowerShell `.ps1`

Dois jeitos:

- **Colar**: na aba PowerShell, clique em **Copiar**, abra o PowerShell (não precisa ser como
  administrador), cole e aperte Enter.
- **Arquivo baixado**: clique com o botão direito no `win-auto.ps1` > **Executar com o PowerShell**.

> Dois cliques no `.ps1` só abrem o arquivo no Bloco de Notas, e `powershell -File win-auto.ps1` é
> bloqueado pela política padrão do Windows ("a execução de scripts foi desabilitada"). Se preferir
> a linha de comando, use `powershell -ExecutionPolicy Bypass -File .\win-auto.ps1`.

O script pede administrador sozinho e mostra o mesmo resumo do `.bat`.

## 8. Usar o `winget import`

Baixe o `winget-packages.json` e rode, num terminal:

```powershell
winget import -i winget-packages.json --ignore-unavailable --accept-package-agreements --accept-source-agreements
```

Sem `--ignore-unavailable`, um único pacote indisponível (fora do repositório, ou app da Store que
não existe na sua região) **cancela a importação inteira**. As outras duas opções evitam que o winget
pare perguntando sobre os termos.

## 9. Ler o resumo

O `.exe`, o `.bat` e o `.ps1` terminam com um resumo app por app:

| Mensagem | Significado | Conta como sucesso? |
|---|---|---|
| instalado | Instalou agora | Sim |
| já instalado (nenhuma versão mais nova) | O app já estava na versão mais recente | Sim |
| instalado; reinicie o Windows para concluir | Falta reiniciar | Sim |
| pacote não encontrado no winget | ID inexistente ou retirado do repositório | Não |
| outro instalador em andamento | Windows Update ou outra instalação rodando | Não |
| aplicativo em uso | Feche o programa e rode de novo | Não |
| hash do instalador não confere | Download corrompido ou pacote alterado | Não |
| falhou (código ...) | Outro erro do winget ou do instalador | Não |

Para quem automatiza: os três saem com código **0** quando tudo deu certo e **1** quando algum app
falhou. O `.exe` usa também 2 (lista inválida ou arquivo renomeado), 3 (administrador recusado) e 4
(winget não encontrado) e 5 (instalação cancelada).

## 10. No celular

O site funciona no celular para montar a lista e enviar o arquivo para o PC. O botão Instalar fica
no cabeçalho; as abas viram uma linha com rolagem lateral.

| Tela inicial | Aba Pacotes |
|---|---|
| ![Celular](img/celular.png) | ![Pacotes no celular](img/celular-pacotes.png) |

## 11. Problemas comuns

| Sintoma | Causa e solução |
|---|---|
| "winget não encontrado" | O `.exe`, o `.bat` e o PowerShell instalam o winget sozinhos; rode de novo com internet. Só o `winget import` precisa dele já instalado |
| "não achei a lista de apps no nome deste arquivo" | O `.exe` foi renomeado. Baixe de novo pelo site e mantenha o nome |
| "A permissão de administrador foi recusada" | O pedido de administrador foi negado. Rode de novo e clique em Sim |
| Um app falhou com "outro instalador em andamento" | Espere o Windows Update terminar e rode de novo; o que já foi instalado aparece como "já instalado" |
| O `.ps1` não abre ao dar dois cliques | Use botão direito > Executar com o PowerShell (seção 7) |
| `winget import` não instalou nada | Faltou `--ignore-unavailable` e um pacote estava indisponível (seção 8) |
| Instalação parou no meio com erro estranho logo após um update | O winget pode se atualizar sozinho pela Store e interromper a instalação em curso. Rode de novo |
