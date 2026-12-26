# Simulacao do agendamento semanal (C13) fora do Windows, usada por
# tests/toolkit.test.js quando ha pwsh. Recebe a pasta com s.ps1 (script gerado no
# modo Atualizar + agendar). Tira do script o bloco "# Agendamento semanal" e roda
# com icacls, Get-Acl e os cmdlets de tarefa agendada FALSOS, %ProgramData% e
# %LOCALAPPDATA% dentro da pasta de teste. Cada cenario devolve o que aconteceu,
# em JSON. NAO prova a ACL real do NTFS: isso so na VM 103 (entregas/x4.md).
param([string]$Dir)
$ErrorActionPreference = 'Stop'
$t = [IO.File]::ReadAllText((Join-Path $Dir 's.ps1'))
$ini = $t.IndexOf('    # Agendamento semanal')
$fim = $t.IndexOf('Write-Host "`n==================== Resumo')
$bloco = $t.Substring($ini, $fim - $ini)
$tok = $null; $err = $null
[void][System.Management.Automation.Language.Parser]::ParseInput($bloco, [ref]$tok, [ref]$err)
# Fora do Windows nao ha WindowsIdentity: o usuario da tarefa vira texto fixo.
$bloco = $bloco.Replace('[Security.Principal.WindowsIdentity]::GetCurrent().Name', "'PC\adm'")

$BA = 'S-1-5-32-544'; $SY = 'S-1-5-18'; $BU = 'S-1-5-32-545'; $EU = 'S-1-5-21-1-2-3-1001'
function Regra($sid, $direitos) { [PSCustomObject]@{ AccessControlType = 'Allow'; IdentityReference = [PSCustomObject]@{ Value = $sid }; FileSystemRights = $direitos } }
# ACL que uma pasta nova em %ProgramData% herda: Usuarios criam arquivos, CREATOR OWNER tudo.
function AclHerdada { @{ Dono = $EU; Regras = @((Regra $BA 0x1F01FF), (Regra $SY 0x1F01FF), (Regra $BU 0x1200A9), (Regra $BU 0x116), (Regra 'S-1-3-0' 0x10000000)) } }
function AclProtegida { @{ Dono = $BA; Regras = @((Regra $BA 0x1F01FF), (Regra $SY 0x1F01FF), (Regra $BU 0x1200A9)) } }

function Rodar($nome, [scriptblock]$preparar, [scriptblock]$icaclsExtra) {
    $raiz = Join-Path $Dir $nome
    New-Item -ItemType Directory -Force (Join-Path $raiz 'ProgramData'), (Join-Path $raiz 'Local'), (Join-Path $raiz 'Win') | Out-Null
    $env:ProgramData = Join-Path $raiz 'ProgramData'; $env:LOCALAPPDATA = Join-Path $raiz 'Local'; $env:SystemRoot = Join-Path $raiz 'Win'
    $global:acls = @{}; $global:chamadas = @(); $global:tarefa = $null; $global:extra = $icaclsExtra
    $pasta = Join-Path $env:ProgramData 'WinGetToolkit'
    if ($preparar) { & $preparar $pasta }
    function global:Get-Acl([string]$LiteralPath) {
        $a = $global:acls[$LiteralPath]; if (-not $a) { $a = AclHerdada; $global:acls[$LiteralPath] = $a }
        $o = [PSCustomObject]@{ Dono = $a.Dono; Regras = $a.Regras }
        $o | Add-Member ScriptMethod GetOwner { param($tipo) [PSCustomObject]@{ Value = $this.Dono } }
        $o | Add-Member ScriptMethod GetAccessRules { param($a1, $a2, $tipo) $this.Regras }
        $o
    }
    function global:icacls.exe {
        $p = $args[0]
        $global:chamadas += [PSCustomObject]@{ Args = ($args -join ' '); RotinaJaExistia = (Test-Path (Join-Path $p 'atualizar.ps1')) }
        if (-not $global:acls[$p]) { $global:acls[$p] = AclHerdada }
        if ($args -contains '/setowner') { $global:acls[$p].Dono = $BA }
        if ($args -contains '/inheritance:r') {
            if ($global:extra) { & $global:extra $p } else { $global:acls[$p].Regras = (AclProtegida).Regras }
        }
        $global:LASTEXITCODE = 0
    }
    function global:New-ScheduledTaskAction($Execute, $Argument) { [PSCustomObject]@{ Execute = $Execute; Argument = $Argument } }
    function global:New-ScheduledTaskTrigger { 'gatilho' }
    function global:New-ScheduledTaskSettingsSet { 'opcoes' }
    function global:New-ScheduledTaskPrincipal { 'quem' }
    function global:Register-ScheduledTask($TaskName, $Action) { $global:tarefa = [PSCustomObject]@{ Nome = $TaskName; Execute = $Action.Execute; Argument = $Action.Argument } }
    $resultado = @()
    $saida = & ([scriptblock]::Create($bloco + "`n" + '$resultado'))
    [PSCustomObject]@{
        cenario    = $nome
        resultado  = @($saida | ForEach-Object { [PSCustomObject]@{ Ok = $_.Ok; Msg = $_.Msg } })
        rotina     = (Test-Path (Join-Path $pasta 'atualizar.ps1'))
        rotinaLog  = if (Test-Path (Join-Path $pasta 'atualizar.ps1')) { ([IO.File]::ReadAllText((Join-Path $pasta 'atualizar.ps1')) -split "`n")[0].Trim() } else { '' }
        icacls     = @($global:chamadas | ForEach-Object { $_.Args -replace [regex]::Escape($raiz), '<raiz>' })
        icaclsAntesDaRotina = (@($global:chamadas | Select-Object -First 2 | Where-Object { $_.RotinaJaExistia }).Count -eq 0)
        tarefa     = if ($global:tarefa) { [PSCustomObject]@{ Nome = $global:tarefa.Nome; Execute = $global:tarefa.Execute -replace [regex]::Escape($raiz), '<raiz>'; Argument = $global:tarefa.Argument -replace [regex]::Escape($raiz), '<raiz>' } } else { $null }
        antigaRotina = (Test-Path (Join-Path $env:LOCALAPPDATA 'WinGetToolkit\atualizar.ps1'))
        antigoLog  = (Test-Path (Join-Path $env:LOCALAPPDATA 'WinGetToolkit\atualizacao.log'))
        deLado     = @(Get-ChildItem $env:ProgramData -Force | Where-Object { $_.Name -like 'WinGetToolkit.antiga-*' } | ForEach-Object { @(Get-ChildItem $_.FullName -Force | ForEach-Object { $_.Name }) -join ',' })
        alvoIntacto = (Test-Path (Join-Path $raiz 'alvo\importante.txt'))
        conteudoNovo = @(Get-ChildItem $pasta -Force -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })
    }
}

$cenarios = @(
    # 1. quem ja tinha a tarefa antiga: rotina e log em %LOCALAPPDATA%
    Rodar 'migracao' {
        param($pasta)
        New-Item -ItemType Directory -Force (Join-Path $env:LOCALAPPDATA 'WinGetToolkit') | Out-Null
        Set-Content (Join-Path $env:LOCALAPPDATA 'WinGetToolkit\atualizar.ps1') 'antiga'
        Set-Content (Join-Path $env:LOCALAPPDATA 'WinGetToolkit\atualizacao.log') 'log antigo'
    } $null
    # 2. pasta plantada antes por outro usuario, com um arquivo dentro
    Rodar 'plantada' {
        param($pasta)
        New-Item -ItemType Directory -Force $pasta | Out-Null
        Set-Content (Join-Path $pasta 'atualizacao.log') 'plantado'
    } $null
    # 3. juncao/link no lugar da pasta, apontando para outro lugar
    Rodar 'link' {
        param($pasta)
        $alvo = Join-Path (Split-Path $env:ProgramData) 'alvo'
        New-Item -ItemType Directory -Force $alvo | Out-Null
        Set-Content (Join-Path $alvo 'importante.txt') 'nao apagar'
        New-Item -ItemType SymbolicLink -Path $pasta -Target $alvo | Out-Null
    } $null
    # 4. pasta ja protegida (segunda execucao): fica, e a rotina e trocada
    Rodar 'protegida' {
        param($pasta)
        New-Item -ItemType Directory -Force $pasta | Out-Null
        Set-Content (Join-Path $pasta 'atualizar.ps1') 'rotina velha'
        Set-Content (Join-Path $pasta 'atualizacao.log') 'log bom'
        $global:acls[$pasta] = AclProtegida
    } $null
    # 5. alguem cria arquivo na pasta nova antes do icacls terminar: aborta
    Rodar 'corrida' $null { param($p) $global:acls[$p].Regras = (AclProtegida).Regras; Set-Content (Join-Path $p 'atualizacao.log') 'corrida' }
    # 6. icacls "funcionou" mas a ACL continua com escrita de Usuarios: aborta
    Rodar 'acl-errada' $null { param($p) }
)
[PSCustomObject]@{ erros = $err.Count; cenarios = $cenarios } | ConvertTo-Json -Depth 5 -Compress
