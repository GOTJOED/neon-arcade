# NEON//ARCADE - one-time portable Node.js download.
# Run on any PC WITH internet. Afterwards the folder runs fully offline anywhere.
param([switch]$All)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$V    = 'v22.22.2'
$Base = "https://nodejs.org/dist/$V"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RT   = Join-Path $Root 'runtime'
$Tmp  = Join-Path $env:TEMP 'neon-arcade-rt'
New-Item -ItemType Directory -Force $Tmp | Out-Null

Write-Host "NEON//ARCADE runtime fetch (Node $V)"
Write-Host "  fetching checksums ..."
$sumFile = Join-Path $Tmp 'SHASUMS256.txt'
Invoke-WebRequest "$Base/SHASUMS256.txt" -OutFile $sumFile -UseBasicParsing
$Sums = @{}
Get-Content $sumFile | ForEach-Object { $p = $_ -split '\s+'; if ($p.Count -ge 2) { $Sums[$p[1]] = $p[0].ToLower() } }

function Fetch($file) {
  $out = Join-Path $Tmp $file
  Write-Host "  downloading $file ..."
  Invoke-WebRequest "$Base/$file" -OutFile $out -UseBasicParsing
  $h = (Get-FileHash $out -Algorithm SHA256).Hash.ToLower()
  if ($h -ne $Sums[$file]) { throw "Checksum mismatch for $file" }
  Write-Host "    checksum OK"
  return $out
}

function Get-Win($arch) {
  $name = "node-$V-win-$arch"; $dest = Join-Path $RT "win-$arch"
  if (Test-Path "$dest\node.exe") { Write-Host "  win-$arch already present"; return }
  $zip = Fetch "$name.zip"
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $z = [IO.Compression.ZipFile]::OpenRead($zip)
  try {
    $e = $z.Entries | Where-Object { $_.FullName -eq "$name/node.exe" }
    New-Item -ItemType Directory -Force $dest | Out-Null
    [IO.Compression.ZipFileExtensions]::ExtractToFile($e, "$dest\node.exe", $true)
  } finally { $z.Dispose() }
  Write-Host "    -> runtime\win-$arch\node.exe"
}

function Get-Nix($plat) {
  $name = "node-$V-$plat"; $dest = Join-Path $RT $plat
  if (Test-Path "$dest\node") { Write-Host "  $plat already present"; return }
  if (-not (Get-Command tar -ErrorAction SilentlyContinue)) { Write-Host "  (skipping $plat - tar.exe needs Windows 10 1803+)"; return }
  $tgz = Fetch "$name.tar.gz"
  tar -xzf $tgz -C $Tmp "$name/bin/node"
  New-Item -ItemType Directory -Force $dest | Out-Null
  Move-Item -Force (Join-Path $Tmp "$name\bin\node") (Join-Path $dest 'node')
  Write-Host "    -> runtime\$plat\node"
}

Get-Win 'x64'
if (-not $All) {
  $a = Read-Host "Also add Linux, macOS and Windows-ARM runtimes so the folder runs on any OS? (y/N)"
  $All = $a -match '^[yY]'
}
if ($All) {
  Get-Win 'arm64'
  'linux-x64','linux-arm64','darwin-x64','darwin-arm64' | ForEach-Object { Get-Nix $_ }
}
Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue
Write-Host ""
Write-Host "Done. Copy this whole folder to any offline PC and run start.bat / start.sh."
