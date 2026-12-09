[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$nodeInstall = Join-Path $env:LOCALAPPDATA 'Programs\YourBooksNode'
$portable = Get-ChildItem -LiteralPath $nodeInstall -Directory -Filter 'node-v24.*-win-x64' -ErrorAction SilentlyContinue |
    Sort-Object { [version]($_.Name -replace '^node-v([\d.]+)-win-x64$', '$1') } -Descending |
    Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'npm.cmd') } |
    Select-Object -First 1

if ($portable) { $env:Path = "$($portable.FullName);$env:Path" }
$npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
if (-not $npm) { throw 'Instale o Node.js 24.15 ou mais recente da linha 24.' }

Push-Location -LiteralPath $PSScriptRoot
try {
    if (-not (Test-Path -LiteralPath 'node_modules\.bin\ng.cmd')) {
        & $npm ci
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }

    & $npm start
    exit $LASTEXITCODE
}
finally { Pop-Location }
