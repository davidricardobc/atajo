# Baja Node dentro de la carpeta de Atajo cuando el computador no lo tiene. Lo usan el instalador y Atajo.cmd.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\node-portatil.ps1 [-Si] [-SinRuta]
#     -Si        no pregunta: la persona ya dijo que si
#     -SinRuta   no lo agrega a la ruta (PATH) del usuario: sirve solo al abrir con Atajo.cmd
#
# Viene de https://nodejs.org y no pide permisos de administrador. Antes de usarlo se compara con la huella que trae Atajo
# en scripts/node-portatil.txt: si no es igual, se borra. Con $env:ATAJO_NODE_DE lo toma de una carpeta, sin internet.
# Sale con 0 si hay un Node que sirve y con 1 si no.
#
# Este archivo es ASCII a proposito: ver scripts/instalar.ps1.
param([switch]$Si, [switch]$SinRuta)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path $PSScriptRoot
$suyo = Join-Path $raiz '.atajo\node'
$bajando = Join-Path $raiz '.atajo\node-bajando'
$sinNode = Join-Path $raiz '.atajo\sin-node.txt'
$ajustes = Join-Path $raiz '.claude\settings.local.json'
$ingles = $env:ATAJO_IDIOMA -eq 'en' -or (Test-Path -LiteralPath (Join-Path $raiz '.claude\skills\kickoff\SKILL.md'))
$a = [char]0xE1; $e = [char]0xE9; $i = [char]0xED; $o = [char]0xF3; $q = [char]0xBF

function Decir([string]$es, [string]$en, [string]$color = 'Gray') { Write-Host ('  ' + $(if ($ingles) { $en } else { $es })) -ForegroundColor $color }
function Sirve([string]$exe) {
    if (-not (Test-Path -LiteralPath $exe)) { return $false }
    try { return [int]([regex]::Match("$(& $exe --version)", '^v(\d+)').Groups[1].Value) -ge 18 } catch { return $false }
}

# Se busca en la ruta y no con Get-Command, que si no lo encuentra revisa todos los modulos de PowerShell y tarda segundos
$ya = @("$env:Path" -split ';' | Where-Object { $_.Trim() } | ForEach-Object { try { [System.IO.Path]::Combine($_.Trim().Trim('"'), 'node.exe') } catch { } } | Where-Object { [System.IO.File]::Exists($_) })[0]
# Sin Node, lo automatico queda apagado. Con uno, se prende
function Apagar {
    # Sin Node, lo automatico solo mostraria errores
    $modelo = Join-Path $raiz 'plantillas\sin-node.json'
    if ((Test-Path -LiteralPath $modelo) -and -not (Test-Path -LiteralPath $ajustes)) { New-Item -ItemType Directory -Force -Path (Split-Path $ajustes) | Out-Null; Copy-Item -LiteralPath $modelo -Destination $ajustes }
}
function Prender([string]$exe) { try { & $exe (Join-Path $PSScriptRoot 'lib\prender.mjs') } catch { } }
foreach ($x in @($ya, (Join-Path $suyo 'node.exe'))) {
    if ($x -and (Sirve $x)) { Prender $x; Decir "Node ya est${a} listo." 'Node is ready.' 'Green'; exit 0 }
}

$chip = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
$cual = if ($chip -eq 'ARM64') { 'win-arm64' } else { 'win-x64' }
$linea = @(Get-Content -LiteralPath (Join-Path $PSScriptRoot 'node-portatil.txt')) -match "-$cual\.zip\s*$" | Select-Object -First 1
if ("$linea" -notmatch '^([0-9a-f]{64})\s+(node-(v[\d.]+)-[\w-]+\.zip)') { Decir "Falta el archivo scripts\node-portatil.txt." 'The file scripts\node-portatil.txt is missing.' 'Red'; exit 1 }
$huella = $Matches[1]; $archivo = $Matches[2]; $version = $Matches[3]

if (-not $Si) {
    if ((Test-Path -LiteralPath $sinNode) -or [Console]::IsInputRedirected) { exit 1 } # ya dijo que no, o no hay nadie
    Write-Host ''
    Decir "A Atajo le falta una pieza: Node. Es gratis, y con ella abre tu tablero, hace Word y PDF y anota lo que le cuentas." 'Atajo is missing one piece: Node. It is free, and with it Atajo opens your board, makes Word and PDF files and writes down what you tell it.'
    Decir "Pesa unos 36 MB, viene de nodejs.org y queda dentro de la carpeta de Atajo." 'It is about 36 MB, comes from nodejs.org and stays inside the Atajo folder.'
    try { $r = Read-Host $(if ($ingles) { '  Download it? (Y/n)' } else { "  ${q}La bajo? (S/n)" }) } catch { exit 1 }
    if ($r -match '^\s*(n|no)\s*$') {
        New-Item -ItemType Directory -Force -Path (Split-Path $sinNode), (Split-Path $ajustes) | Out-Null
        [System.IO.File]::WriteAllText($sinNode, "Sin Node, porque asi lo escogio. Para volver a ofrecerlo, borra este archivo.`n")
        Apagar
        Decir "Listo, sin Node. Atajo conversa y sigue tus reglas, pero no abre el tablero ni hace documentos." 'All right, no Node. Atajo talks and follows your rules, but it will not open the board or make documents.' 'Yellow'
        Decir "Si cambias de idea, escr${i}bele: instala Node." 'If you change your mind, tell it: install Node.' 'Yellow'
        exit 1
    }
}

function Fallo([string]$es, [string]$en) {
    Remove-Item -LiteralPath $bajando -Recurse -Force -ErrorAction SilentlyContinue
    Apagar
    Decir $es $en 'Red'
    exit 1
}

Remove-Item -LiteralPath $bajando -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $bajando | Out-Null
$zip = Join-Path $bajando $archivo
Decir "Bajando Node $version..." "Downloading Node $version..."
try {
    if ($env:ATAJO_NODE_DE) { Copy-Item -LiteralPath (Join-Path $env:ATAJO_NODE_DE $archivo) -Destination $zip }
    elseif (Test-Path -LiteralPath "$env:SystemRoot\System32\curl.exe") {
        & "$env:SystemRoot\System32\curl.exe" --fail --location --progress-bar --output $zip "https://nodejs.org/dist/$version/$archivo"
        if ($LASTEXITCODE -ne 0) { throw 'curl' }
    } else {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -Uri "https://nodejs.org/dist/$version/$archivo" -OutFile $zip -UseBasicParsing
    }
} catch { Fallo "No pude bajar Node. Revisa tu conexi${o}n y abre Atajo otra vez, o inst${a}lalo desde https://nodejs.org" 'I could not download Node. Check your connection and open Atajo again, or install it from https://nodejs.org' }
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $huella) { Fallo "Lo que baj${o} no es el Node original: no lo us${e} y lo borr${e}. Intenta otra vez, o inst${a}lalo desde https://nodejs.org" 'What came down is not the original Node: I did not use it and I deleted it. Try again, or install it from https://nodejs.org' }

# Solo el programa y su licencia: con lo demas del paquete tarda mucho mas y no se usa
Add-Type -AssemblyName System.IO.Compression.FileSystem
$listo = Join-Path $bajando 'listo'
New-Item -ItemType Directory -Force -Path $listo | Out-Null
$abierto = [System.IO.Compression.ZipFile]::OpenRead($zip)
try {
    foreach ($x in $abierto.Entries) {
        if (@('node.exe', 'LICENSE') -contains $x.Name -and @($x.FullName -split '/').Count -eq 2) { [System.IO.Compression.ZipFileExtensions]::ExtractToFile($x, (Join-Path $listo $x.Name)) }
    }
} finally { $abierto.Dispose() }
if (-not (Sirve (Join-Path $listo 'node.exe'))) { Fallo "Este computador no pudo abrir Node. Inst${a}lalo desde https://nodejs.org" 'This computer could not run Node. Install it from https://nodejs.org' }
Remove-Item -LiteralPath $suyo -Recurse -Force -ErrorAction SilentlyContinue
Move-Item -LiteralPath $listo -Destination $suyo
Remove-Item -LiteralPath $bajando, $sinNode -Recurse -Force -ErrorAction SilentlyContinue
Prender (Join-Path $suyo 'node.exe')

# En la ruta del usuario, al final: asi tambien lo encuentran VS Code, la app de escritorio y la consola
if (-not $SinRuta -and $env:ATAJO_SIN_RUTA -ne '1') {
    try {
        $clave = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
        $tiene = [string]$clave.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
        if (($tiene -split ';') -notcontains $suyo) {
            $clase = if ($tiene) { $clave.GetValueKind('Path') } else { [Microsoft.Win32.RegistryValueKind]::ExpandString }
            $clave.SetValue('Path', (@($tiene.TrimEnd(';'), $suyo) | Where-Object { $_ }) -join ';', $clase)
            [Environment]::SetEnvironmentVariable('ATAJO_AVISA', $null, 'User') # les avisa a los demas programas que la ruta cambio
        }
        $clave.Close()
    } catch { Decir "No pude agregarlo a la ruta de tu usuario: abre Atajo con su ${i}cono." 'I could not add it to your user path: open Atajo with its icon.' 'Yellow' }
}
Decir "[ok] Node qued${o} listo, dentro de la carpeta de Atajo." '[ok] Node is ready, inside the Atajo folder.' 'Green'
exit 0
