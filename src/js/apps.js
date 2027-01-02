/**
 * Catalogo de aplicativos disponiveis para instalacao via winget.
 * Cada item: id (winget package id), n (codigo fixo do .exe), name (nome
 * exibido), pub (fabricante, conferido com "winget show" na VM de teste),
 * category (chave), desc (descricao curta), apelidos (opcional: como as pessoas
 * chamam o programa na busca, ex. "vscode"; nao muda n nem slug), source (so quando nao e winget) e
 * locale (so quando o fabricante publica instalador por idioma: o winget usa
 * --locale como filtro, sem cair para outro idioma; conferido na VM, so o
 * WinRAR tem pt-BR entre os 71 apps do winget). O Firefox em portugues e um
 * pacote separado (Mozilla.Firefox.pt-BR).
 * slug de categorias e pacotes = endereco da pagina (/categorias/<slug>/,
 * /pacotes/<slug>/). Nunca mude um slug publicado: quebra links e o Google.
 */
const CATEGORIES = [
    { key: "essential", slug: "essencial", label: "Essencial", icon: "star" },
    { key: "browsers", slug: "navegadores", label: "Navegadores", icon: "globe" },
    { key: "utilities", slug: "utilitarios", label: "Utilitários", icon: "tool" },
    { key: "dev", slug: "desenvolvimento", label: "Desenvolvimento", icon: "code" },
    { key: "comm", slug: "comunicacao", label: "Comunicação", icon: "chat" },
    { key: "media", slug: "midia-e-jogos", label: "Mídia & Jogos", icon: "film" },
    // Fora do menu (pedido do Caio, 20/12/2026): os programas ficam em "Todos", na busca e no
    // pacote Receita Federal. A pagina /categorias/receita-federal/ continua existindo (link publicado).
    { key: "gov", slug: "receita-federal", label: "Receita Federal", icon: "doc", menu: false },
    { key: "all", slug: "todos", label: "Todos", icon: "grid" },
];

// "n" e o codigo fixo do app no nome do instalador .exe (win-auto_<codigos>.exe):
// o mesmo .exe serve para todo mundo e le a lista do proprio nome.
// Regras: nunca mude nem reaproveite um "n"; app novo recebe o maior
// "n" + 1; app removido tem o "n" anotado em CODIGOS_APOSENTADOS.
const CODIGOS_APOSENTADOS = [23, 24, 76];

// Pacote portatil (zip ou .exe solto, como o WinBox da MikroTik): o winget so
// extrai a pasta e poe um apelido no PATH. Nao cria atalho no menu Iniciar, e
// quem procura o programa conclui que "nao instalou". Esta funcao (PowerShell,
// sem acento: roda colada em console e dentro do .exe) cria o atalho quando o
// pacote tem programa com janela (nome do atalho: o nome do app; sem nome amigavel,
// o ProductName do executavel) e, quando e so linha de comando, devolve o
// aviso de como usar. Devolve "" se o pacote nao for portatil/nao achar nada.
// O atalho vai para o menu Iniciar de TODOS os usuarios so quando o programa
// esta em %ProgramFiles% (so Administrador altera). Portatil em %LOCALAPPDATA%
// (o normal do winget) ganha atalho so no menu do usuario atual: no menu de
// todos, outra conta abriria um .exe que este usuario pode trocar.
// O stub faz o mesmo em Go (stub/atalho.go, pastaDoMenu).
const PS_ATALHO_PORTATIL = String.raw`function Criar-AtalhoPortatil($id, $nome) {
    $raizes = @("$env:LOCALAPPDATA\Microsoft\WinGet\Packages", "$env:ProgramFiles\WinGet\Packages")
    $pasta = $raizes | ForEach-Object { Get-ChildItem $_ -Directory -ErrorAction SilentlyContinue } | Where-Object { $_.Name -like ($id + '_*') } | Select-Object -First 1
    if (-not $pasta) { return '' }
    $exes = @(Get-ChildItem $pasta.FullName -Filter *.exe -Recurse -Depth 2 -ErrorAction SilentlyContinue)
    if ($exes.Count -eq 0) { return '' }
    $janela = @($exes | Where-Object { try { $f = [IO.File]::OpenRead($_.FullName); $r = New-Object IO.BinaryReader($f); $f.Position = 60; $pe = $r.ReadInt32(); $f.Position = $pe + 92; $sub = $r.ReadUInt16(); $r.Close(); $f.Close(); $sub -eq 2 } catch { $false } })
    if ($janela.Count -eq 0) { return ('programa de linha de comando: abra um terminal novo e digite ' + [IO.Path]::GetFileNameWithoutExtension($exes[0].Name)) }
    $alvo = $janela | Sort-Object { $_.FullName.Split('\').Count }, { -$_.Length } | Select-Object -First 1
    $menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
    if ($env:ProgramFiles -and $alvo.FullName.StartsWith($env:ProgramFiles.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { $menu = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs' }
    $limpo = ''
    if ($nome -and $nome -ne $id) { $limpo = ($nome -replace '[\\/:*?"<>|]', '').Trim() }
    if (-not $limpo) { $limpo = ($alvo.VersionInfo.ProductName -replace '[\\/:*?"<>|]', '').Trim() }
    if (-not $limpo) { $limpo = [IO.Path]::GetFileNameWithoutExtension($alvo.Name) }
    $atalho = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $menu ($limpo + '.lnk')))
    $atalho.TargetPath = $alvo.FullName
    $atalho.WorkingDirectory = $alvo.DirectoryName
    $atalho.Save()
    return 'programa portatil: atalho criado no menu Iniciar'
}`;

// Pasta da rotina semanal (modo Atualizar + agendar). A tarefa roda como
// Administrador, entao a rotina fica numa pasta que so Administradores e SYSTEM
// alteram: %ProgramData%\WinGetToolkit, dono Administradores, sem heranca,
// controle total para Administradores (S-1-5-32-544) e SYSTEM (S-1-5-18) e so
// leitura para Usuarios (S-1-5-32-545), para abrir o log sem elevar.
// - Pasta que ja existe e nao passa na conferencia (outro dono, alguem com
//   escrita, link/juncao, arquivo no lugar): e renomeada para .antiga-<data>,
//   sem abrir nem apagar nada dentro (apagar seguiria um link plantado).
// - Pasta nova: nasce herdando o %ProgramData% (Usuarios criam arquivos), entao,
//   depois do icacls, ela tem de estar VAZIA; se alguem plantou um arquivo no
//   intervalo, aborta. So depois disso a rotina e gravada.
// Sem acento e sem linha em branco: roda colado em console.
const PS_PASTA_PROTEGIDA = String.raw`function Pasta-Protegida($p) {
    $i = Get-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue
    if (-not $i -or -not $i.PSIsContainer -or ($i.Attributes -band [IO.FileAttributes]::ReparsePoint)) { return $false }
    $acl = Get-Acl -LiteralPath $p
    $adm = @('S-1-5-32-544', 'S-1-5-18')
    if ($adm -notcontains $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value) { return $false }
    foreach ($r in $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
        # escrita, apagar, trocar permissao/dono ou GENERIC_WRITE/ALL para quem nao e admin
        if ($r.AccessControlType -eq 'Allow' -and $adm -notcontains $r.IdentityReference.Value -and ([int]$r.FileSystemRights -band 0x500D0156)) { return $false }
    }
    return $true
}
function Preparar-PastaProtegida($p) {
    $i = Get-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue
    if ($i -and -not (Pasta-Protegida $p)) {
        $parada = $p + '.antiga-' + (Get-Date -Format 'yyyyMMddHHmmss')
        if ($i.PSIsContainer) { [IO.Directory]::Move($p, $parada) } else { [IO.File]::Move($p, $parada) }
        $i = $null
    }
    $nova = -not $i
    if ($nova) { New-Item -ItemType Directory -Path $p -ErrorAction Stop | Out-Null }
    & icacls.exe $p /setowner '*S-1-5-32-544' /Q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw ('icacls /setowner falhou (codigo ' + $LASTEXITCODE + ')') }
    & icacls.exe $p /inheritance:r /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX' /Q | Out-Null
    if ($LASTEXITCODE -ne 0) { throw ('icacls /grant falhou (codigo ' + $LASTEXITCODE + ')') }
    if (-not (Pasta-Protegida $p)) { throw ('a pasta ' + $p + ' nao ficou protegida') }
    if ($nova -and @(Get-ChildItem -LiteralPath $p -Force).Count -gt 0) { throw ('apareceu arquivo em ' + $p + ' antes da protecao') }
    return $p
}`;

// Garante um winget que FUNCIONA antes de instalar. "Get-Command winget" nao
// basta: com o Instalador de Aplicativo removido ou quebrado, o apelido
// %LOCALAPPDATA%\Microsoft\WindowsApps\winget.exe continua la e so falha ao
// rodar ("O sistema nao pode executar o programa especificado", visto na VM 103).
// Ordem: (1) um winget que responde a --version (no PATH ou no pacote
// instalado); (2) re-registrar o Instalador de Aplicativo que ja esta no disco;
// (3) baixar da release oficial do winget no GitHub (pacote + dependencias da
// arquitetura) e instalar. Depois, "winget" no script vira uma funcao que chama
// o caminho achado: funcao tem precedencia sobre programa no PowerShell, e
// $LASTEXITCODE passa. Texto enxuto de proposito: o .bat leva o script inteiro
// em base64 UTF-16 numa linha so, e cada caractere aqui vira ~2,7 na linha.
// Do zip de dependencias extrai so a arquitetura do Windows: o Expand-Archive
// do zip inteiro falhou na VM 103 (antivirus segurando um .appx de outra
// arquitetura enquanto extraia).
const PS_GARANTIR_WINGET = String.raw`function Achar-Winget {
    $c = @((Get-Command winget.exe -CommandType Application -EA 0).Source) + @(Get-AppxPackage Microsoft.DesktopAppInstaller -EA 0 | % { Join-Path $_.InstallLocation winget.exe })
    foreach ($w in $c) { if ($w) { try { $null = & $w --version 2>$null; if ($LASTEXITCODE -eq 0) { return $w } } catch { } } }
}
function Garantir-Winget {
    $w = Achar-Winget; if ($w) { return $w }
    Write-Host "winget ausente ou quebrado: instalando o Instalador de Aplicativo da Microsoft..." -ForegroundColor Yellow
    try { Add-AppxPackage -RegisterByFamilyName -MainPackage Microsoft.DesktopAppInstaller_8wekyb3d8bbwe -EA Stop } catch { }
    $w = Achar-Winget; if ($w) { return $w }
    $t = Join-Path $env:TEMP ("wgtk-" + (Get-Random)); $u = "https://github.com/microsoft/winget-cli/releases/latest/download/Microsoft.DesktopAppInstaller_8wekyb3d8bbwe.msixbundle"
    $a = @{ AMD64 = "x64"; ARM64 = "arm64"; x86 = "x86" }[$env:PROCESSOR_ARCHITECTURE]
    try {
        New-Item -ItemType Directory $t -Force | Out-Null; $ProgressPreference = "SilentlyContinue"
        [Net.ServicePointManager]::SecurityProtocol = 3072
        Write-Host "  Baixando o winget (cerca de 320 MB)..."
        Invoke-WebRequest ($u -replace "Microsoft.DesktopAppInstaller_8wekyb3d8bbwe.msixbundle", "DesktopAppInstaller_Dependencies.zip") -OutFile "$t\d.zip" -UseBasicParsing
        Invoke-WebRequest $u -OutFile "$t\w.msixbundle" -UseBasicParsing
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $z = [IO.Compression.ZipFile]::OpenRead("$t\d.zip"); $d = @()
        foreach ($e in $z.Entries) { if ($e.FullName -like "$a/*.appx") { $d += "$t\$($e.Name)"; [IO.Compression.ZipFileExtensions]::ExtractToFile($e, "$t\$($e.Name)", $true) } }
        $z.Dispose()
        Add-AppxPackage "$t\w.msixbundle" -DependencyPath $d -ForceApplicationShutdown -EA Stop
    } catch { Write-Host ("  Falhou: " + $_.Exception.Message) -ForegroundColor Red }
    Remove-Item $t -Recurse -Force -EA 0
    Achar-Winget
}`;

// Apps que sairam do site. Nao aparecem em lugar nenhum da pagina, mas o .exe
// continua sabendo instala-los: um instalador baixado antes da remocao ainda
// traz o codigo deles no nome. Todo "n" daqui precisa estar em CODIGOS_APOSENTADOS.
const APPS_REMOVIDOS = [
    { id: "TheDocumentFoundation.LibreOffice", n: 23, name: "LibreOffice" },
    { id: "SumatraPDF.SumatraPDF", n: 24, name: "Sumatra PDF" },
    { id: "GOG.Galaxy", n: 76, name: "GOG Galaxy" },
];

const APPS = [
    // Cada app tem UMA categoria real (a aba "Essencial" e uma vitrine: lista
    // ESSENCIAIS, abaixo). Assim o Chrome aparece em Navegadores e em Essencial,
    // mas so uma vez na busca e em "Todos".
    { id: "Google.Chrome", n: 1, name: "Google Chrome", pub: "Google", category: "browsers", desc: "Navegador web do Google" },
    { id: "Microsoft.Office", n: 2, name: "Microsoft 365 (Office)", pub: "Microsoft", apelidos: ["office", "word", "excel", "powerpoint", "outlook"], category: "utilities", desc: "Word, Excel, PowerPoint e Outlook" },
    { id: "9NKSQGP7F2NH", n: 3, name: "WhatsApp", pub: "WhatsApp", apelidos: ["zap", "whats"], category: "comm", desc: "Conversas, áudios e chamadas do WhatsApp no PC", source: "msstore" },
    { id: "RARLab.WinRAR", n: 4, name: "WinRAR", pub: "win.rar", category: "utilities", desc: "Compactador de arquivos, em português", locale: "pt-BR" },
    { id: "Oracle.JavaRuntimeEnvironment", n: 5, name: "Java 8 (Oracle)", pub: "Oracle", apelidos: ["java", "jre"], category: "utilities", desc: "Grátis só para uso pessoal e desenvolvimento; empresas precisam de licença" },
    { id: "EclipseAdoptium.Temurin.8.JRE", n: 79, name: "Java 8 (Temurin)", pub: "Eclipse Adoptium", apelidos: ["temurin", "java", "jre"], category: "utilities", desc: "Java 8 livre, também para uso em empresas" },

    // Navegadores
    { id: "Mozilla.Firefox.pt-BR", n: 6, name: "Mozilla Firefox", pub: "Mozilla", apelidos: ["firefox"], category: "browsers", desc: "Navegador open source, em português" },
    { id: "Brave.Brave", n: 7, name: "Brave", pub: "Brave Software", category: "browsers", desc: "Navegador focado em privacidade" },
    { id: "Opera.Opera", n: 8, name: "Opera", pub: "Opera Software", category: "browsers", desc: "Navegador com VPN integrada" },
    { id: "Opera.OperaGX", n: 9, name: "Opera GX", pub: "Opera Software", category: "browsers", desc: "Navegador para gamers" },
    { id: "Vivaldi.Vivaldi", n: 10, name: "Vivaldi", pub: "Vivaldi Technologies", category: "browsers", desc: "Navegador altamente customizável" },

    // Utilitarios (sistema, nuvem, documentos e seguranca)
    { id: "7zip.7zip", n: 11, name: "7-Zip", pub: "Igor Pavlov", apelidos: ["7zip", "7z"], category: "utilities", desc: "Compactador de arquivos grátis e de código aberto" },
    { id: "voidtools.Everything", n: 12, name: "Everything", pub: "voidtools", category: "utilities", desc: "Busca instantânea de arquivos" },
    { id: "Microsoft.PowerToys", n: 13, name: "PowerToys", pub: "Microsoft", category: "utilities", desc: "Utilitários extras da Microsoft" },
    { id: "Notepad++.Notepad++", n: 14, name: "Notepad++", pub: "Notepad++ Team", apelidos: ["notepad"], category: "utilities", desc: "Editor de texto leve" },
    { id: "Rufus.Rufus", n: 15, name: "Rufus", pub: "Pete Batard", category: "utilities", desc: "Criação de pendrives bootáveis" },
    { id: "RevoUninstaller.RevoUninstaller", n: 16, name: "Revo Uninstaller", pub: "VS Revo Group", category: "utilities", desc: "Remoção completa de programas" },
    { id: "JAMSoftware.TreeSize.Free", n: 17, name: "TreeSize Free", pub: "JAM Software", category: "utilities", desc: "Análise de uso de disco" },
    { id: "WinDirStat.WinDirStat", n: 18, name: "WinDirStat", pub: "The WinDirStat Team", category: "utilities", desc: "Análise visual de disco" },
    { id: "Microsoft.WindowsTerminal", n: 19, name: "Windows Terminal", pub: "Microsoft", category: "utilities", desc: "Terminal moderno da Microsoft" },
    { id: "Google.GoogleDrive", n: 20, name: "Google Drive", pub: "Google", category: "utilities", desc: "Arquivos do Google Drive sincronizados no PC" },
    { id: "Dropbox.Dropbox", n: 21, name: "Dropbox", pub: "Dropbox", category: "utilities", desc: "Pasta do Dropbox sincronizada no PC" },
    { id: "Adobe.Acrobat.Reader.64-bit", n: 22, name: "Adobe Acrobat Reader", pub: "Adobe", apelidos: ["acrobat", "adobe reader"], category: "utilities", desc: "Leitor de PDF da Adobe, com assinatura e comentários" },
    { id: "Foxit.FoxitReader", n: 25, name: "Foxit PDF Reader", pub: "Foxit Software", category: "utilities", desc: "Leitor de PDF leve, com abas e formulários" },
    { id: "Malwarebytes.Malwarebytes", n: 26, name: "Malwarebytes", pub: "Malwarebytes", category: "utilities", desc: "Anti-malware" },
    { id: "Bitwarden.Bitwarden", n: 27, name: "Bitwarden", pub: "Bitwarden", category: "utilities", desc: "Gerenciador de senhas" },
    { id: "KeePassXCTeam.KeePassXC", n: 28, name: "KeePassXC", pub: "KeePassXC Team", category: "utilities", desc: "Gerenciador de senhas offline" },
    { id: "Obsidian.Obsidian", n: 29, name: "Obsidian", pub: "Obsidian", category: "utilities", desc: "Notas em Markdown com links" },
    { id: "Microsoft.PowerBI", n: 30, name: "Power BI Desktop", pub: "Microsoft", category: "utilities", desc: "Relatórios e dashboards de dados" },
    { id: "CrystalDewWorld.CrystalDiskInfo", n: 31, name: "CrystalDiskInfo", pub: "Crystal Dew World", category: "utilities", desc: "Saúde dos discos via S.M.A.R.T." },
    { id: "Ubiquiti.WiFimanDesktop", n: 32, name: "WiFiman Desktop", pub: "Ubiquiti", category: "utilities", desc: "Análise de redes Wi-Fi da Ubiquiti" },
    { id: "Cloudflare.Warp", n: 33, name: "Cloudflare WARP", pub: "Cloudflare", apelidos: ["warp", "1.1.1.1"], category: "utilities", desc: "VPN e DNS seguro da Cloudflare" },
    { id: "OpenVPNTechnologies.OpenVPNConnect", n: 34, name: "OpenVPN Connect", pub: "OpenVPN", category: "utilities", desc: "Cliente VPN oficial (perfis .ovpn e Access Server)" },
    { id: "OpenVPNTechnologies.OpenVPN", n: 35, name: "OpenVPN", pub: "OpenVPN", category: "utilities", desc: "Cliente VPN comunitário (OpenVPN GUI)" },
    { id: "AnyDesk.AnyDesk", n: 36, name: "AnyDesk", pub: "AnyDesk Software", category: "utilities", desc: "Acesso remoto leve: controle outro PC pelo endereço do AnyDesk" },
    { id: "TeamViewer.TeamViewer", n: 37, name: "TeamViewer", pub: "TeamViewer", category: "utilities", desc: "Acesso remoto e suporte a distância, muito usado em empresas" },
    { id: "XPDCCXDN26VNBT", n: 38, name: "Dell SupportAssist", pub: "Dell", category: "utilities", desc: "Diagnóstico e drivers para PCs Dell", source: "msstore" },
    { id: "9WZDNCRFJ4MV", n: 39, name: "Lenovo Vantage", pub: "Lenovo", category: "utilities", desc: "Diagnóstico e drivers para PCs Lenovo", source: "msstore" },
    { id: "Microsoft.WindowsApp", n: 55, name: "Windows App", pub: "Microsoft", apelidos: ["rdp", "área de trabalho remota"], category: "utilities", desc: "Área de trabalho remota da Microsoft" },
    // Assistentes de IA de uso geral (conversa, texto); os de programar ficam em Desenvolvimento.
    { id: "Anthropic.Claude", n: 56, name: "Claude", pub: "Anthropic", category: "utilities", desc: "Assistente de IA da Anthropic" },
    { id: "OpenAI.ChatGPT", n: 77, name: "ChatGPT", pub: "OpenAI", category: "utilities", desc: "Assistente de IA da OpenAI" },

    // Desenvolvimento
    { id: "Microsoft.VisualStudioCode", n: 40, name: "Visual Studio Code", pub: "Microsoft", apelidos: ["vscode", "vs code", "code"], category: "dev", desc: "Editor de código" },
    { id: "Git.Git", n: 41, name: "Git", pub: "Comunidade Git", category: "dev", desc: "Controle de versão" },
    { id: "OpenJS.NodeJS.LTS", n: 42, name: "Node.js LTS", pub: "OpenJS Foundation", apelidos: ["node", "nodejs"], category: "dev", desc: "Runtime JavaScript" },
    { id: "Python.Python.3.12", n: 43, name: "Python 3.12", pub: "Python Software Foundation", apelidos: ["python"], category: "dev", desc: "Linguagem de programação" },
    { id: "Docker.DockerDesktop", n: 44, name: "Docker Desktop", pub: "Docker", category: "dev", desc: "Containers no Windows" },
    { id: "Postman.Postman", n: 45, name: "Postman", pub: "Postman", category: "dev", desc: "Testes de API" },
    { id: "GitHub.GitHubDesktop", n: 46, name: "GitHub Desktop", pub: "GitHub", category: "dev", desc: "Cliente gráfico do Git" },
    { id: "PuTTY.PuTTY", n: 47, name: "PuTTY", pub: "Simon Tatham", category: "dev", desc: "Cliente SSH/Telnet" },
    { id: "DBeaver.DBeaver.Community", n: 48, name: "DBeaver", pub: "DBeaver", category: "dev", desc: "Cliente universal de banco de dados" },
    { id: "Microsoft.VisualStudio.2022.Community", n: 49, name: "Visual Studio 2022", pub: "Microsoft", apelidos: ["vs 2022", "vs2022"], category: "dev", desc: "IDE completa da Microsoft (Community)" },
    { id: "Microsoft.PowerShell", n: 50, name: "PowerShell 7", pub: "Microsoft", apelidos: ["pwsh"], category: "dev", desc: "Shell e linguagem de script multiplataforma" },
    { id: "Microsoft.PowerShell.Preview", n: 51, name: "PowerShell Preview", pub: "Microsoft", category: "dev", desc: "Versão de testes do PowerShell 7" },
    { id: "Microsoft.WSL", n: 52, name: "WSL", pub: "Microsoft", apelidos: ["linux"], category: "dev", desc: "Subsistema do Windows para Linux" },
    { id: "Insomnia.Insomnia", n: 53, name: "Insomnia", pub: "Kong", category: "dev", desc: "Testes de API REST e GraphQL" },
    { id: "mRemoteNG.mRemoteNG", n: 54, name: "mRemoteNG", pub: "mRemoteNG", category: "dev", desc: "Gerenciador de conexões RDP, SSH e VNC" },
    { id: "Google.Antigravity", n: 57, name: "Antigravity", pub: "Google", category: "dev", desc: "IDE com agentes de IA do Google" },
    { id: "OpenAI.Codex", n: 78, name: "Codex", pub: "OpenAI", category: "dev", desc: "Agente de programação da OpenAI no terminal" },

    // Comunicacao
    { id: "Discord.Discord", n: 58, name: "Discord", pub: "Discord", category: "comm", desc: "Chat de voz e texto" },
    { id: "Zoom.Zoom", n: 59, name: "Zoom Workplace", pub: "Zoom", category: "comm", desc: "Videoconferência" },
    { id: "SlackTechnologies.Slack", n: 60, name: "Slack", pub: "Slack Technologies", category: "comm", desc: "Chat corporativo" },
    { id: "Microsoft.Teams", n: 61, name: "Microsoft Teams", pub: "Microsoft", category: "comm", desc: "Chat e reuniões" },
    { id: "Telegram.TelegramDesktop", n: 62, name: "Telegram", pub: "Telegram", category: "comm", desc: "Mensageiro com grupos grandes, canais e arquivos na nuvem" },

    // Midia, criacao e jogos
    { id: "VideoLAN.VLC", n: 63, name: "VLC Media Player", pub: "VideoLAN", apelidos: ["vlc"], category: "media", desc: "Player de vídeo universal" },
    { id: "9NCBCSZSJRSB", n: 64, name: "Spotify", pub: "Spotify", category: "media", desc: "Streaming de música", source: "msstore" },
    { id: "OBSProject.OBSStudio", n: 65, name: "OBS Studio", pub: "OBS Project", apelidos: ["obs"], category: "media", desc: "Gravação e transmissão de vídeo" },
    { id: "HandBrake.HandBrake", n: 66, name: "HandBrake", pub: "The HandBrake Team", category: "media", desc: "Conversor de vídeo" },
    { id: "Audacity.Audacity", n: 67, name: "Audacity", pub: "Audacity", category: "media", desc: "Edição de áudio" },
    { id: "CodecGuide.K-LiteCodecPack.Standard", n: 68, name: "K-Lite Codec Pack", pub: "Codec Guide", apelidos: ["codec", "klite"], category: "media", desc: "Pacote de codecs de vídeo" },
    { id: "GIMP.GIMP", n: 69, name: "GIMP", pub: "The GIMP Team", category: "media", desc: "Edição de imagens" },
    { id: "dotPDN.PaintDotNet", n: 70, name: "Paint.NET", pub: "dotPDN", category: "media", desc: "Editor de imagens simples" },
    { id: "Inkscape.Inkscape", n: 71, name: "Inkscape", pub: "Inkscape", category: "media", desc: "Edição de vetores" },
    { id: "IrfanSkiljan.IrfanView", n: 72, name: "IrfanView", pub: "Irfan Skiljan", category: "media", desc: "Visualizador de imagens" },
    { id: "ShareX.ShareX", n: 73, name: "ShareX", pub: "ShareX Team", category: "media", desc: "Captura de tela e anotações" },
    { id: "Valve.Steam", n: 74, name: "Steam", pub: "Valve", category: "media", desc: "Loja e biblioteca de jogos da Valve" },
    { id: "EpicGames.EpicGamesLauncher", n: 75, name: "Epic Games Launcher", pub: "Epic Games", apelidos: ["epic"], category: "media", desc: "Loja de jogos da Epic, com jogos grátis toda semana" },

    // Receita Federal - declaracoes e escrituracoes oficiais (IDs com acento
    // sao os do repositorio do winget; o .exe e os scripts aceitam Unicode)
    { id: "ReceitaFederaldoBrasil.IRPF2026", n: 80, name: "IRPF 2026", pub: "Receita Federal", apelidos: ["imposto de renda", "ir 2026", "irpf"], category: "gov", desc: "Declaração do Imposto de Renda Pessoa Física" },
    // n 81 reservado para o Receitanet BX (ReceitaFederaldoBrasil.ReceitanetBX):
    // na VM o winget recusou o instalador (hash do manifesto 91D2BA9E..., o
    // arquivo servido pela Receita em 08/12/2026 e E23EF763...). Volta quando o
    // manifesto do winget-pkgs for corrigido.
    { id: "ReceitaFederaldoBrasil.SpedContábil", n: 82, name: "Sped Contábil (ECD)", pub: "Receita Federal", category: "gov", desc: "Escrituração Contábil Digital" },
    { id: "ReceitaFederaldoBrasil.SpedFiscalICMSIPI", n: 83, name: "Sped Fiscal (ICMS e IPI)", pub: "Receita Federal", category: "gov", desc: "Escrituração Fiscal Digital do ICMS e do IPI" },
    { id: "ReceitaFederaldoBrasil.EscrituraçãoDigitalEFD", n: 84, name: "EFD-Contribuições", pub: "Receita Federal", category: "gov", desc: "Escrituração do PIS/Pasep e da Cofins" },
    { id: "ReceitaFederaldoBrasil.EscrituraçãoDigitalECF", n: 85, name: "ECF", pub: "Receita Federal", category: "gov", desc: "Escrituração Contábil Fiscal do IRPJ e da CSLL" },
];

/**
 * Pacotes do catalogo completo do winget que duplicam um app da lista testada
 * ou que sabemos que falham ao lado dele. Nao some nada do indice: a busca
 * mostra "Use a versao testada" com o caminho para o curado, e a pagina
 * /winget/<id>/ avisa e linka a /apps/<slug>/. So entra aqui quem tem curado
 * equivalente (mesmo programa, mesmo canal): Beta, Dev, ESR, versao maior
 * diferente ou outro produto do mesmo fabricante NAO entram.
 * Campos: pacote (ID do winget), testado (ID em APPS), motivo (frase curta,
 * sem ponto final) e idiomas (true: vale tambem para <pacote>.<idioma>, ex.
 * Mozilla.Firefox.es-AR). Chave "pacote", nao "id": os testes e o gerador
 * de icones leem `id: "..."` do arquivo inteiro como lista testada.
 * Levantado em 26/12/2026 no indice real do winget (source2.msix).
 */
const CONHECIDOS = [
    { pacote: "Spotify.Spotify", testado: "9NCBCSZSJRSB", motivo: "Este pacote recusa instalar como administrador, e o instalador do WinGet Toolkit roda como administrador" },
    { pacote: "Google.Chrome.EXE", testado: "Google.Chrome", motivo: "É o mesmo Chrome, com outro tipo de instalador" },
    { pacote: "Mozilla.Firefox", testado: "Mozilla.Firefox.pt-BR", motivo: "É o mesmo Firefox em outro idioma; o testado vem em português", idiomas: true },
    { pacote: "Adobe.Acrobat.Reader.32-bit", testado: "Adobe.Acrobat.Reader.64-bit", motivo: "É a versão de 32 bits; a testada é a de 64 bits" },
    { pacote: "Foxit.FoxitReader.Inno", testado: "Foxit.FoxitReader", motivo: "É o mesmo leitor, com outro tipo de instalador" },
    { pacote: "GIMP.GIMP.3", testado: "GIMP.GIMP", motivo: "É o mesmo GIMP 3 da lista testada, em outro pacote" },
    { pacote: "GIMP.GIMP.2", testado: "GIMP.GIMP", motivo: "É a versão antiga (GIMP 2); a testada é a atual" },
    { pacote: "Microsoft.Teams.Classic", testado: "Microsoft.Teams", motivo: "É o Teams antigo, que a Microsoft descontinuou" },
    { pacote: "Microsoft.Teams.Free", testado: "Microsoft.Teams", motivo: "É outro pacote do Teams; o testado serve para conta de trabalho e pessoal" },
    { pacote: "Zoom.Zoom.EXE", testado: "Zoom.Zoom", motivo: "É o mesmo Zoom, com outro tipo de instalador" },
    { pacote: "Discord.Discord.x86", testado: "Discord.Discord", motivo: "É a versão de 32 bits; a testada é a de 64 bits" },
];

// Sufixo de idioma do winget: "ko", "es-AR", "ca-valencia" (minusculo no
// comeco; "ESR", "CLI" e "Beta" nao sao idioma).
const SUFIXO_IDIOMA = /^[a-z]{2,3}(-[A-Za-z]{2,})?$/;

// { testado: <app curado>, motivo } para um pacote conhecido; null se nao e.
function conhecidoDe(id) {
    const alvo = String(id || "").toLowerCase();
    if (APPS.some((a) => a.id.toLowerCase() === alvo)) return null;
    for (const c of CONHECIDOS) {
        const base = c.pacote.toLowerCase();
        const casa = alvo === base || (c.idiomas && alvo.startsWith(base + ".") &&
            SUFIXO_IDIOMA.test(String(id).slice(base.length + 1)));
        if (!casa) continue;
        const testado = APPS.find((a) => a.id === c.testado);
        return testado ? { testado, motivo: c.motivo } : null;
    }
    return null;
}

/**
 * Pacotes prontos ("packs") exibidos em destaque na home.
 *
 * Cada pack e uma selecao curada: um clique marca todos os apps dele de uma vez.
 * O campo `apps` guarda Package Identifiers que PRECISAM existir em APPS -- a
 * validacao do CI falha o deploy se algum id nao existir, para nao publicar um
 * pack que seleciona nada.
 */
const PACKS = [
    // Ordem = ordem na home: o basico e Jogos primeiro (o que mais se procura
    // depois de formatar), perfis de pessoa e depois os de area. So apps ja
    // testados na VM; o pacote novo usa slug novo e nao muda os publicados.
    {
        key: "windows-essentials",
        slug: "essencial-do-windows",
        label: "Essencial do Windows",
        sinonimos: ["basico", "essencial", "pc novo", "formatar", "formatei"],
        desc: "O que quase todo PC novo precisa: navegador, WhatsApp, compactador em português, PDF, vídeo, Office, Java, música, acesso remoto e IA.",
        icon: "star",
        apps: [
            "Google.Chrome",
            "9NKSQGP7F2NH",
            "RARLab.WinRAR",
            "Adobe.Acrobat.Reader.64-bit",
            "VideoLAN.VLC",
            "Microsoft.Office",
            "Oracle.JavaRuntimeEnvironment",
            "9NCBCSZSJRSB",
            "AnyDesk.AnyDesk",
            "TeamViewer.TeamViewer",
            "Anthropic.Claude",
            "OpenAI.ChatGPT",
        ],
    },
    {
        key: "gaming",
        slug: "jogos",
        label: "Jogos",
        sinonimos: ["jogos", "jogo", "games", "game", "gamer", "steam"],
        desc: "Lojas de jogos, Discord para conversar e OBS para gravar ou transmitir.",
        icon: "film",
        apps: [
            "Valve.Steam",
            "EpicGames.EpicGamesLauncher",
            "Discord.Discord",
            "OBSProject.OBSStudio",
            "9NCBCSZSJRSB",
        ],
    },
    {
        key: "work",
        slug: "trabalho-e-escritorio",
        label: "Trabalho e escritório",
        sinonimos: ["trabalho", "escritorio", "empresa"],
        desc: "Office, reuniões, PDF, arquivos na nuvem, senhas e suporte remoto para quem trabalha no PC.",
        icon: "doc",
        apps: [
            "Microsoft.Office",
            "Microsoft.Teams",
            "Zoom.Zoom",
            "Adobe.Acrobat.Reader.64-bit",
            "Google.GoogleDrive",
            "Bitwarden.Bitwarden",
            "AnyDesk.AnyDesk",
            "Foxit.FoxitReader",
        ],
    },
    {
        key: "family",
        slug: "pc-da-familia",
        label: "PC da família",
        sinonimos: ["familia", "casa", "mae", "pai", "avo", "pc de casa"],
        desc: "Para o PC de casa: navegador, WhatsApp, vídeo, PDF, música, videochamada e acesso remoto para quem dá suporte à família.",
        icon: "home",
        apps: [
            "Google.Chrome",
            "9NKSQGP7F2NH",
            "VideoLAN.VLC",
            "Adobe.Acrobat.Reader.64-bit",
            "7zip.7zip",
            "9NCBCSZSJRSB",
            "Zoom.Zoom",
            "AnyDesk.AnyDesk",
            "Malwarebytes.Malwarebytes",
        ],
    },
    {
        key: "student",
        slug: "estudante",
        label: "Estudante",
        sinonimos: ["estudante", "escola", "faculdade", "estudo", "estudar", "aluno", "universidade"],
        desc: "Para estudar: Office, PDF, arquivos na nuvem, aulas online, anotações e música.",
        icon: "doc",
        apps: [
            "Google.Chrome",
            "Microsoft.Office",
            "Adobe.Acrobat.Reader.64-bit",
            "Google.GoogleDrive",
            "Zoom.Zoom",
            "Microsoft.Teams",
            "Obsidian.Obsidian",
            "Discord.Discord",
            "9NCBCSZSJRSB",
        ],
    },
    {
        key: "it-admin",
        slug: "essencial-de-ti",
        label: "Essencial de TI",
        sinonimos: ["ti", "suporte", "administrador", "admin", "rede", "sysadmin"],
        desc: "Suporte e manutenção: acesso remoto, SSH, saúde do disco, pendrive de boot, Java livre e Visual Studio.",
        icon: "tool",
        apps: [
            "AnyDesk.AnyDesk",
            "PuTTY.PuTTY",
            "mRemoteNG.mRemoteNG",
            "Microsoft.PowerShell",
            "CrystalDewWorld.CrystalDiskInfo",
            "JAMSoftware.TreeSize.Free",
            "Rufus.Rufus",
            "voidtools.Everything",
            "Notepad++.Notepad++",
            "EclipseAdoptium.Temurin.8.JRE",
            "TeamViewer.TeamViewer",
            "Microsoft.VisualStudio.2022.Community",
            "Microsoft.VisualStudioCode",
        ],
    },
    {
        key: "client-format",
        slug: "formatacao-de-cliente",
        label: "Formatação de cliente",
        sinonimos: ["tecnico", "cliente", "formatacao", "formatar", "assistencia"],
        desc: "O kit que o técnico instala depois de formatar o PC do cliente, com Java livre para uso comercial e acesso remoto para o suporte.",
        icon: "tool",
        apps: [
            "Google.Chrome",
            "9NKSQGP7F2NH",
            "RARLab.WinRAR",
            "Adobe.Acrobat.Reader.64-bit",
            "VideoLAN.VLC",
            "CodecGuide.K-LiteCodecPack.Standard",
            "EclipseAdoptium.Temurin.8.JRE",
            "AnyDesk.AnyDesk",
            "CrystalDewWorld.CrystalDiskInfo",
        ],
    },
    {
        key: "dev-essentials",
        slug: "essencial-de-dev",
        label: "Essencial de Dev",
        sinonimos: ["dev", "programacao", "programar", "desenvolvedor", "desenvolvimento"],
        desc: "Editor, Git, Node.js, Python, terminal e Docker para começar a programar.",
        icon: "code",
        apps: [
            "Microsoft.VisualStudioCode",
            "Git.Git",
            "OpenJS.NodeJS.LTS",
            "Python.Python.3.12",
            "Microsoft.WindowsTerminal",
            "Microsoft.PowerShell",
            "Docker.DockerDesktop",
            "Postman.Postman",
        ],
    },
    {
        key: "ia-essentials",
        slug: "essencial-de-ia",
        label: "Essencial de IA",
        sinonimos: ["ia", "inteligencia artificial", "ai", "chatbot"],
        desc: "Assistentes de IA e editores com agentes para programar.",
        icon: "chat",
        apps: ["Anthropic.Claude", "OpenAI.ChatGPT", "OpenAI.Codex", "Google.Antigravity", "Microsoft.VisualStudioCode"],
    },
    {
        key: "receita-federal",
        slug: "receita-federal",
        label: "Receita Federal",
        sinonimos: ["receita", "imposto", "irpf", "contador", "contabilidade"],
        desc: "Imposto de Renda e os programas do SPED para quem faz contabilidade.",
        icon: "doc",
        apps: [
            "ReceitaFederaldoBrasil.IRPF2026",
            "ReceitaFederaldoBrasil.SpedContábil",
            "ReceitaFederaldoBrasil.SpedFiscalICMSIPI",
            "ReceitaFederaldoBrasil.EscrituraçãoDigitalEFD",
            "ReceitaFederaldoBrasil.EscrituraçãoDigitalECF",
        ],
    },
    {
        key: "media-creator",
        slug: "midia-e-criacao",
        label: "Mídia & Criação",
        sinonimos: ["criacao", "edicao", "editar", "design", "video", "audio", "criador"],
        desc: "Edição de imagem, vetores e áudio, e gravação de tela.",
        icon: "film",
        apps: [
            "GIMP.GIMP",
            "Inkscape.Inkscape",
            "Audacity.Audacity",
            "OBSProject.OBSStudio",
            "ShareX.ShareX",
        ],
    },
];

/**
 * Aba "Essencial": vitrine do basico para qualquer PC. Os apps continuam na
 * categoria real deles (o Chrome tambem aparece em Navegadores); a busca e
 * "Todos" mostram cada app uma vez so.
 */
const ESSENCIAIS = [
    "Google.Chrome",
    "Microsoft.Office",
    "9NKSQGP7F2NH",
    "RARLab.WinRAR",
    "7zip.7zip",
    "Adobe.Acrobat.Reader.64-bit",
    "VideoLAN.VLC",
    "Oracle.JavaRuntimeEnvironment",
    "Microsoft.VisualStudioCode",
    "Git.Git",
    "Anthropic.Claude",
    "OpenAI.ChatGPT",
    "OpenAI.Codex",
];

// Apps de uma aba de categoria, na ordem em que aparecem.
function appsDaCategoria(chave) {
    if (chave === "all") return APPS.slice();
    if (chave === "essential") return ESSENCIAIS.map((id) => APPS.find((a) => a.id === id)).filter(Boolean);
    return APPS.filter((a) => a.category === chave);
}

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
    "AnyDesk.AnyDesk",
    "TeamViewer.TeamViewer",
];

/**
 * Enderecos e titulos das paginas. Ficam aqui, junto do catalogo, porque o
 * site (app.js) e o build (scripts/paginas.js) precisam gerar exatamente os
 * mesmos: a pagina estatica e a navegacao dentro do site apontam para a mesma URL.
 */
// "Google Chrome" -> "google-chrome"; "Microsoft 365 (Office)" -> "microsoft-365-office".
// Trocar o nome de um app muda o endereco da pagina dele: o teste de slugs
// avisa se dois apps colidirem.
function slugDoApp(app) {
    return app.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/\+/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

const SUFIXO_TITULO = " | WinGet Toolkit";

function enderecoDe(tipo, item) {
    if (tipo === "app") return `/apps/${slugDoApp(item)}/`;
    if (tipo === "pacote") return `/pacotes/${item.slug}/`;
    if (tipo === "pacotes") return "/pacotes/";
    if (tipo === "categoria") return `/categorias/${item.slug}/`;
    return "/";
}

// O Google corta o titulo perto de 60 caracteres: a marca so entra se couber
// (o nome do site ja aparece no resultado). Paginas de programa: paginas.js.
const TITULO_MAX = 60;
function comMarca(t) {
    return t.length + SUFIXO_TITULO.length <= TITULO_MAX ? t + SUFIXO_TITULO : t;
}

function tituloDe(tipo, item) {
    if (tipo === "app") return comMarca(`Instalar ${item.name} no Windows pelo winget`);
    if (tipo === "pacote") return comMarca(`Pacote ${item.label}: ${item.apps.length} programas de uma vez`);
    if (tipo === "pacotes") return comMarca("Pacotes prontos de programas para o Windows");
    if (tipo === "categoria") {
        return comMarca(item.key === "all"
            ? "Todos os programas para instalar no Windows"
            : `${item.label}: programas para instalar no Windows`);
    }
    return "WinGet Toolkit: instale vários programas de uma vez no Windows";
}

// --- Opcoes por programa, versao e importacao de lista -------------------------
// Funcoes puras (sem DOM): o app.js as usa e os testes as carregam direto.
// Tudo que vem de fora (campo digitado, localStorage, link ?s=, arquivo
// importado) passa por aqui antes de virar argumento de winget.

// Versao do pacote (--version): so [0-9A-Za-z._+-], ate 40, comecando por
// letra ou numero (um valor iniciado por "-" viraria outra opcao do winget).
const VERSAO_PACOTE = /^[0-9A-Za-z][0-9A-Za-z._+-]{0,39}$/;

function versaoValida(v) {
    return typeof v === "string" && VERSAO_PACOTE.test(v);
}

// Pasta de instalacao (--location): caminho absoluto de disco (C:\Pasta\Sub),
// sem UNC, sem "..", sem nome reservado do Windows. So letras, numeros, espaco
// e _ . - ( ) +. Fora: aspas, % ^ & | < > ` $ e tudo que o cmd ou o PowerShell
// interpretam. Devolve o caminho normalizado (sem "\" final) ou "" se invalido.
const LOCAL_SEGMENTO = /^[\p{L}\p{N}_()+-]([\p{L}\p{N} _.()+-]*[\p{L}\p{N}_()+-])?$/u;
const LOCAL_RESERVADO = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

function normalizarLocal(texto) {
    if (typeof texto !== "string") return "";
    let t = texto.trim();
    if (t.length > 3) t = t.replace(/\\+$/, "");
    if (t.length > 200 || !/^[A-Za-z]:\\/.test(t) || t.length <= 3) return "";
    const segmentos = t.slice(3).split("\\");
    for (const s of segmentos) {
        if (!LOCAL_SEGMENTO.test(s) || s === "." || s === ".." || LOCAL_RESERVADO.test(s)) return "";
    }
    return t;
}

const ESCOPOS_PACOTE = ["user", "machine"];

// Opcoes de um programa: { escopo: ""|"user"|"machine", local, forcar,
// interativo, versao }. Campo invalido some (nunca vira argumento).
function normalizarOpcoes(o) {
    const r = { escopo: "", local: "", forcar: false, interativo: false, versao: "" };
    if (!o || typeof o !== "object") return r;
    if (ESCOPOS_PACOTE.includes(o.escopo)) r.escopo = o.escopo;
    r.local = normalizarLocal(o.local);
    r.forcar = o.forcar === true;
    r.interativo = o.interativo === true;
    r.versao = versaoValida(o.versao) ? o.versao : "";
    return r;
}

function opcoesVazias(o) {
    const n = normalizarOpcoes(o);
    return !n.escopo && !n.local && !n.forcar && !n.interativo && !n.versao;
}

// Link ?s=...&o=<opcoes>: uma entrada por programa da lista testada, separadas
// por "|"; campos por ";": <n>;<letras>;<versao>;<pasta>. Letras: u (so este
// usuario), m (todos), f (forcar), i (interativo). Versao e pasta nunca tem "|"
// nem ";" (validados acima). Links sem "o" (os antigos) seguem valendo.
const MAX_OPCOES_LINK = 400;
const MAX_TEXTO_OPCOES_LINK = 24000;

function codificarOpcoes(pares) {
    return pares.map(([n, o]) => [n, normalizarOpcoes(o)])
        .filter(([n, o]) => Number.isInteger(n) && !opcoesVazias(o))
        .map(([n, o]) => [n, (o.escopo === "user" ? "u" : o.escopo === "machine" ? "m" : "") +
            (o.forcar ? "f" : "") + (o.interativo ? "i" : ""), o.versao, o.local].join(";"))
        .join("|");
}

// -> Map n -> opcoes (ja validadas). Entrada ruim e ignorada, nao derruba o link.
function decodificarOpcoes(texto) {
    const mapa = new Map();
    if (typeof texto !== "string" || texto.length > MAX_TEXTO_OPCOES_LINK) return mapa;
    texto.split("|").slice(0, MAX_OPCOES_LINK).forEach((entrada) => {
        const [n, letras = "", versao = "", ...resto] = entrada.split(";");
        const num = /^[0-9]{1,4}$/.test(n) ? Number(n) : 0;
        if (!num) return;
        const o = normalizarOpcoes({
            escopo: letras.includes("u") ? "user" : letras.includes("m") ? "machine" : "",
            forcar: letras.includes("f"),
            interativo: letras.includes("i"),
            versao,
            local: resto.join(";"),
        });
        if (!opcoesVazias(o)) mapa.set(num, o);
    });
    return mapa;
}

// Argumentos do winget que as opcoes acrescentam (modo Instalar). "interativo"
// tira --silent e --disable-interactivity so deste programa.
function argsDasOpcoes(o) {
    const n = normalizarOpcoes(o);
    const a = [];
    if (n.versao) a.push("--version", n.versao);
    if (n.escopo) a.push("--scope", n.escopo);
    if (n.local) a.push("--location", n.local);
    if (n.forcar) a.push("--force");
    if (n.interativo) a.push("--interactive");
    return a;
}

// --- Importar lista -----------------------------------------------------------
const MAX_IMPORTAR_BYTES = 2 * 1024 * 1024;
const MAX_IMPORTAR_ITENS = 2000;

// Texto de arquivo (bytes): UTF-8 com ou sem BOM, ou UTF-16 (o PowerShell
// antigo grava assim).
function textoDeBytes(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b.subarray(2));
    if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b.subarray(2));
    return new TextDecoder("utf-8").decode(b).replace(/^\ufeff/, "");
}

// Le o .json do "winget export" (Sources[].Packages[].PackageIdentifier e,
// opcionalmente, Version) ou IDs soltos (um por linha, ou separados por espaco,
// virgula ou ponto e virgula). -> { itens: [{ id, versao }], erro }. Nada aqui
// confere o ID no catalogo: quem chama decide o que aceita.
function lerImportacao(texto) {
    const t = String(texto == null ? "" : texto).replace(/^\ufeff/, "");
    if (t.length > MAX_IMPORTAR_BYTES) return { itens: [], erro: "O arquivo é grande demais (máximo 2 MB)." };
    const itens = [];
    if (/^\s*[{[]/.test(t)) {
        let json;
        try { json = JSON.parse(t); } catch { return { itens: [], erro: "O arquivo não é um JSON válido do winget export." }; }
        const fontes = Array.isArray(json && json.Sources) ? json.Sources : null;
        if (!fontes) return { itens: [], erro: "Este JSON não tem a lista Sources do winget export." };
        for (const f of fontes) {
            for (const p of (f && Array.isArray(f.Packages) ? f.Packages : [])) {
                if (!p || typeof p.PackageIdentifier !== "string") continue;
                itens.push({ id: p.PackageIdentifier, versao: typeof p.Version === "string" ? p.Version : "" });
                if (itens.length > MAX_IMPORTAR_ITENS) return { itens: [], erro: `Programas demais (máximo ${MAX_IMPORTAR_ITENS}).` };
            }
        }
    } else {
        for (const id of t.split(/[\s,;]+/)) {
            if (!id) continue;
            itens.push({ id, versao: "" });
            if (itens.length > MAX_IMPORTAR_ITENS) return { itens: [], erro: `Programas demais (máximo ${MAX_IMPORTAR_ITENS}).` };
        }
    }
    return { itens, erro: "" };
}
