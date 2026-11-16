# Build knowledge seed checker with cjc.
# Note: cjpm currently access-violates on this host; use cjc directly.
$ErrorActionPreference = "Stop"

$CangjieHome = if ($env:CANGJIE_HOME) { $env:CANGJIE_HOME } else { "D:\仓颉语言\Cangjie" }
$StdxRoot = if ($env:CANGJIE_STDX) {
    $env:CANGJIE_STDX
} else {
    "C:\Users\18244\.cangjie\stdx\cangjie-stdx-windows-x64-1.2.0-beta.02.1"
}
$StdxLib = Join-Path $StdxRoot "dynamic\stdx"
$RuntimeLib = Join-Path $CangjieHome "runtime\lib\windows_x86_64_cjnative"

$env:CANGJIE_HOME = $CangjieHome
$env:PATH = "$StdxLib;$RuntimeLib;$CangjieHome\bin;$CangjieHome\tools\bin;$env:PATH"

$Root = $PSScriptRoot
$OutDir = Join-Path $Root "target\bin"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$OutExe = Join-Path $OutDir "knowbound_knowledge.exe"

Push-Location $Root
try {
    & cjc -p src `
        --output-type=exe `
        -o $OutExe `
        --import-path $StdxLib `
        -L $StdxLib `
        -l stdx.encoding.json `
        -l stdx.serialization.serialization `
        -Woff unused
    if ($LASTEXITCODE -ne 0) {
        throw "cjc failed with exit $LASTEXITCODE"
    }
    Write-Host "built $OutExe"
    Write-Host "run example:"
    Write-Host "  `$env:PATH=`"$StdxLib;$RuntimeLib;`$env:PATH`""
    Write-Host "  & `"$OutExe`" check --seed-dir ..\..\data\course_seed"
} finally {
    Pop-Location
}
