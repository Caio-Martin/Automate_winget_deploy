/**
 * Catalogo de aplicativos disponiveis para instalacao via winget.
 * Cada item: id (winget package id), name (nome exibido), category (chave),
 * desc (descricao curta) e initials (usado no icone do card).
 */
const CATEGORIES = [
    { key: "essential", label: "Essencial", icon: "star" },
    { key: "browsers", label: "Navegadores", icon: "globe" },
    { key: "utilities", label: "Utilitários", icon: "tool" },
    { key: "dev", label: "Desenvolvimento", icon: "code" },
    { key: "comm", label: "Comunicação", icon: "chat" },
    { key: "media", label: "Mídia & Jogos", icon: "film" },
    { key: "all", label: "Todos", icon: "grid" },
];

// "n" e o codigo fixo do app no nome do instalador .exe (win-auto_<codigos>.exe):
// o mesmo .exe serve para todo mundo e le a lista do proprio nome.
// Regras: nunca mude nem reaproveite um "n"; app novo recebe o maior
// "n" + 1; app removido tem o "n" anotado em CODIGOS_APOSENTADOS.
const CODIGOS_APOSENTADOS = [23, 24, 76];

// Apps que sairam do site. Nao aparecem em lugar nenhum da pagina, mas o .exe
// continua sabendo instala-los: um instalador baixado antes da remocao ainda
// traz o codigo deles no nome. Todo "n" daqui precisa estar em CODIGOS_APOSENTADOS.
const APPS_REMOVIDOS = [
    { id: "TheDocumentFoundation.LibreOffice", n: 23, name: "LibreOffice" },
    { id: "SumatraPDF.SumatraPDF", n: 24, name: "Sumatra PDF" },
    { id: "GOG.Galaxy", n: 76, name: "GOG Galaxy" },
];

const APPS = [
    // Essencial - o basico para qualquer PC
    { id: "Google.Chrome", n: 1, name: "Google Chrome", category: "essential", desc: "Navegador web do Google" },
    { id: "Microsoft.Office", n: 2, name: "Microsoft 365 (Office)", category: "essential", desc: "Word, Excel, PowerPoint e Outlook" },
    { id: "9NKSQGP7F2NH", n: 3, name: "WhatsApp", category: "essential", desc: "Mensageiro instantâneo", source: "msstore" },
    { id: "RARLab.WinRAR", n: 4, name: "WinRAR", category: "essential", desc: "Compactador de arquivos" },
    { id: "Oracle.JavaRuntimeEnvironment", n: 5, name: "Java 8 (JRE)", category: "essential", desc: "Executa aplicativos e applets Java" },

    // Navegadores
    { id: "Mozilla.Firefox", n: 6, name: "Mozilla Firefox", category: "browsers", desc: "Navegador open source" },
    { id: "Brave.Brave", n: 7, name: "Brave", category: "browsers", desc: "Navegador focado em privacidade" },
    { id: "Opera.Opera", n: 8, name: "Opera", category: "browsers", desc: "Navegador com VPN integrada" },
    { id: "Opera.OperaGX", n: 9, name: "Opera GX", category: "browsers", desc: "Navegador para gamers" },
    { id: "Vivaldi.Vivaldi", n: 10, name: "Vivaldi", category: "browsers", desc: "Navegador altamente customizável" },

    // Utilitarios (sistema, nuvem, documentos e seguranca)
    { id: "7zip.7zip", n: 11, name: "7-Zip", category: "utilities", desc: "Compactador de arquivos" },
    { id: "voidtools.Everything", n: 12, name: "Everything", category: "utilities", desc: "Busca instantânea de arquivos" },
    { id: "Microsoft.PowerToys", n: 13, name: "PowerToys", category: "utilities", desc: "Utilitários extras da Microsoft" },
    { id: "Notepad++.Notepad++", n: 14, name: "Notepad++", category: "utilities", desc: "Editor de texto leve" },
    { id: "Rufus.Rufus", n: 15, name: "Rufus", category: "utilities", desc: "Criação de pendrives bootáveis" },
    { id: "RevoUninstaller.RevoUninstaller", n: 16, name: "Revo Uninstaller", category: "utilities", desc: "Remoção completa de programas" },
    { id: "JAMSoftware.TreeSize.Free", n: 17, name: "TreeSize Free", category: "utilities", desc: "Análise de uso de disco" },
    { id: "WinDirStat.WinDirStat", n: 18, name: "WinDirStat", category: "utilities", desc: "Análise visual de disco" },
    { id: "Microsoft.WindowsTerminal", n: 19, name: "Windows Terminal", category: "utilities", desc: "Terminal moderno da Microsoft" },
    { id: "Google.GoogleDrive", n: 20, name: "Google Drive", category: "utilities", desc: "Armazenamento em nuvem" },
    { id: "Dropbox.Dropbox", n: 21, name: "Dropbox", category: "utilities", desc: "Armazenamento em nuvem" },
    { id: "Adobe.Acrobat.Reader.64-bit", n: 22, name: "Adobe Acrobat Reader", category: "utilities", desc: "Leitor de PDF" },
    { id: "Foxit.FoxitReader", n: 25, name: "Foxit PDF Reader", category: "utilities", desc: "Leitor de PDF" },
    { id: "Malwarebytes.Malwarebytes", n: 26, name: "Malwarebytes", category: "utilities", desc: "Anti-malware" },
    { id: "Bitwarden.Bitwarden", n: 27, name: "Bitwarden", category: "utilities", desc: "Gerenciador de senhas" },
    { id: "KeePassXCTeam.KeePassXC", n: 28, name: "KeePassXC", category: "utilities", desc: "Gerenciador de senhas offline" },
    { id: "Obsidian.Obsidian", n: 29, name: "Obsidian", category: "utilities", desc: "Notas em Markdown com links" },
    { id: "Microsoft.PowerBI", n: 30, name: "Power BI Desktop", category: "utilities", desc: "Relatórios e dashboards de dados" },
    { id: "CrystalDewWorld.CrystalDiskInfo", n: 31, name: "CrystalDiskInfo", category: "utilities", desc: "Saúde dos discos via S.M.A.R.T." },
    { id: "Ubiquiti.WiFimanDesktop", n: 32, name: "WiFiman Desktop", category: "utilities", desc: "Análise de redes Wi-Fi da Ubiquiti" },
    { id: "Cloudflare.Warp", n: 33, name: "Cloudflare WARP", category: "utilities", desc: "VPN e DNS seguro da Cloudflare" },
    { id: "OpenVPNTechnologies.OpenVPNConnect", n: 34, name: "OpenVPN Connect", category: "utilities", desc: "Cliente VPN oficial (perfis .ovpn e Access Server)" },
    { id: "OpenVPNTechnologies.OpenVPN", n: 35, name: "OpenVPN", category: "utilities", desc: "Cliente VPN comunitário (OpenVPN GUI)" },
    { id: "AnyDesk.AnyDesk", n: 36, name: "AnyDesk", category: "utilities", desc: "Acesso remoto e suporte a distância" },
    { id: "TeamViewer.TeamViewer", n: 37, name: "TeamViewer", category: "utilities", desc: "Acesso remoto e suporte a distância" },
    { id: "XPDCCXDN26VNBT", n: 38, name: "Dell SupportAssist", category: "utilities", desc: "Diagnóstico e drivers para PCs Dell", source: "msstore" },
    { id: "9WZDNCRFJ4MV", n: 39, name: "Lenovo Vantage", category: "utilities", desc: "Diagnóstico e drivers para PCs Lenovo", source: "msstore" },

    // Desenvolvimento
    { id: "Microsoft.VisualStudioCode", n: 40, name: "Visual Studio Code", category: "dev", desc: "Editor de código" },
    { id: "Git.Git", n: 41, name: "Git", category: "dev", desc: "Controle de versão" },
    { id: "OpenJS.NodeJS.LTS", n: 42, name: "Node.js LTS", category: "dev", desc: "Runtime JavaScript" },
    { id: "Python.Python.3.12", n: 43, name: "Python 3.12", category: "dev", desc: "Linguagem de programação" },
    { id: "Docker.DockerDesktop", n: 44, name: "Docker Desktop", category: "dev", desc: "Containers no Windows" },
    { id: "Postman.Postman", n: 45, name: "Postman", category: "dev", desc: "Testes de API" },
    { id: "GitHub.GitHubDesktop", n: 46, name: "GitHub Desktop", category: "dev", desc: "Cliente gráfico do Git" },
    { id: "PuTTY.PuTTY", n: 47, name: "PuTTY", category: "dev", desc: "Cliente SSH/Telnet" },
    { id: "DBeaver.DBeaver.Community", n: 48, name: "DBeaver", category: "dev", desc: "Cliente universal de banco de dados" },
    { id: "Microsoft.VisualStudio.2022.Community", n: 49, name: "Visual Studio 2022", category: "dev", desc: "IDE completa da Microsoft (Community)" },
    { id: "Microsoft.PowerShell", n: 50, name: "PowerShell 7", category: "dev", desc: "Shell e linguagem de script multiplataforma" },
    { id: "Microsoft.PowerShell.Preview", n: 51, name: "PowerShell Preview", category: "dev", desc: "Versão de testes do PowerShell 7" },
    { id: "Microsoft.WSL", n: 52, name: "WSL", category: "dev", desc: "Subsistema do Windows para Linux" },
    { id: "Insomnia.Insomnia", n: 53, name: "Insomnia", category: "dev", desc: "Testes de API REST e GraphQL" },
    { id: "mRemoteNG.mRemoteNG", n: 54, name: "mRemoteNG", category: "dev", desc: "Gerenciador de conexões RDP, SSH e VNC" },
    { id: "Microsoft.WindowsApp", n: 55, name: "Windows App", category: "dev", desc: "Área de trabalho remota da Microsoft" },
    { id: "Anthropic.Claude", n: 56, name: "Claude", category: "dev", desc: "Assistente de IA da Anthropic" },
    { id: "Google.Antigravity", n: 57, name: "Antigravity", category: "dev", desc: "IDE com agentes de IA do Google" },
    { id: "OpenAI.ChatGPT", n: 77, name: "ChatGPT", category: "dev", desc: "Assistente de IA da OpenAI" },
    { id: "OpenAI.Codex", n: 78, name: "Codex", category: "dev", desc: "Agente de programação da OpenAI no terminal" },

    // Comunicacao
    { id: "Discord.Discord", n: 58, name: "Discord", category: "comm", desc: "Chat de voz e texto" },
    { id: "Zoom.Zoom", n: 59, name: "Zoom Workplace", category: "comm", desc: "Videoconferência" },
    { id: "SlackTechnologies.Slack", n: 60, name: "Slack", category: "comm", desc: "Chat corporativo" },
    { id: "Microsoft.Teams", n: 61, name: "Microsoft Teams", category: "comm", desc: "Chat e reuniões" },
    { id: "Telegram.TelegramDesktop", n: 62, name: "Telegram", category: "comm", desc: "Mensageiro instantâneo" },

    // Midia, criacao e jogos
    { id: "VideoLAN.VLC", n: 63, name: "VLC Media Player", category: "media", desc: "Player de vídeo universal" },
    { id: "9NCBCSZSJRSB", n: 64, name: "Spotify", category: "media", desc: "Streaming de música", source: "msstore" },
    { id: "OBSProject.OBSStudio", n: 65, name: "OBS Studio", category: "media", desc: "Gravação e transmissão de vídeo" },
    { id: "HandBrake.HandBrake", n: 66, name: "HandBrake", category: "media", desc: "Conversor de vídeo" },
    { id: "Audacity.Audacity", n: 67, name: "Audacity", category: "media", desc: "Edição de áudio" },
    { id: "CodecGuide.K-LiteCodecPack.Standard", n: 68, name: "K-Lite Codec Pack", category: "media", desc: "Pacote de codecs de vídeo" },
    { id: "GIMP.GIMP", n: 69, name: "GIMP", category: "media", desc: "Edição de imagens" },
    { id: "dotPDN.PaintDotNet", n: 70, name: "Paint.NET", category: "media", desc: "Editor de imagens simples" },
    { id: "Inkscape.Inkscape", n: 71, name: "Inkscape", category: "media", desc: "Edição de vetores" },
    { id: "IrfanSkiljan.IrfanView", n: 72, name: "IrfanView", category: "media", desc: "Visualizador de imagens" },
    { id: "ShareX.ShareX", n: 73, name: "ShareX", category: "media", desc: "Captura de tela e anotações" },
    { id: "Valve.Steam", n: 74, name: "Steam", category: "media", desc: "Plataforma de jogos" },
    { id: "EpicGames.EpicGamesLauncher", n: 75, name: "Epic Games Launcher", category: "media", desc: "Plataforma de jogos" },
];

/**
 * Pacotes prontos ("packs") exibidos em destaque na home.
 *
 * Cada pack e uma selecao curada: um clique marca todos os apps dele de uma vez.
 * O campo `apps` guarda Package Identifiers que PRECISAM existir em APPS -- a
 * validacao do CI falha o deploy se algum id nao existir, para nao publicar um
 * pack que seleciona nada.
 */
const PACKS = [
    {
        key: "windows-essentials",
        label: "Essencial do Windows",
        desc: "O básico para um PC novo: navegador, compactador, PDF e utilitários.",
        icon: "star",
        apps: [
            "Google.Chrome",
            "7zip.7zip",
            "Adobe.Acrobat.Reader.64-bit",
            "Microsoft.PowerToys",
            "voidtools.Everything",
            "VideoLAN.VLC",
            "Notepad++.Notepad++",
        ],
    },
    {
        key: "dev-essentials",
        label: "Essencial de Dev",
        desc: "Editor, versionamento, runtimes e cliente de API para começar a programar.",
        icon: "code",
        apps: [
            "Microsoft.VisualStudioCode",
            "Git.Git",
            "OpenJS.NodeJS.LTS",
            "Python.Python.3.12",
            "Microsoft.WindowsTerminal",
            "Postman.Postman",
            "Microsoft.PowerShell",
        ],
    },
    {
        key: "it-admin",
        label: "Essencial de TI",
        desc: "Ferramentas de diagnóstico, acesso remoto e análise de disco e rede.",
        icon: "tool",
        apps: [
            "mRemoteNG.mRemoteNG",
            "PuTTY.PuTTY",
            "CrystalDewWorld.CrystalDiskInfo",
            "JAMSoftware.TreeSize.Free",
            "Ubiquiti.WiFimanDesktop",
            "Rufus.Rufus",
            "RevoUninstaller.RevoUninstaller",
            "Microsoft.WindowsApp",
        ],
    },
    {
        key: "ia-essentials",
        label: "Essencial de IA",
        desc: "Assistentes e IDEs com agentes de inteligência artificial.",
        icon: "chat",
        apps: ["Anthropic.Claude", "OpenAI.ChatGPT", "OpenAI.Codex", "Google.Antigravity", "Microsoft.VisualStudioCode"],
    },
    {
        key: "gaming",
        label: "Gaming",
        desc: "Lojas de jogos, captura de tela e comunicação por voz.",
        icon: "film",
        apps: [
            "Valve.Steam",
            "EpicGames.EpicGamesLauncher",
            "Discord.Discord",
            "ShareX.ShareX",
            "OBSProject.OBSStudio",
        ],
    },
    {
        key: "media-creator",
        label: "Mídia & Criação",
        desc: "Edição de imagem, vídeo, áudio e vetores.",
        icon: "film",
        apps: [
            "GIMP.GIMP",
            "Inkscape.Inkscape",
            "Audacity.Audacity",
            "HandBrake.HandBrake",
            "dotPDN.PaintDotNet",
            "OBSProject.OBSStudio",
        ],
    },
];

/**
 * Apps em destaque na home ("Mais usados").
 *
 * IMPORTANTE: esta ordem e CURADA, nao medida. O site e estatico e nao tem
 * telemetria -- nao existe contador de download para ranquear de verdade.
 * Ranking real exigiria analytics, que o projeto deliberadamente nao usa
 * ("nada e enviado para nenhum servidor"). Tratar como vitrine editorial.
 */
const DESTAQUES = [
    "Google.Chrome",
    "Microsoft.Office",
    "7zip.7zip",
    "Microsoft.VisualStudioCode",
    "VideoLAN.VLC",
    "9NCBCSZSJRSB",
    "Adobe.Acrobat.Reader.64-bit",
    "Oracle.JavaRuntimeEnvironment",
];
