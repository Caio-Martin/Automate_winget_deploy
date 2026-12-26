# Segurança

O WinGet Toolkit gera instaladores que rodam **como administrador** no PC de quem usa. Por isso toda
falha de segurança é levada a sério, mesmo as pequenas.

## Como relatar

Mande um e-mail para **martincaio63@gmail.com** com o assunto começando por `[segurança]`.
Não abra issue pública para falha que ainda não foi corrigida.

Ajuda muito incluir:

- o que acontece e o que deveria acontecer;
- o passo a passo para reproduzir (seleção de programas, formato baixado, versão do Windows);
- o arquivo gerado ou o link da seleção (`?s=...`), se for o caso;
- o impacto que você imagina (quem é afetado e o que um atacante conseguiria).

Pode escrever em português ou em inglês.

## O que esperar

- Resposta em até **7 dias** confirmando o recebimento.
- Correção priorizada pela gravidade; você recebe notícia quando ela for publicada.
- Crédito no CHANGELOG, se você quiser.

Este é um projeto pessoal e gratuito: não há programa de recompensa.

## Escopo

Dentro do escopo:

- o site **https://winget.caiomartin.dev/** e as páginas geradas no build (`/apps/`, `/pacotes/`,
  `/categorias/`, `/winget/`, `/guias/`);
- os arquivos que o site monta no navegador: instalador `.exe` (fonte em `stub/`), `.bat`, PowerShell
  (`.ps1`) e Winget Import (`.json`), inclusive a rotina semanal de atualização;
- injeção de comando ou de HTML a partir de nome, ID ou link da seleção;
- os workflows de CI e publicação em `.github/`.

Fora do escopo:

- falhas nos **programas instalados** ou nos manifestos do winget: relate ao fabricante ou ao
  repositório oficial do winget da Microsoft;
- o próprio winget, o App Installer e o Windows: relate à Microsoft;
- avisos do SmartScreen e do UAC por o `.exe` e o `.bat` não terem assinatura digital (comportamento
  conhecido, explicado no [README](README.md#avisos-do-windows));
- configuração da Cloudflare ou do GitHub Pages que não dependa deste repositório;
- ataques de negação de serviço, engenharia social e testes automatizados em massa contra o site.

## Testes

Teste na sua própria máquina ou numa VM. Não rode varreduras pesadas contra o site no ar.

O arquivo [`/.well-known/security.txt`](https://winget.caiomartin.dev/.well-known/security.txt) aponta
para esta página.
