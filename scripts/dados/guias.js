// Guias do site (conteudo editorial). Cada guia vira /guias/<slug>/ no build
// (scripts/paginas.js), com Article + BreadcrumbList e entrada no sitemap.
//
// Os paragrafos sao HTML escrito aqui (confiavel). Links para programas e
// pacotes usam app:<ID> e pacote:<slug>, que o gerador troca pelo endereco
// certo e o teste confere se existem. So afirme o que da para verificar.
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
];

module.exports = { GUIAS, PUBLICADO };
