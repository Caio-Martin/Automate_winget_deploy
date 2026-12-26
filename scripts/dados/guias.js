// Guias do site (conteudo editorial). Cada guia vira /guias/<slug>/ no build
// (scripts/paginas.js), com Article + BreadcrumbList e entrada no sitemap.
//
// Os paragrafos sao HTML escrito aqui (confiavel). Links para programas e
// pacotes usam app:<ID> e pacote:<slug>, que o gerador troca pelo endereco
// certo e o teste confere se existem. So afirme o que da para verificar.
// "publicado" (opcional, AAAA-MM-DD) vale para o guia; sem ele, PUBLICADO.
"use strict";

const PUBLICADO = "2026-12-08";

const GUIAS = [
    {
        slug: "pos-formatacao",
        titulo: "O que instalar depois de formatar o Windows",
        tituloPagina: "O que instalar depois de formatar o Windows, tudo de uma vez",
        descricao: "Lista do que instalar depois de formatar o Windows 10 ou 11: navegador, compactador, PDF, Office, Java, programas da Receita e drivers. E como instalar tudo de uma vez pelo winget.",
        resumo: "Lista do que instalar no PC recém-formatado e como fazer tudo de uma vez.",
        secoes: [
            {
                h2: "Antes de começar",
                html: [
                    "Rode o Windows Update até não aparecer mais nada e reinicie. Não precisa instalar o winget antes: se ele faltar, o instalador .exe, o .bat e o PowerShell baixam a versão oficial da Microsoft sozinhos. Só o winget import precisa dele já instalado.",
                    "O winget funciona no Windows 10 versão 1809 ou mais recente, no Windows 11 e no Windows Server 2025.",
                ],
            },
            {
                h2: "O básico para qualquer PC",
                lista: [
                    "Navegador: <a href=\"app:Google.Chrome\">Google Chrome</a> ou o <a href=\"app:Mozilla.Firefox.pt-BR\">Firefox em português</a>.",
                    "Compactador: <a href=\"app:7zip.7zip\">7-Zip</a>, gratuito e de código aberto, ou o <a href=\"app:RARLab.WinRAR\">WinRAR</a>, que o site instala em português.",
                    "PDF: <a href=\"app:Adobe.Acrobat.Reader.64-bit\">Adobe Acrobat Reader</a> ou <a href=\"app:Foxit.FoxitReader\">Foxit PDF Reader</a>.",
                    "Escritório: <a href=\"app:Microsoft.Office\">Microsoft 365 (Office)</a>, que pede a sua conta da Microsoft.",
                    "Vídeo: <a href=\"app:VideoLAN.VLC\">VLC</a>, que abre praticamente qualquer formato.",
                ],
                html: ["O pacote <a href=\"pacote:essencial-do-windows\">Essencial do Windows</a> marca esse básico de uma vez."],
            },
            {
                h2: "Java: qual instalar",
                html: [
                    "O <a href=\"app:Oracle.JavaRuntimeEnvironment\">Java 8 da Oracle</a> é gratuito só para uso pessoal e para desenvolvimento: usar em empresa exige licença paga. Para o PC do trabalho, prefira o <a href=\"app:EclipseAdoptium.Temurin.8.JRE\">Java 8 Temurin</a>, da Eclipse Adoptium, que é livre também para uso comercial.",
                ],
            },
            {
                h2: "Para quem cuida de contabilidade ou declara o Imposto de Renda",
                html: [
                    "O pacote <a href=\"pacote:receita-federal\">Receita Federal</a> instala o <a href=\"app:ReceitaFederaldoBrasil.IRPF2026\">IRPF 2026</a> e os programas do SPED (ECD, EFD ICMS/IPI, EFD-Contribuições e ECF), todos publicados no repositório do winget.",
                ],
            },
            {
                h2: "Drivers e ferramentas do fabricante",
                html: [
                    "Em notebooks e desktops de marca, o programa do fabricante baixa drivers e atualizações de BIOS: <a href=\"app:XPDCCXDN26VNBT\">Dell SupportAssist</a> ou <a href=\"app:9WZDNCRFJ4MV\">Lenovo Vantage</a>.",
                ],
            },
            {
                h2: "Como instalar tudo de uma vez",
                lista: [
                    "Marque os programas no <a href=\"/\">WinGet Toolkit</a> ou escolha um pacote pronto.",
                    "Clique em <strong>Gerar instalador</strong> e baixe o <code>.exe</code> (ou o <code>.bat</code>).",
                    "Dê dois cliques e aceite o pedido de administrador. O instalador cuida de um programa por vez e mostra um resumo no fim.",
                ],
                html: ["Quem prefere o terminal pode copiar o script da aba <strong>PowerShell</strong> e colar no terminal."],
            },
            {
                h2: "Depois: manter tudo atualizado",
                html: [
                    "Na mesma tela, escolha <strong>Atualizar</strong> e marque <strong>Repetir toda semana</strong>. O Windows passa a atualizar esses programas sozinho, aos domingos, e guarda um registro de cada execução.",
                ],
            },
        ],
    },
    {
        slug: "como-usar-o-winget",
        publicado: "2026-12-26",
        titulo: "Como usar o winget",
        tituloPagina: "Como usar o winget: comandos básicos",
        descricao: "Guia do winget em português: abrir o terminal, procurar, instalar, listar, atualizar e desinstalar programas no Windows 10 e 11 com comandos simples.",
        resumo: "Os comandos do dia a dia do winget, com exemplos para copiar.",
        secoes: [
            {
                h2: "O que é o winget",
                html: [
                    "O winget é o gerenciador de pacotes oficial da Microsoft. Ele vem no App Installer (Instalador de Aplicativo), que já está no Windows 11 e no Windows 10 versão 1809 ou mais recente. Com ele, você instala programas digitando um comando, sem abrir o site de cada um e sem clicar em Avançar.",
                    "Cada programa é baixado do fabricante ou da Microsoft Store, e o winget confere o arquivo antes de instalar.",
                ],
            },
            {
                h2: "Abrir o terminal",
                html: [
                    "Clique com o botão direito no botão Iniciar e escolha <strong>Terminal</strong> (no Windows 10, <strong>Windows PowerShell</strong>). Digite <code>winget --version</code> e pressione Enter: se aparecer um número de versão, está pronto.",
                    "Se aparecer que o comando não é reconhecido, veja o guia <a href=\"/guias/winget-nao-reconhecido/\">'winget' não é reconhecido: como resolver</a>.",
                ],
            },
            {
                h2: "Procurar um programa",
                html: [
                    "<code>winget search vlc</code> lista os pacotes com esse nome. A coluna <strong>ID</strong> identifica o programa sem confusão, por exemplo <code>VideoLAN.VLC</code>. Programas da Microsoft Store aparecem com a fonte <code>msstore</code> e um ID de letras e números, como <code>9NKSQGP7F2NH</code> (WhatsApp).",
                    "<code>winget show --id VideoLAN.VLC -e</code> mostra o fabricante, a versão, a licença e o site do programa antes de instalar.",
                ],
            },
            {
                h2: "Instalar",
                html: [
                    "<code>winget install --id VideoLAN.VLC -e</code> instala o <a href=\"app:VideoLAN.VLC\">VLC</a>. O <code>-e</code> (exato) evita que o winget escolha outro pacote com nome parecido.",
                    "Para não ter de confirmar os termos de uso, acrescente <code>--accept-package-agreements --accept-source-agreements</code>. Com <code>--silent</code>, o instalador roda sem janelas.",
                    "Alguns instaladores pedem permissão de administrador: o Windows mostra o pedido e é só clicar em <strong>Sim</strong>. Com o terminal aberto como administrador, o pedido não aparece.",
                ],
            },
            {
                h2: "Ver o que está instalado, atualizar e desinstalar",
                lista: [
                    "<code>winget list</code> mostra os programas instalados, inclusive os que não vieram do winget.",
                    "<code>winget upgrade</code> lista os que têm versão nova. O guia <a href=\"/guias/atualizar-todos-os-programas/\">Atualizar todos os programas pelo winget</a> explica o <code>winget upgrade --all</code>.",
                    "<code>winget uninstall --id VideoLAN.VLC -e</code> remove o programa. Confira o ID com <code>winget list</code> antes: não tem como desfazer.",
                ],
            },
            {
                h2: "Muitos programas de uma vez",
                html: [
                    "Digitar um comando por programa cansa depois do quinto. No <a href=\"/\">WinGet Toolkit</a> você marca os programas (ou escolhe um pacote pronto, como o <a href=\"pacote:essencial-do-windows\">Essencial do Windows</a>) e baixa um instalador que chama o winget para cada um, um por vez, com um resumo no fim. A aba <strong>PowerShell</strong> mostra o script com os mesmos comandos <code>winget install</code>, para quem quer conferir.",
                ],
            },
        ],
    },
    {
        slug: "atualizar-todos-os-programas",
        publicado: "2026-12-26",
        titulo: "Atualizar todos os programas pelo winget",
        tituloPagina: "Atualizar todos os programas pelo winget",
        descricao: "Como atualizar todos os programas do Windows de uma vez com winget upgrade --all: ver o que tem versão nova, rodar sem perguntas e o que fazer se falhar.",
        resumo: "O comando winget upgrade --all, passo a passo, no terminal.",
        secoes: [
            {
                h2: "Ver o que tem atualização",
                html: [
                    "Abra o Terminal (botão direito no Iniciar, <strong>Terminal</strong>) e digite <code>winget upgrade</code>. Aparece a lista dos programas com versão nova, com a versão instalada e a disponível. Nada é atualizado nesse passo.",
                ],
            },
            {
                h2: "Atualizar tudo de uma vez",
                html: [
                    "<code>winget upgrade --all</code> atualiza todos os programas daquela lista, um por vez.",
                    "Para não ter de confirmar os termos de uso de cada pacote: <code>winget upgrade --all --accept-package-agreements --accept-source-agreements</code>. Com <code>--silent</code>, os instaladores rodam sem janelas.",
                    "Com o Terminal aberto como administrador, os pedidos de permissão de cada instalador não aparecem. Sem administrador, o Windows pergunta nos programas que precisam, e quem recusar fica sem atualizar.",
                ],
            },
            {
                h2: "O que fica de fora",
                lista: [
                    "Programas que o winget não reconhece (instalados de outro jeito e sem pacote correspondente no repositório) não aparecem no <code>winget upgrade</code>.",
                    "Programas que não informam a versão só entram com <code>--include-unknown</code>: <code>winget upgrade --all --include-unknown</code>.",
                    "Programas fixados com <code>winget pin add --id &lt;ID&gt;</code> ficam na versão atual. Serve para segurar um programa que não pode mudar de versão.",
                    "Drivers de placa de vídeo e o próprio Windows não entram: use o programa do fabricante e o Windows Update.",
                ],
            },
            {
                h2: "Se algum falhar",
                html: [
                    "O winget segue para o próximo e mostra o erro daquele. Os motivos mais comuns são o programa estar aberto (feche e rode de novo) e outro instalador em andamento, como o Windows Update.",
                    "Para atualizar um só: <code>winget upgrade --id Google.Chrome -e</code>.",
                ],
            },
            {
                h2: "Atualizar só os programas que você escolheu",
                html: [
                    "No <a href=\"/\">WinGet Toolkit</a>, marque os programas, clique em <strong>Gerar instalador</strong> e escolha <strong>Atualizar</strong>: o <code>.bat</code> e o PowerShell rodam <code>winget upgrade</code> só nos programas marcados. Com <strong>Repetir toda semana</strong>, o Windows repete isso sozinho aos domingos. Para todos os programas do PC, use o comando acima no terminal.",
                ],
            },
        ],
    },
    {
        slug: "winget-nao-reconhecido",
        publicado: "2026-12-26",
        titulo: "'winget' não é reconhecido: como resolver",
        tituloPagina: "'winget' não é reconhecido: como resolver",
        descricao: "O erro \"'winget' não é reconhecido como um comando interno ou externo\" no Windows 10 e 11: por que acontece e como resolver, passo a passo.",
        resumo: "Por que o Windows não acha o winget e como deixar ele funcionando.",
        secoes: [
            {
                h2: "A mensagem",
                html: [
                    "No Prompt de Comando aparece <em>'winget' não é reconhecido como um comando interno ou externo, um programa operável ou um arquivo em lotes</em>. No PowerShell, <em>O termo 'winget' não é reconhecido como nome de cmdlet...</em>. As duas querem dizer a mesma coisa: o Windows não encontrou o winget para o seu usuário.",
                ],
            },
            {
                h2: "Confira a versão do Windows",
                html: [
                    "O winget funciona no Windows 10 versão 1809 ou mais recente, no Windows 11 e no Windows Server 2025. Para ver a versão, aperte <strong>Windows + R</strong>, digite <code>winver</code> e pressione Enter.",
                ],
            },
            {
                h2: "Logo depois de formatar ou de criar o usuário",
                html: [
                    "Num Windows recém-instalado, o winget só aparece depois do primeiro login, quando a Microsoft Store termina de registrar o App Installer, e isso pode levar alguns minutos. Espere um pouco ou peça o registro no PowerShell:",
                    "<code>Add-AppxPackage -RegisterByFamilyName -MainPackage Microsoft.DesktopAppInstaller_8wekyb3d8bbwe</code>",
                    "Depois, feche e abra o terminal de novo.",
                ],
            },
            {
                h2: "Instale ou atualize o App Installer",
                html: [
                    "O winget vem no App Installer (Instalador de Aplicativo). Se ele não estiver instalado ou for muito antigo, abra a Microsoft Store, procure por <strong>App Installer</strong> e instale ou atualize. A página oficial na loja é <a href=\"https://apps.microsoft.com/detail/9nblggh4nns1\">apps.microsoft.com/detail/9nblggh4nns1</a>.",
                ],
            },
            {
                h2: "Ligue o alias do winget",
                html: [
                    "O comando <code>winget</code> é um atalho (alias de execução) que o Windows cria para o App Installer. Se ele foi desligado, o winget está instalado, mas o terminal não o encontra.",
                    "Abra as Configurações, procure por <strong>alias</strong> e abra a página de aliases de execução de aplicativo (no Windows 11 ela fica em Aplicativos, Configurações avançadas de aplicativos). Ligue a chave do <code>winget.exe</code>; se já estiver ligada, desligue e ligue de novo. Feche e abra o terminal.",
                ],
            },
            {
                h2: "Se ainda não funcionar",
                lista: [
                    "Teste o caminho completo no PowerShell: <code>&amp; \"$env:LOCALAPPDATA\\Microsoft\\WindowsApps\\winget.exe\" --version</code>. Se assim funcionar, falta a pasta <code>%LOCALAPPDATA%\\Microsoft\\WindowsApps</code> na variável PATH do seu usuário.",
                    "No Windows 11, um App Installer quebrado pode ser reiniciado com <code>Get-AppxPackage Microsoft.DesktopAppInstaller | Reset-AppxPackage</code>.",
                ],
            },
            {
                h2: "Sem resolver nada disso",
                html: [
                    "O instalador <code>.exe</code>, o <code>.bat</code> e o PowerShell do <a href=\"/\">WinGet Toolkit</a> conferem o winget antes de começar: se ele faltar ou estiver quebrado, registram ou baixam o App Installer oficial da Microsoft e só depois instalam os programas. Só o winget import precisa do winget já funcionando.",
                ],
            },
        ],
    },
    {
        slug: "passar-programas-para-outro-pc",
        publicado: "2026-12-26",
        titulo: "Passar os programas para outro PC (winget export/import)",
        tituloPagina: "Passar programas para outro PC com o winget",
        descricao: "Como levar os programas do PC antigo para o novo com winget export e winget import: gerar a lista, conferir, copiar e instalar tudo de novo de uma vez.",
        resumo: "Gere a lista do PC antigo com winget export e instale tudo no novo com winget import.",
        secoes: [
            {
                h2: "O que vai junto (e o que não vai)",
                html: [
                    "O <code>winget export</code> grava num arquivo <code>.json</code> a lista dos programas instalados que o winget reconhece. O <code>winget import</code> lê esse arquivo e instala tudo no outro PC.",
                    "Vão só os programas: arquivos, configurações, contas e licenças ficam de fora, e cada programa é baixado de novo do fabricante ou da Microsoft Store.",
                ],
            },
            {
                h2: "No PC antigo: gerar a lista",
                html: [
                    "Abra o Terminal e rode <code>winget export -o programas.json</code>. O arquivo fica na pasta em que o terminal está (normalmente a sua pasta de usuário). Programas que o winget não reconhece aparecem como aviso e ficam fora do arquivo.",
                    "Para guardar as versões exatas, acrescente <code>--include-versions</code>. Sem isso, o import instala a versão mais nova de cada programa.",
                ],
            },
            {
                h2: "Conferir o arquivo",
                html: [
                    "O <code>.json</code> abre no Bloco de Notas. Cada programa aparece com o seu <code>PackageIdentifier</code>. Para não levar um deles, apague o trecho dele com cuidado, sem quebrar as chaves e as vírgulas.",
                ],
            },
            {
                h2: "No PC novo: instalar tudo",
                html: [
                    "Copie o arquivo para o PC novo (pendrive, e-mail ou nuvem). No Terminal, vá até a pasta dele (por exemplo, <code>cd $HOME\\Downloads</code>) e rode:",
                    "<code>winget import -i programas.json --ignore-unavailable --accept-package-agreements --accept-source-agreements</code>",
                    "Sem <code>--ignore-unavailable</code>, um único pacote indisponível cancela a importação inteira. Se um programa já estiver instalado, o import tenta atualizá-lo; com <code>--no-upgrade</code>, ele só pula.",
                    "O winget import precisa do winget funcionando no PC novo. Se o comando não for reconhecido, veja <a href=\"/guias/winget-nao-reconhecido/\">'winget' não é reconhecido: como resolver</a>.",
                ],
            },
            {
                h2: "Sem terminal",
                html: [
                    "No <a href=\"/\">WinGet Toolkit</a>, marque os programas e use <strong>Copiar link da seleção</strong> para abrir a mesma lista no outro PC; lá, baixe o instalador <code>.exe</code> ou <code>.bat</code>. A aba <strong>winget import</strong> do mesmo painel gera um arquivo no formato do <code>winget export</code>, pronto para o comando acima.",
                ],
            },
        ],
    },
];

module.exports = { GUIAS, PUBLICADO };
