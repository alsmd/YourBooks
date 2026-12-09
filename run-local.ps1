[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $dotnet = (Get-Command dotnet.exe -ErrorAction SilentlyContinue).Source
    if ($dotnet) {
        $version = & $dotnet --version 2>$null
        if ($LASTEXITCODE -ne 0 -or $version -notmatch '^11\.') {
            $dotnet = $null
        }
    }

    if (-not $dotnet) {
        $dotnet = Join-Path $env:LOCALAPPDATA 'Microsoft\dotnet\dotnet.exe'
        if (-not (Test-Path -LiteralPath $dotnet -PathType Leaf)) {
            throw 'Instale o SDK .NET 11.0.101 ou mais recente da linha 11.'
        }
    }

    & $dotnet run --project src/YourBooks.Api/YourBooks.Api.csproj --launch-profile YourBooks.Api
    if ($LASTEXITCODE -ne 0) {
        throw "A API terminou com código $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}
