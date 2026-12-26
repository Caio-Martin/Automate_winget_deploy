# Conferencia dos scripts gerados com nomes hostis (usada por tests/toolkit.test.js
# quando ha pwsh na maquina). Recebe a pasta com s.ps1 (script gerado no modo
# Atualizar + agendar). Confere o AST do script e da rotina agendada e EXECUTA so
# a lista $apps e a rotina, com winget e Anotar falsos. Devolve JSON.
param([string]$Dir)
$ErrorActionPreference = 'Stop'
$t = [IO.File]::ReadAllText((Join-Path $Dir 's.ps1'))
$tok = $null; $err = $null
$ast = [System.Management.Automation.Language.Parser]::ParseInput($t, [ref]$tok, [ref]$err)
$ass = $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.AssignmentStatementAst] -and $n.Left.Extent.Text -eq '$apps' }, $true) | Select-Object -First 1
$apps = & ([scriptblock]::Create($ass.Extent.Text + '; $apps'))

$m = [regex]::Match($t, "(?s)\`$conteudo = @'\r?\n(.*?)\r?\n'@")
$rotErr = $null
$rotAst = [System.Management.Automation.Language.Parser]::ParseInput($m.Groups[1].Value, [ref]$tok, [ref]$rotErr)
$linhas = $m.Groups[1].Value -split "`n" | Where-Object { $_ -notmatch '^\$log =|^function Anotar' }
$global:anotado = @()
function Anotar($x) { $global:anotado += [string]$x }
function winget { }
& ([scriptblock]::Create(($linhas -join "`n")))

$todos = @($ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.CommandAst] }, $true)) +
         @($rotAst.FindAll({ param($n) $n -is [System.Management.Automation.Language.CommandAst] }, $true))
$injetados = @($todos | Where-Object { $_.GetCommandName() -eq 'New-Item' -and $_.Extent.Text -match 'PWN_' })
[PSCustomObject]@{
    erros     = $err.Count + $rotErr.Count
    injetados = $injetados.Count
    nomes     = @($apps | ForEach-Object { $_.Nome })
    anotado   = @($global:anotado)
    criados   = @(Get-ChildItem $Dir -Filter 'PWN_*' | ForEach-Object { $_.Name })
} | ConvertTo-Json -Depth 3 -Compress
