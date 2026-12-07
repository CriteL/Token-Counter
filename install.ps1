$ErrorActionPreference = 'Stop'

$node = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue
if (-not $node) {
    throw 'Install Node.js 24 LTS, then reopen PowerShell and run this script again.'
}
& $node.Source -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if ($LASTEXITCODE -ne 0) {
    throw 'Token Counter on Windows requires Node.js 24 or later.'
}

if ($env:TOKEN_USAGE_CODEX_CLI) {
    $codex = (Resolve-Path -LiteralPath $env:TOKEN_USAGE_CODEX_CLI).Path
} else {
    $command = Get-Command -Name codex.exe, codex.cmd -CommandType Application -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if (-not $command) {
        throw 'Install the Codex CLI on Windows or set TOKEN_USAGE_CODEX_CLI to its executable path.'
    }
    $codex = $command.Source
}

$manifest = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'plugins/codex-token-usage/mcp.json') | ConvertFrom-Json
if ($manifest.mcpServers.token_usage.command -ne 'node.exe') {
    throw 'Use the Windows release ZIP or build it from source before running install.ps1.'
}

& $codex plugin marketplace add $PSScriptRoot
if ($LASTEXITCODE -ne 0) {
    throw 'Failed to register the Token Counter marketplace.'
}
& $codex plugin add 'codex-token-usage@token-usage-local'
if ($LASTEXITCODE -ne 0) {
    throw 'Failed to install Token Counter.'
}
