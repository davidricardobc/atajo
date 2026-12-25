# Atajo - instalador para Windows (PowerShell 5.1 o superior)
#
# Uso (un comando):
#   irm https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.ps1 | iex
#
# Opciones por variables de entorno (todas opcionales):
#   $env:ATAJO_ORIGEN     repo a clonar (por defecto https://github.com/davidricardobc/atajo.git)
#   $env:ATAJO_RAMA       rama (por defecto main)
#   $env:ATAJO_DESTINO    carpeta de instalacion (por defecto ~\atajo)
#   $env:ATAJO_SIN_PREGUNTAS = "1"   usa los valores por defecto sin preguntar
#   $env:ATAJO_ACTUALIZAR = "s" o "n" respuesta a "actualizar?" si ya esta instalado
#   $env:ATAJO_ZIP        zip del kit cuando no hay git (URL o ruta local; por defecto el zip de
#                         la rama en GitHub)
#   $env:ATAJO_DE         carpeta de Atajo ya descomprimida: se copia de ahi en vez de bajarla. Lo usa Atajo.cmd en Descargas
#   $env:ATAJO_CLAUDE     s o n: instalar Claude Code si falta, con el instalador oficial de Anthropic
#   $env:ATAJO_NODE       s o n: bajar Node dentro de la carpeta de Atajo si el computador no lo tiene
#   $env:ATAJO_ICONO      s o n: poner el icono en el escritorio (tambien acepta la carpeta donde lo quieres)
#   $env:ATAJO_IDIOMA     en que idioma te habla Atajo, este instalador incluido: es (por defecto) o en. El ingles
#                         necesita Node; lo pone scripts/idioma.mjs. Al actualizar se conserva el que ya tenias.
#   $env:ATAJO_PASOS      un archivo donde ir anotando en que va. Lo lee la ventana del doble clic (scripts\instalador.ps1)
#   $env:ATAJO_MIRAR = "1"   no instala nada: dice que hay en este computador
#
# In English: $env:ATAJO_IDIOMA='en'; irm https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.ps1 | iex
#
# Que hace: clona el kit con git (o, sin git, baja el zip), o lo actualiza y crea tus archivos de datos desde
# plantillas/datos/ sin pisar los que ya existen. Tus datos estan fuera de git: una actualizacion
# nunca los toca. No usa permisos de administrador. Si falta Claude Code o Node, pregunta antes de instalarlos.
#
# Este archivo es ASCII a proposito: PowerShell 5.1 lee mal los acentos de un .ps1 sin BOM,
# y un BOM rompe "irm | iex". Las letras con tilde se arman con las variables de abajo.
# Atajo (c) 2026 David Bajonero - MIT

function Install-Atajo {
    # Letras con tilde: ${a} = a con tilde, ${n} = enie, ${q} = signo de pregunta de apertura.
    $a = [char]0x00E1; $e = [char]0x00E9; $i = [char]0x00ED; $o = [char]0x00F3; $u = [char]0x00FA
    $n = [char]0x00F1; $q = [char]0x00BF

    $origen = if ($env:ATAJO_ORIGEN) { $env:ATAJO_ORIGEN } else { 'https://github.com/davidricardobc/atajo.git' }
    $rama = if ($env:ATAJO_RAMA) { $env:ATAJO_RAMA } else { 'main' }
    $porDefecto = Join-Path $HOME 'atajo'
    $sinPreguntas = ($env:ATAJO_SIN_PREGUNTAS -eq '1')
    $enIngles = "$env:ATAJO_IDIOMA".Trim() -eq 'en'

    function Decir([string]$texto, [string]$color = 'Gray') { Write-Host $texto -ForegroundColor $color }
    # Cada texto va en los dos idiomas: (T 'espanol' 'English')
    function T([string]$es, [string]$en) { if ($enIngles) { return $en } else { return $es } }
    # El segundo valor es el de un Enter; el tercero, el de cuando no hay a quien preguntarle.
    function Preguntar([string]$texto, [string]$valorSiNoHayRespuesta, [string]$siNoHayNadie = $valorSiNoHayRespuesta) {
        if ($sinPreguntas) { return $siNoHayNadie }
        try { $r = Read-Host $texto } catch { return $siNoHayNadie }
        if ([string]::IsNullOrWhiteSpace($r)) { return $valorSiNoHayRespuesta }
        return $r.Trim()
    }
    # Node y Claude Code instalan en la misma ventana: asi se ve el avance y pueden preguntar.
    function Correr-Aparte([string]$argumentos) {
        try { $p = Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass $argumentos" -NoNewWindow -Wait -PassThru; return $p.ExitCode } catch { return 1 }
    }
    # Node dentro de la carpeta de Atajo, si no hay uno que sirva. Lo hace scripts\node-portatil.ps1, que pregunta primero.
    function Poner-Node([string]$carpeta) {
        if ($hayNode) { return $true }
        $script = Join-Path $carpeta 'scripts\node-portatil.ps1'
        if (-not (Test-Path -LiteralPath $script)) { return $false }
        $quiere = "$env:ATAJO_NODE"
        $sinEl = $quiere -match '^(n|no)$' -or ($sinPreguntas -and $quiere -notmatch '^(s|si|y|yes)$')
        if ($sinEl -or (Correr-Aparte ("-File `"$script`"" + $(if ($quiere) { ' -Si' } else { '' }))) -ne 0) {
            # Sin Node, lo automatico solo mostraria errores: queda apagado (archivo local, fuera de git)
            $local = Join-Path $carpeta '.claude\settings.local.json'
            if (-not (Test-Path -LiteralPath $local)) {
                New-Item -ItemType Directory -Force -Path (Split-Path $local) | Out-Null
                Copy-Item -LiteralPath (Join-Path $carpeta 'plantillas\sin-node.json') -Destination $local
            }
            Decir (T "[aviso] Sin Node, Atajo conversa y sigue tus reglas, pero no abre el tablero ni hace documentos." "[note] Without Node, Atajo talks and follows your rules, but it can't open the board or make documents.") 'Yellow'
            return $false
        }
        $env:Path = (Join-Path $carpeta '.atajo\node') + ';' + $env:Path
        return $true
    }
    # Las carpetas que empiezan con punto son de los programas: ocultas. El resto del programa lo esconde vista.mjs.
    function Ocultar-Internas([string]$carpeta) {
        foreach ($x in @('.agents', '.atajo', '.claude', '.claude-plugin', '.git', '.github')) {
            try { $d = Get-Item -LiteralPath (Join-Path $carpeta $x) -Force -ErrorAction Stop; $d.Attributes = $d.Attributes -bor [System.IO.FileAttributes]::Hidden } catch { }
        }
    }
    # Se busca en la ruta y no con Get-Command: cuando el programa no esta, ese revisa todos los modulos de PowerShell y tarda segundos
    function Donde-Esta([string]$comando) {
        foreach ($d in "$env:Path" -split ';') {
            foreach ($x in '.exe', '.cmd', '.bat', '.ps1') { try { $r = [System.IO.Path]::Combine($d.Trim().Trim('"'), "$comando$x"); if ($d.Trim() -and [System.IO.File]::Exists($r)) { return $r } } catch { } }
        }
        return ''
    }
    function Tiene([string]$comando) { return [bool](Donde-Esta $comando) }
    # En que va, para la ventana del doble clic
    function Paso([string]$cual) { if ($env:ATAJO_PASOS) { try { [System.IO.File]::AppendAllText($env:ATAJO_PASOS, "$cual`n") } catch { } } }
    function Version-De([string]$carpeta) {
        try { return [version][regex]::Match([System.IO.File]::ReadAllText((Join-Path $carpeta 'kit.json')), '"version"\s*:\s*"(\d+\.\d+\.\d+)').Groups[1].Value } catch { return [version]'0.0.0' }
    }
    # El idioma. Con Atajo en ingles, las skills en espanol quedan guardadas en .atajo\idioma-es.
    # .atajo\en-ingles se pone mientras se actualiza: si se corta, asi se sabe que hay que volver al ingles.
    function Ingles-Activo([string]$carpeta) { return ((Test-Path -LiteralPath (Join-Path $carpeta '.atajo\idioma-es')) -or (Test-Path -LiteralPath (Join-Path $carpeta '.atajo\en-ingles'))) }
    # Quien ya lo tiene en ingles no tiene que pedirlo otra vez
    if (-not $env:ATAJO_IDIOMA) { $enIngles = Ingles-Activo $(if ($env:ATAJO_DESTINO) { $env:ATAJO_DESTINO } else { $porDefecto }) }
    # Con 'solo-kit' cambian las skills y el manual y no se dice nada: tus carpetas no se mueven. Es para actualizar,
    # porque git ve el kit cambiado mientras esta en ingles.
    function Poner-Idioma([string]$carpeta, [string]$idioma, [string]$como = '') {
        $script = Join-Path $carpeta 'scripts\idioma.mjs'
        if (-not (Test-Path -LiteralPath $script)) { return }
        if (-not $hayNode) {
            Decir (T "[aviso] Para cambiar el idioma se necesita Node. Atajo sigue como estaba." "[note] Switching the language needs Node, so Atajo stays in Spanish for now.") 'Yellow'
            return
        }
        # Node escribe en UTF-8; sin esto PowerShell 5.1 muestra mal las tildes.
        $codificacion = $null
        try { $codificacion = [Console]::OutputEncoding; [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
        $anterior = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        $opcion = @(if ($como) { "--$como" })
        try { $dijo = @(& node $script $idioma --raiz $carpeta @opcion 2>&1 | ForEach-Object { "$_" }) }
        finally { $ErrorActionPreference = $anterior; if ($codificacion) { try { [Console]::OutputEncoding = $codificacion } catch { } } }
        if ($como) { return }
        if ($LASTEXITCODE -ne 0) { Decir ('[aviso] ' + ($dijo -join ' ')) 'Yellow'; return }
        Remove-Item -LiteralPath (Join-Path $carpeta '.atajo\en-ingles') -Force -ErrorAction SilentlyContinue
        Decir $(if ($idioma -eq 'en') { '[ok] Atajo speaks English.' } else { "[ok] Atajo te habla en espa${n}ol." }) 'Green'
        # Lo que quedo esperando, si hay: un archivo abierto en otro programa, algo que estaba dos veces
        $dijo | Select-Object -Skip 1 | Where-Object { $_ } | ForEach-Object { Decir "[aviso] $_" 'Yellow' }
    }
    # El icono para volver a abrirlo con doble clic. Queda fuera de la carpeta de Atajo: solo con un si.
    function Poner-Icono([string]$carpeta) {
        $script = Join-Path $carpeta 'scripts\icono.mjs'
        if (-not $hayNode -or -not (Test-Path -LiteralPath $script)) { return $false }
        $quiere = if ($env:ATAJO_ICONO) { $env:ATAJO_ICONO } else { Preguntar (T "${q}Pongo el ${i}cono de Atajo en tu escritorio, para abrirlo con doble clic? (S/n)" 'Shall I put the Atajo icon on your desktop, to open it with a double-click? (Y/n)') 's' 'n' }
        if ($quiere -match '^(n|no)$') { return $false }
        $donde = if ($quiere -match '^(s|si|y|yes)$') { @() } else { @('--en', $quiere) }
        $codificacion = $null
        try { $codificacion = [Console]::OutputEncoding; [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
        $anterior = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
        Push-Location -LiteralPath $carpeta
        try { $dijo = (& node $script @donde 2>&1 | ForEach-Object { "$_" }) -join ' ' } finally {
            Pop-Location; $ErrorActionPreference = $anterior
            if ($codificacion) { try { [Console]::OutputEncoding = $codificacion } catch { } }
        }
        if ($LASTEXITCODE -ne 0) { Decir "[aviso] $dijo" 'Yellow'; return $false }
        Decir ('[ok] ' + ($dijo -replace '^(Listo|Done): ', '')) 'Green'
        return $true
    }
    function Siguientes([string]$carpeta, [bool]$yaTeniaDatos, [bool]$conIcono = $false) {
        # Al abrir la carpeta se ve lo suyo: sus tres carpetas, Atajo y el LEEME
        $vista = Join-Path $carpeta 'scripts\vista.mjs'
        if ($hayNode -and (Test-Path -LiteralPath $vista)) {
            $anterior = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
            try { & node $vista --raiz $carpeta 2>&1 | Out-Null } catch { } finally { $ErrorActionPreference = $anterior }
        }
        Write-Host ''
        if (-not (Tiene 'claude')) {
            Write-Host (T 'Falta un paso: Claude Code, el programa con el que trabaja Atajo.' 'One step left: Claude Code, the program Atajo works with.') -ForegroundColor Cyan
            Write-Host (T "  Abre el archivo Atajo de esta carpeta y ah${i} mismo te lo ofrece otra vez:" '  Open the Atajo file in this folder and it offers it again right there:')
            Write-Host "  $carpeta"
            Write-Host (T "  Si lo usas dentro de VS Code o de la app de escritorio, abre all${i} esa carpeta." '  If you use it inside VS Code or the desktop app, open that folder there.')
        } elseif ($yaTeniaDatos) {
            Write-Host (T 'Abre Atajo como siempre: sigues donde ibas.' 'Open Atajo as usual: you pick up where you were.') -ForegroundColor Cyan
            Write-Host (T "  Doble clic en el archivo Atajo de $carpeta" "  Double-click the Atajo file in $carpeta")
        } else {
            if ($conIcono) {
                Write-Host (T "Para empezar, doble clic en el ${i}cono Atajo." 'To start, double-click the Atajo icon.') -ForegroundColor Cyan
            } else {
                Write-Host (T 'Para empezar, doble clic en el archivo Atajo de esta carpeta:' 'To start, double-click the Atajo file in this folder:') -ForegroundColor Cyan
                Write-Host "  $carpeta"
            }
            if ($hayNode) { Write-Host (T '  Se abre en tu navegador, con 4 preguntas: unos 3 minutos.' '  It opens in your browser, with 4 questions: about 3 minutes.') }
            else { Write-Host (T '  Atajo habla primero: 4 preguntas, unos 3 minutos.' '  Atajo talks first: 4 questions, about 3 minutes.') }
            Write-Host (T "  La primera vez, Claude Code pregunta en ingl${e}s: a todo Enter, menos en `"Trust this folder?`". Ah${i}, flecha abajo hasta Yes y Enter." '  The first time, Claude Code asks a few things: press Enter on each, except "Trust this folder?". There, arrow down to Yes, then Enter.')
        }
        Write-Host ''
        Write-Host (T "  Los primeros 7 d${i}as, paso a paso: https://github.com/davidricardobc/atajo/blob/main/docs/primera-semana.md" '  Your first 7 days, step by step: https://github.com/davidricardobc/atajo/blob/main/docs/first-week.md')
        Write-Host (T "  ${q}Algo falla? Escr${i}bele: ay${u}dame a arreglar Atajo" '  Something not working? Tell it: help me fix Atajo')
        Write-Host ''
    }
    # Git escribe su progreso en stderr y PowerShell 5.1 lo puede pintar como error (NativeCommandError).
    # Se corre con --quiet y con la preferencia de error relajada solo durante la llamada.
    function Git-Silencioso([string[]]$argumentos) {
        $anterior = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try { $salida = & git @argumentos 2>&1 } finally { $ErrorActionPreference = $anterior }
        return @{ Codigo = $LASTEXITCODE; Salida = ($salida | ForEach-Object { "$_" }) -join "`n" }
    }
    # Baja Atajo completo a una carpeta nueva al lado de la suya: con git o, si no se puede, el paquete de GitHub.
    function Bajar([string]$nuevo, [bool]$paquete = $false) {
        Remove-Item -LiteralPath $nuevo -Recurse -Force -ErrorAction SilentlyContinue
        $script:atajoDijo = ''
        if ($env:ATAJO_DE) {
            # Ya acepto abrirlo: a esta copia se le quita la marca de "viene de internet", o Windows le preguntaria con cada doble clic
            try { Copy-Item -LiteralPath $env:ATAJO_DE -Destination $nuevo -Recurse -Force -ErrorAction Stop; Get-ChildItem -LiteralPath $nuevo -Recurse -Force -File | Unblock-File -ErrorAction SilentlyContinue; return $true } catch { $script:atajoDijo = "$_"; return $false }
        }
        if ($hayGit -and -not $paquete) {
            $promptAnterior = $env:GIT_TERMINAL_PROMPT; $env:GIT_TERMINAL_PROMPT = '0'
            try { $r = Git-Silencioso @('clone', '--quiet', '--branch', $rama, $origen, $nuevo) } finally { $env:GIT_TERMINAL_PROMPT = $promptAnterior }
            if ($r.Codigo -eq 0) { return $true }
            $script:atajoDijo = $r.Salida.Trim()
            Remove-Item -LiteralPath $nuevo -Recurse -Force -ErrorAction SilentlyContinue
            if ($env:ATAJO_ORIGEN -and -not $env:ATAJO_ZIP) { return $false }
        }
        $url = if ($env:ATAJO_ZIP) { $env:ATAJO_ZIP } else { "https://github.com/davidricardobc/atajo/archive/refs/heads/$rama.zip" }
        $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ('atajo-' + [guid]::NewGuid().ToString('N'))
        try {
            New-Item -ItemType Directory -Force -Path $tmp -ErrorAction Stop | Out-Null
            $zip = Join-Path $tmp 'atajo.zip'
            if (Test-Path -LiteralPath $url) {
                Copy-Item -LiteralPath $url -Destination $zip -ErrorAction Stop
            } else {
                [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
                $anterior = $ProgressPreference; $ProgressPreference = 'SilentlyContinue'
                try { Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing -ErrorAction Stop } finally { $ProgressPreference = $anterior }
            }
            # ZipFile y no Expand-Archive, que con el mismo paquete tarda mas de un minuto
            Add-Type -AssemblyName System.IO.Compression.FileSystem
            [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, (Join-Path $tmp 'x'))
            $fuente = Get-ChildItem -LiteralPath (Join-Path $tmp 'x') -Directory | Select-Object -First 1
            if (-not $fuente -or -not (Test-Path -LiteralPath (Join-Path $fuente.FullName 'kit.json'))) { return $false }
            Copy-Item -LiteralPath $fuente.FullName -Destination $nuevo -Recurse -Force -ErrorAction Stop
            return $true
        } catch {
            return $false
        } finally {
            Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    # Una carpeta nueva, con la fecha y la hora, para lo del programa que se va a cambiar. Nunca es una que ya estaba.
    function Apartado([string]$carpeta) {
        $base = Join-Path $carpeta ('.atajo\de-antes\programa-' + (Get-Date -Format 'yyyy-MM-dd-HHmmss')); $d = $base; $k = 2
        while (Test-Path -LiteralPath $d) { $d = "$base-$k"; $k++ }
        return $d
    }
    function Marca([string]$carpeta, [string]$nombre) {
        New-Item -ItemType Directory -Force -Path (Join-Path $carpeta '.atajo') | Out-Null
        [System.IO.File]::WriteAllText((Join-Path $carpeta ".atajo\$nombre"), '')
    }
    # Copia esos archivos aparte. Antes mira que ninguno este abierto en otro programa: si hay uno, no cambia nada.
    function Apartar([string]$carpeta, [string[]]$archivos, [string]$guardado) {
        $estan = @($archivos | Where-Object { $_ -and (Test-Path -LiteralPath (Join-Path $carpeta $_) -PathType Leaf) })
        $abiertos = @($estan | Where-Object { try { [System.IO.File]::Open((Join-Path $carpeta $_), 'Open', 'ReadWrite', 'None').Close(); $false } catch { $true } })
        if ($abiertos.Count) {
            Decir (T "Hay archivos de Atajo abiertos en otro programa: $($abiertos -join ', ')" "Some of Atajo's files are open in another program: $($abiertos -join ', ')") 'Red'
            Decir (T "  No cambi${e} nada. Ci${e}rralos y corre otra vez este comando." "  I didn't change anything. Close them and run this command again.")
            return $false
        }
        foreach ($f in $estan) {
            $a = Join-Path $guardado $f
            New-Item -ItemType Directory -Force -Path (Split-Path $a) | Out-Null
            Copy-Item -LiteralPath (Join-Path $carpeta $f) -Destination $a -Force -ErrorAction Stop
        }
        return $true
    }
    function Iguales([string]$uno, [string]$otro) {
        if ((Get-Item -LiteralPath $uno -Force).Length -ne (Get-Item -LiteralPath $otro -Force).Length) { return $false }
        try { return [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($uno)) -ceq [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($otro)) } catch { return $false }
    }
    function No-Puse([string]$porque) {
        Decir (T "No pude cambiar todos los archivos, as${i} que Atajo qued${o} a medias. Lo tuyo est${a} completo." "I couldn't change every file, so Atajo is half updated. Your things are complete.") 'Red'
        Decir (T "  Revisa que el disco tenga espacio, cierra Atajo y corre otra vez este comando: termina lo que falta." "  Check that the disk has room, close Atajo and run this command again: it finishes what's left.")
        if ($porque) { Decir "  $porque" }
    }
    function Vacia([string]$carpeta) { return -not @(Get-ChildItem -LiteralPath $carpeta -Force -ErrorAction SilentlyContinue).Count }

    # Deja en $carpeta lo que se bajo en $nuevo. Si ahi no habia nada, solo le cambia el nombre. Si habia, copia encima con
    # una marca puesta: si se corta, la proxima vez se termina. Lo que era distinto queda antes en .atajo\de-antes\.
    function Poner-Encima([string]$carpeta, [string]$nuevo) {
        if (-not (Test-Path -LiteralPath $carpeta) -or (Vacia $carpeta)) {
            try { if (Test-Path -LiteralPath $carpeta) { [System.IO.Directory]::Delete($carpeta) }; [System.IO.Directory]::Move($nuevo, $carpeta); return $true } catch { }
        }
        try {
            $de = (Get-Item -LiteralPath $nuevo -Force).FullName.TrimEnd('\')
            $todos = @(Get-ChildItem -LiteralPath $de -Recurse -Force -File | ForEach-Object { $_.FullName.Substring($de.Length + 1) } | Where-Object { $_ -notlike '.git\*' })
            $cambian = @($todos | Where-Object { $d = Join-Path $carpeta $_; -not (Test-Path -LiteralPath $d) -or -not (Iguales (Join-Path $de $_) $d) })
            $guardado = Apartado $carpeta
            if (-not (Apartar $carpeta $cambian $guardado)) { return $false }
            Marca $carpeta 'a-medias'
            foreach ($f in $cambian) {
                $a = Join-Path $carpeta $f
                New-Item -ItemType Directory -Force -Path (Split-Path $a) | Out-Null
                Copy-Item -LiteralPath (Join-Path $de $f) -Destination $a -Force -ErrorAction Stop
            }
            if (Test-Path -LiteralPath (Join-Path $de '.git')) {
                if (Test-Path -LiteralPath (Join-Path $carpeta '.git')) { Remove-Item -LiteralPath (Join-Path $carpeta '.git') -Recurse -Force -ErrorAction Stop }
                Move-Item -LiteralPath (Join-Path $de '.git') -Destination $carpeta -ErrorAction Stop
            }
        } catch { No-Puse $_.Exception.Message; return $false }
        Remove-Item -LiteralPath $nuevo, (Join-Path $carpeta '.atajo\a-medias') -Recurse -Force -ErrorAction SilentlyContinue
        if ((Test-Path -LiteralPath $guardado) -and -not $terminando) { Decir (T "  Si le hab${i}as cambiado algo al programa, lo de antes qued${o} en $guardado" "  If you had changed anything in the program, the earlier files are in $guardado") }
        return $true
    }

    # La misma carpeta se puede escribir de varias maneras: en nombre corto (C:\Users\MARTAO~1), por un enlace o por un disco de red.
    # Por eso no se comparan las letras: se deja una marca en $carpeta y se mira si sale en $ruta (o, con $oAdentro, en una de las de arriba).
    function Esta-En([string]$ruta, [string]$carpeta, [bool]$oAdentro = $false) {
        if ($ruta.TrimEnd('\') -eq $carpeta.TrimEnd('\')) { return $true }
        $nombre = 'atajo-' + [Guid]::NewGuid().ToString('N'); $marca = Join-Path $carpeta $nombre
        try {
            [System.IO.File]::WriteAllText($marca, '')
            for ($d = $ruta; $d; $d = [System.IO.Path]::GetDirectoryName($d)) {
                if (Test-Path -LiteralPath (Join-Path $d $nombre)) { return $true }
                if (-not $oAdentro) { return $false }
            }
            return $false
        } catch { return $false } finally { Remove-Item -LiteralPath $marca -Force -ErrorAction SilentlyContinue }
    }
    function Hay-Alguno([string]$carpeta, [string[]]$nombres) { foreach ($x in $nombres) { if (Test-Path -LiteralPath (Join-Path $carpeta $x)) { return $true } }; return $false }
    function Es-De-Atajo([string]$carpeta) { return Hay-Alguno $carpeta @('kit.json', '.claude-plugin\marketplace.json', '.agents\skills\arranque', '.claude\skills\arranque', '.claude\skills\kickoff', 'guias\ley-1581.md') }
    # Quedo a medias? Tiene la marca, o hay piezas de Atajo pero no todas.
    function A-Medias([string]$carpeta) {
        if (Hay-Alguno $carpeta @('.atajo\a-medias')) { return $true }
        $hay = @(Get-ChildItem -LiteralPath $carpeta -Force -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })
        if ($hay.Count -eq 1 -and $hay[0] -eq '.git') { return [bool](Select-String -LiteralPath (Join-Path $carpeta '.git\config') -SimpleMatch 'atajo' -Quiet -ErrorAction SilentlyContinue) }
        foreach ($x in @('kit.json', 'CLAUDE.md', '.claude\settings.json', 'plantillas\datos', 'scripts\instalar.sh', 'scripts\verificar.mjs')) { if (-not (Test-Path -LiteralPath (Join-Path $carpeta $x))) { return Es-De-Atajo $carpeta } }
        return $false
    }
    # Ahi esta lo de la persona, y no uno recien instalado?
    function Con-Lo-Suyo([string]$carpeta) {
        if (-not $carpeta -or -not (Test-Path -LiteralPath (Join-Path $carpeta 'kit.json') -ErrorAction SilentlyContinue)) { return $false }
        foreach ($r in @('mis-cosas\perfil\quien-soy.md', 'my-stuff\profile\about-me.md', 'perfil\quien-soy.md')) {
            $quienSoy = Join-Path $carpeta $r
            if ((Test-Path -LiteralPath $quienSoy) -and -not (Select-String -LiteralPath $quienSoy -SimpleMatch 'plantilla: sin llenar' -Quiet)) { return $true }
        }
        return $false
    }
    # Ya tiene otro Atajo con sus cosas? Lo dice el icono; si la carpeta se movio, se busca donde la gente guarda sus cosas.
    function Otro-Atajo {
        $sitios = @('Desktop', 'Programs', 'MyDocuments' | ForEach-Object { [Environment]::GetFolderPath($_) }) + @($HOME, (Join-Path $HOME 'Desktop'), (Join-Path $HOME 'Documents'), (Join-Path $HOME 'Downloads')) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
        try {
            $w = New-Object -ComObject WScript.Shell
            foreach ($l in @($sitios | ForEach-Object { Get-ChildItem -LiteralPath $_ -Filter 'Atajo*.lnk' -File -ErrorAction SilentlyContinue })) { $d = $w.CreateShortcut($l.FullName).WorkingDirectory; if (Con-Lo-Suyo $d) { return $d } }
        } catch { }
        foreach ($d in @($sitios | ForEach-Object { Get-ChildItem -LiteralPath $_ -Directory -ErrorAction SilentlyContinue })) { if (Con-Lo-Suyo $d.FullName) { return $d.FullName } }
        return ''
    }
    # Lo que contesto a "donde?", en una ruta completa. Vacio si no se entiende.
    function Ruta-Dicha([string]$r) {
        $r = $r.Trim().Trim('"', "'").Trim()
        if (@('', 's', 'si', "s$i", 'y', 'yes', 'ok', '~', '~\', '~/') -contains $r) { return $porDefecto }
        if ($r -match '^~[\\/](.+)$') { $r = Join-Path $HOME $Matches[1] }
        if ($r -notmatch '^([A-Za-z]:[\\/]|\\\\)') { return '' }
        try { $r = [System.IO.Path]::GetFullPath($r) } catch { return '' }
        if ($r.TrimEnd('\') -eq $HOME.TrimEnd('\')) { return $porDefecto }
        return $r
    }

    # Antes de la 1.0 tus datos estaban sueltos en la raiz. Ahora van juntos en mis-cosas\: se mueven, no se borra nada.
    # Lo que quede a medias (un archivo abierto, algo que ya estaba alla) lo termina scripts/mudanza.mjs al abrir Atajo.
    function Juntar-Datos([string]$carpeta) {
        $cajon = Join-Path $carpeta 'mis-cosas'
        if ((Test-Path -LiteralPath $cajon) -or (Test-Path -LiteralPath (Join-Path $carpeta 'my-stuff'))) { return }
        if (-not (Test-Path -LiteralPath (Join-Path $carpeta 'perfil')) -and -not (Test-Path -LiteralPath (Join-Path $carpeta 'bitacora'))) { return }
        New-Item -ItemType Directory -Path $cajon | Out-Null
        $abiertos = @()
        foreach ($x in @('perfil', 'bitacora', 'decisiones', 'entrevistas', 'revisiones', 'clientes', 'conocimiento', 'proyectos', 'archivo', 'conexiones.md', 'kit.local.json')) {
            $de = Join-Path $carpeta $x
            if (-not (Test-Path -LiteralPath $de)) { continue }
            $nombre = if ($x -eq 'kit.local.json') { 'ajustes.json' } else { $x }
            try { Move-Item -LiteralPath $de -Destination (Join-Path $cajon $nombre) -ErrorAction Stop } catch { $abiertos += $x }
        }
        Decir (T "[ok] Tus cosas quedaron juntas en la carpeta mis-cosas (antes estaban sueltas). No se borr${o} nada." '[ok] Your things are now together in one folder (they used to be loose). Nothing was deleted.') 'Green'
        if ($abiertos.Count) { Decir (T "[aviso] Hay algo abierto en otro programa ($($abiertos -join ', ')). Ci${e}rralo: se termina de pasar cuando abras Atajo." "[note] Something is open in another program ($($abiertos -join ', ')). Close it: the move finishes when you open Atajo.") 'Yellow' }
    }

    # Copia plantillas/datos/* a la raiz del kit sin pisar nada. Devuelve cuantos archivos creo.
    function Crear-Datos([string]$carpeta) {
        $origenDatos = Join-Path $carpeta 'plantillas\datos'
        if (-not (Test-Path -LiteralPath $origenDatos)) { return 0 }
        # Con las carpetas en ingles, los datos que falten los crea Node al abrir.
        if (Test-Path -LiteralPath (Join-Path $carpeta 'my-stuff')) { return 0 }
        foreach ($sub in @('bandeja', 'entregas', 'mis-cosas\bitacora\diario', 'mis-cosas\decisiones', 'mis-cosas\entrevistas', 'mis-cosas\revisiones', 'mis-cosas\clientes', 'mis-cosas\conocimiento', 'mis-cosas\proyectos', 'mis-cosas\archivo')) {
            $ruta = Join-Path $carpeta $sub
            if (-not (Test-Path -LiteralPath $ruta)) { New-Item -ItemType Directory -Force -Path $ruta | Out-Null }
        }
        $creados = 0
        # Solo estas tres: actualizar con el zip no quita las plantillas de una version vieja.
        Get-ChildItem -Path @('mis-cosas', 'bandeja', 'entregas' | ForEach-Object { Join-Path $origenDatos $_ }) -Recurse -File | ForEach-Object {
            $relativa = $_.FullName.Substring($origenDatos.Length).TrimStart('\', '/')
            $destino = Join-Path $carpeta $relativa
            if (-not (Test-Path -LiteralPath $destino)) {
                New-Item -ItemType Directory -Force -Path (Split-Path $destino) | Out-Null
                Copy-Item -LiteralPath $_.FullName -Destination $destino
                $creados++
            }
        }
        return $creados
    }

    # Solo mirar: que hay en este computador, un dato por renglon
    if ($env:ATAJO_MIRAR -eq '1') {
        if (-not (Tiene 'claude')) { $env:Path = $env:Path + ";$HOME\.local\bin;$env:APPDATA\npm" }
        $donde = if ($env:ATAJO_DESTINO) { $env:ATAJO_DESTINO } elseif (Con-Lo-Suyo $porDefecto) { $porDefecto } else { Otro-Atajo }
        if (-not $donde) { $donde = $porDefecto }
        $hay = (Es-De-Atajo $donde) -or (A-Medias $donde)
        # Ahi hay otra cosa: va en una carpeta nueva, al lado
        $k = 2; $base = $donde
        while (-not $hay -and (Test-Path -LiteralPath $donde) -and -not ((Test-Path -LiteralPath $donde -PathType Container) -and (Vacia $donde))) { $donde = "$base-$k"; $k++; $hay = Es-De-Atajo $donde }
        [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
        [Console]::Out.WriteLine("claude=$(Donde-Esta 'claude')")
        [Console]::Out.WriteLine("donde=$donde")
        [Console]::Out.WriteLine("version=$(if ($hay -and -not (A-Medias $donde)) { Version-De $donde })")
        [Console]::Out.WriteLine("esta=$(if ($env:ATAJO_DE) { Version-De $env:ATAJO_DE })")
        [Console]::Out.WriteLine("suyo=$(if (Con-Lo-Suyo $donde) { 1 })")
        [Console]::Out.WriteLine("ingles=$(if ($hay -and (Ingles-Activo $donde)) { 1 })")
        return $true
    }

    Decir ''
    Decir (T "Atajo te lo deja escrito. T${u} lo mandas." 'Atajo writes it. You send it.') 'Cyan'
    Decir '----------------------------------------' 'Cyan'

    Decir (T "Para usarlo necesitas un plan pago de Claude (Pro o superior)." 'You need a paid Claude plan to use it (Pro or higher).')
    Decir (T "Lo dem${a}s lo instalo yo, y te pregunto antes. No pido permisos de administrador." 'I install the rest, and I ask first. I never ask for administrator rights.')
    Decir ''

    # 1. Requisitos
    # Un git que no responde es como no tenerlo
    $hayGit = (Tiene 'git') -and (Git-Silencioso @('--version')).Codigo -eq 0
    if ($env:ATAJO_DE) {
        # Ya esta aqui: no hay nada que bajar
    } elseif ($hayGit) {
        Decir ("[ok] git: " + ((git --version) -join ' ')) 'Green'
    } else {
        Decir (T "[ok] No hace falta git: bajo Atajo directo de GitHub." "[ok] No git needed: I'll download Atajo straight from GitHub.") 'Green'
    }

    # Uno viejo cuenta como que no hay: Atajo pide el 18 o mas nuevo
    $hayNode = $false
    if (Tiene 'node') {
        $vNode = [regex]::Match(((node --version) -join ' '), '\d+\.\d+\.\d+').Value
        if ($vNode -and ([version]$vNode -ge [version]'18.0.0')) { $hayNode = $true; Decir "[ok] Node: v$vNode" 'Green' }
    }

    # A veces Claude Code esta instalado y la consola no sabe donde
    $recien = $false
    if (-not (Tiene 'claude')) { $env:Path = $env:Path + ";$HOME\.local\bin;$env:APPDATA\npm" }
    if (-not (Tiene 'claude')) {
        Paso 'claude'
        Decir (T "No encontr${e} Claude Code, el programa de Anthropic con el que trabaja Atajo." "I couldn't find Claude Code, the Anthropic program Atajo works with.") 'Yellow'
        Decir (T "  Si ya lo usas dentro de VS Code o de la app de escritorio, escribe n." '  If you already use it inside VS Code or the desktop app, type n.')
        $ponerlo = if ($env:ATAJO_CLAUDE) { $env:ATAJO_CLAUDE } else { Preguntar (T "${q}Lo instalo? Es el instalador oficial, de claude.ai (S/n)" "Shall I install it? It's the official installer, from claude.ai (Y/n)") 's' 'n' }
        if ($ponerlo -notmatch '^(n|no)$') {
            $deDonde = if ($env:ATAJO_CLAUDE_DE) { $env:ATAJO_CLAUDE_DE } else { 'https://claude.ai/install.ps1' }
            Correr-Aparte "-Command `"try { irm '$deDonde' -ErrorAction Stop | iex } catch { exit 1 }`"" | Out-Null
            $recien = Tiene 'claude'
            if (-not $recien) { Decir (T "[aviso] No se pudo instalar Claude Code. Puede ser la conexi${o}n. Sigo con Atajo." "[note] I couldn't install Claude Code. It may be the connection. I'll go on with Atajo.") 'Yellow' }
        }
    }
    Paso $(if (Tiene 'claude') { 'claude-listo' } else { 'claude-no' })
    if (Tiene 'claude') {
        if ($recien) { Decir (T "  La primera vez te pide entrar a tu cuenta de Claude: se abre en el navegador." '  The first time, it asks you to sign in to your Claude account: that opens in the browser.') }
        $vClaude = ''
        try { $vClaude = [regex]::Match(((claude --version) -join ' '), '\d+\.\d+\.\d+').Value } catch { }
        if ($vClaude -and ([version]$vClaude -lt [version]'2.1.139')) {
            Decir (T "[aviso] Tu Claude Code es el $vClaude y Atajo pide el 2.1.139 o m${a}s nuevo. Corre:  claude update" "[note] Your Claude Code is $vClaude and Atajo needs 2.1.139 or newer. Run:  claude update") 'Yellow'
            Decir (T "  Con una versi${o}n vieja no corre lo autom${a}tico: ni tu punto de retorno al abrir ni la guardia." "  On an older one the automatic parts don't run: not your starting point when you open it, not the guard.")
        } else {
            Decir ('[ok] Claude Code: ' + $(if ($vClaude) { $vClaude } else { T 'encontrado' 'found' })) 'Green'
        }
    }

    $idiomaPedido = if ($env:ATAJO_IDIOMA) { $env:ATAJO_IDIOMA.Trim().ToLower() } else { '' }
    if ($idiomaPedido -and @('es', 'en') -notcontains $idiomaPedido) {
        Decir (T "[aviso] ATAJO_IDIOMA=$idiomaPedido no existe (usa es o en). Sigo con el idioma que ya tienes." "[note] ATAJO_IDIOMA=$idiomaPedido doesn't exist (use es or en). I'll keep the language you have.") 'Yellow'
        $idiomaPedido = ''
    }

    # 2. Carpeta destino
    $destino = "$env:ATAJO_DESTINO"; $resp = "$env:ATAJO_ACTUALIZAR"; $preguntada = $false; $veces = 0; $terminando = $false
    if ($destino.StartsWith('~')) { $destino = Join-Path $HOME $destino.Substring(1).TrimStart('\', '/') }
    if ($destino) { $destino = [System.IO.Path]::GetFullPath($destino) }
    if (-not $destino -and -not $sinPreguntas -and -not (Con-Lo-Suyo $porDefecto)) {
        $otro = Otro-Atajo
        if ($otro -and (Preguntar (T "Ya tienes un Atajo con tus cosas en $otro. ${q}Actualizo ese? (S/n)" "You already have an Atajo with your things in $otro. Shall I update that one? (Y/n)") 's') -notmatch '^(n|no)$') { $destino = $otro; $resp = 's' }
    }
    if (-not $destino -and $env:ATAJO_DE) { $destino = $porDefecto; $preguntada = -not $sinPreguntas }
    while ($true) {
        if (-not $destino) {
            $veces++; $preguntada = -not $sinPreguntas
            if ($veces -gt 3) { Decir (T "No instal${e} nada. Corre otra vez este comando y da Enter cuando pregunte la carpeta." "I didn't install anything. Run this command again and press Enter when it asks for the folder."); return $false }
            $destino = Ruta-Dicha (Preguntar (T "${q}D${o}nde instalo Atajo? (Enter para $porDefecto)" "Where shall I install Atajo? (Enter for $porDefecto)") $porDefecto)
            if (-not $destino) {
                Decir (T "[aviso] Eso no es una carpeta completa. Da Enter, o escr${i}bela as${i}: $porDefecto" "[note] That isn't a full folder path. Press Enter, or write it like this: $porDefecto") 'Yellow'
                continue
            }
        }
        # Una carpeta con otras cosas no se toca: Atajo va adentro, en la suya
        $esCarpeta = Test-Path -LiteralPath $destino -PathType Container
        if ((Test-Path -LiteralPath $destino) -and (-not $esCarpeta -or -not (Vacia $destino)) -and -not (Es-De-Atajo $destino) -and -not (A-Medias $destino)) {
            $adentro = Join-Path $destino 'atajo'
            if ($preguntada -and $esCarpeta -and (-not (Test-Path -LiteralPath $adentro) -or (Es-De-Atajo $adentro))) {
                $destino = $adentro
                Decir (T "  Ah${i} ya hay otras cosas y no las toco: Atajo va en $destino" "  There are other things there and I won't touch them: Atajo goes in $destino")
            } else {
                Decir (T "La carpeta $destino ya existe y tiene otras cosas. No toqu${e} nada." "The folder $destino already exists and has other things in it. I haven't touched anything.") 'Red'
                if ($preguntada) { $destino = ''; continue }
                Decir (T '  Escoge otra carpeta y corre otra vez este comando.' '  Choose another folder and run this command again.')
                return $false
            }
        }
        # Dentro de la que descomprimio no va: se copiaria a si misma sin parar, y esa se puede borrar
        if ($env:ATAJO_DE -and -not (Esta-En $destino $env:ATAJO_DE) -and (Esta-En $destino $env:ATAJO_DE $true)) {
            Decir (T "$destino queda dentro de la carpeta que descomprimiste. Escoge otra." "$destino is inside the folder you unzipped. Choose another one.") 'Red'
            if ($preguntada) { $destino = ''; continue }
            return $false
        }
        # Lo nuevo se baja aparte y se pone en su sitio al final
        $nuevo = if (Test-Path -LiteralPath $destino) { Join-Path $destino '.atajo\bajando' } else { "$destino.bajando-atajo" }
        try {
            if (Test-Path -LiteralPath $nuevo) { Remove-Item -LiteralPath $nuevo -Recurse -Force -ErrorAction Stop }
            [System.IO.Directory]::CreateDirectory($nuevo) | Out-Null; [System.IO.Directory]::Delete($nuevo)
            break
        } catch { }
        Decir (T "No me dejan escribir en $destino." "I'm not allowed to write to $destino.") 'Red'
        if ($preguntada) { $destino = ''; continue }
        Decir (T "  Escoge una carpeta tuya, como $porDefecto, y corre otra vez este comando." "  Choose a folder of yours, like $porDefecto, and run this command again.")
        return $false
    }

    # Venia de Descargas: si vuelve a abrir el de alla, se abre este. Va en las letras de la consola, que es quien lo lee.
    # Si venia de adentro del zip, esa copia era de paso.
    function Se-Mudo([string]$carpeta) {
        if (-not $env:ATAJO_DE -or $yaEsta -or $env:ATAJO_DE -match '\\atajo-instalador\\x\\') { return }
        try {
            Marca $env:ATAJO_DE 'se-mudo.txt'
            [System.IO.File]::WriteAllText((Join-Path $env:ATAJO_DE '.atajo\se-mudo.txt'), $carpeta, [System.Text.Encoding]::GetEncoding([System.Globalization.CultureInfo]::CurrentCulture.TextInfo.OEMCodePage))
        } catch { }
        Decir (T "[ok] Ahora vive en $carpeta. Lo que qued${o} en Descargas ya se puede borrar." "[ok] It now lives in $carpeta. You can delete what's left in Downloads.") 'Green'
    }
    function No-Baje {
        Remove-Item -LiteralPath $nuevo -Recurse -Force -ErrorAction SilentlyContinue
        $libres = try { (New-Object System.IO.DriveInfo ([System.IO.Path]::GetPathRoot($destino))).AvailableFreeSpace } catch { 1GB }
        if ($libres -lt 100MB) { Decir (T "El disco est${a} lleno: Atajo necesita unos 100 MB libres." 'The disk is full: Atajo needs about 100 MB free.') 'Red' }
        else { Decir (T "No pude bajar Atajo. Revisa tu conexi${o}n a internet y corre otra vez este comando." "I couldn't download Atajo. Check your internet connection and run this command again.") 'Red' }
        if ($script:atajoDijo) { Decir ((T '  git dijo: ' '  git said: ') + $script:atajoDijo) }
    }

    # Con git: solo si no hay trabajo propio guardado en git. Lo que haya cambiado sin guardar en el programa se aparta.
    function Actualizar-Con-Git([string]$carpeta) {
        function En-Git([string[]]$pide) { return Git-Silencioso (@('-C', $carpeta, '-c', 'core.quotePath=false') + $pide) }
        $env:LC_ALL = 'C'; $env:GIT_TERMINAL_PROMPT = '0'
        if ($terminando) { Remove-Item -LiteralPath (Join-Path $carpeta '.git\index.lock') -Force -ErrorAction SilentlyContinue; En-Git @('merge', '--abort') | Out-Null }
        $r = En-Git @('fetch', '--quiet', 'origin', $rama)
        if ($r.Codigo -ne 0) { $script:atajoDijo = $r.Salida.Trim(); No-Baje; return $false }
        $suya = (En-Git @('symbolic-ref', '-q', '--short', 'HEAD')).Salida.Trim()
        if (($suya -and $suya -ne $rama) -or (En-Git @('rev-list', '--count', 'FETCH_HEAD..HEAD')).Salida.Trim() -ne '0') {
            Decir (T "[aviso] Este Atajo tiene cambios tuyos guardados con git. No toqu${e} nada." "[note] This Atajo has changes of yours saved with git. I haven't touched anything.") 'Yellow'
            Decir (T "  Para traer lo nuevo, ${u}nelo t${u}: git pull origin $rama" "  To bring in the new version, merge it yourself: git pull origin $rama")
            return $false
        }
        $guardado = Apartado $carpeta
        try {
            if (-not (Apartar $carpeta @((En-Git @('diff', '--name-only', 'HEAD')).Salida -split "`n") $guardado)) { return $false }
            Marca $carpeta 'a-medias'
            En-Git @('reset', '-q') | Out-Null; En-Git @('checkout', '-q', '-f', '--', '.') | Out-Null
            $r = En-Git @('merge', '--quiet', '--ff-only', 'FETCH_HEAD')
            if ($r.Codigo -ne 0) {
                # Un archivo suyo se llama igual que uno nuevo del programa: el suyo se aparta
                foreach ($f in @($r.Salida -split "`n" | Where-Object { $_ -match "^`t" } | ForEach-Object { $_.Trim() })) {
                    $de = Join-Path $carpeta $f
                    if (Test-Path -LiteralPath $de -PathType Leaf) { $a = Join-Path $guardado $f; New-Item -ItemType Directory -Force -Path (Split-Path $a) | Out-Null; Move-Item -LiteralPath $de -Destination $a -ErrorAction Stop }
                }
                $r = En-Git @('merge', '--quiet', '--ff-only', 'FETCH_HEAD')
            }
            if ($r.Codigo -ne 0) { En-Git @('reset', '-q') | Out-Null; En-Git @('checkout', '-q', '-f', '--', '.') | Out-Null; No-Puse ((T 'git dijo: ' 'git said: ') + $r.Salida.Trim()); return $false }
        } catch { No-Puse $_.Exception.Message; return $false }
        Remove-Item -LiteralPath (Join-Path $carpeta '.atajo\a-medias') -Force -ErrorAction SilentlyContinue
        if ((Test-Path -LiteralPath $guardado) -and -not $terminando) {
            Decir (T "[aviso] Le hab${i}as cambiado algo al programa. Tu versi${o}n qued${o} en $guardado" "[note] You had changed something in the program. Your version is in $guardado") 'Yellow'
            Decir (T "  Para no perderlo, p${i}dele a Atajo: pasa a mis reglas lo que yo hab${i}a cambiado." '  To keep using it, tell Atajo: move what I had changed into my rules.')
        }
        return $true
    }

    # En ingles, el kit se ve cambiado: se vuelve al espanol para actualizar y luego se regresa.
    function Kit-En-Espanol([string]$carpeta) { if (Ingles-Activo $carpeta) { Marca $carpeta 'en-ingles'; if ($hayNode) { Poner-Idioma $carpeta 'es' 'solo-kit' } } }
    function Kit-En-Ingles([string]$carpeta) {
        if ($hayNode -and (Ingles-Activo $carpeta)) { Poner-Idioma $carpeta 'en' 'solo-kit'; Remove-Item -LiteralPath (Join-Path $carpeta '.atajo\en-ingles') -Force -ErrorAction SilentlyContinue }
    }

    # 3. Ya hay uno, o quedo a medias?
    $yaEsta = [bool]($env:ATAJO_DE -and (Esta-En $destino $env:ATAJO_DE))
    Paso 'atajo'
    if ($yaEsta) {
        # Se queda en la carpeta donde lo sacaron: solo le faltan sus piezas
        if (-not $idiomaPedido -and (Ingles-Activo $destino)) { $enIngles = $true }
        $yaTeniaDatos = Con-Lo-Suyo $destino
    } elseif ((Es-De-Atajo $destino) -or (A-Medias $destino)) {
        if (-not $idiomaPedido -and (Ingles-Activo $destino)) { $enIngles = $true }
        # El Node que ya se habia bajado aqui
        if (-not $hayNode -and (Test-Path -LiteralPath (Join-Path $destino '.atajo\node\node.exe'))) { $env:Path = (Join-Path $destino '.atajo\node') + ';' + $env:Path; $hayNode = $true }
        $yaTeniaDatos = Con-Lo-Suyo $destino
        if (A-Medias $destino) {
            $terminando = $true; Marca $destino 'a-medias'
            Decir (T "La vez pasada la instalaci${o}n se cort${o}. La termino." "Last time the install was cut short. I'll finish it.")
        } else {
            Decir (T "Atajo ya est${a} instalado en $destino." "Atajo is already installed in $destino.") 'Yellow'
            # Con un zip viejo se perderia lo nuevo
            if ($env:ATAJO_DE -and (Version-De $env:ATAJO_DE) -lt (Version-De $destino)) { Decir (T "  Y es m${a}s nuevo que este: es el $(Version-De $destino)." "  And it's newer than this one: it's $(Version-De $destino)."); $resp = 'n' }
            if (-not $resp) { $resp = Preguntar (T "${q}Lo actualizo? Lo tuyo no se toca. (S/n)" "Shall I update it? Your things aren't touched. (Y/n)") 's' 'n' }
            if ($resp -notmatch '^[sSyY]') {
                Decir (T "No cambi${e} nada." "I didn't change anything.")
                if ($idiomaPedido) { Poner-Idioma $destino $idiomaPedido; $enIngles = Ingles-Activo $destino }
                Siguientes $destino $yaTeniaDatos
                return $true
            }
        }
        Decir (T "Bajando la versi${o}n nueva. Puede tardar un minuto: no cierres esta ventana." "Downloading the new version. It can take a minute: don't close this window.")
        $tieneGit = Test-Path -LiteralPath (Join-Path $destino '.git')
        if ($tieneGit -and $hayGit -and (Git-Silencioso @('-C', $destino, 'rev-parse', '-q', '--verify', 'HEAD')).Codigo -eq 0) {
            Kit-En-Espanol $destino
            if (-not (Actualizar-Con-Git $destino)) { Kit-En-Ingles $destino; return $false }
        } else {
            if (-not (Bajar $nuevo (-not $tieneGit))) { No-Baje; return $false }
            Kit-En-Espanol $destino
            if (-not (Poner-Encima $destino $nuevo)) { Kit-En-Ingles $destino; Remove-Item -LiteralPath $nuevo -Recurse -Force -ErrorAction SilentlyContinue; return $false }
        }
        Juntar-Datos $destino
        $nuevos = Crear-Datos $destino
        $idiomaFinal = if ($idiomaPedido) { $idiomaPedido } elseif (Ingles-Activo $destino) { 'en' } else { '' }
        if (-not $terminando -or $yaTeniaDatos) {
            Paso 'node'
            $hayNode = Poner-Node $destino
            if ($idiomaFinal) { Poner-Idioma $destino $idiomaFinal; $enIngles = Ingles-Activo $destino }
            Ocultar-Internas $destino
            Decir (T "[ok] Atajo qued${o} actualizado. Lo tuyo no se toc${o}." "[ok] Atajo is up to date. Your things weren't touched.") 'Green'
            Se-Mudo $destino
            if ($nuevos -gt 0 -and $yaTeniaDatos) { Decir (T "[ok] Archivos nuevos para tus carpetas: $nuevos." "[ok] New files for your folders: $nuevos.") 'Green' }
            Siguientes $destino $yaTeniaDatos
            Paso 'fin'
            return $true
        }
        $idiomaPedido = $idiomaFinal
    } else {
        # 4. Desde cero
        if ($env:ATAJO_DE) { Decir (T "Paso Atajo a $destino. Es un momento: no cierres esta ventana." "Moving Atajo to $destino. Just a moment: don't close this window.") }
        else { Decir (T "Bajando Atajo en $destino. Puede tardar un minuto: no cierres esta ventana." "Downloading Atajo to $destino. It can take a minute: don't close this window.") }
        if (-not (Bajar $nuevo)) { No-Baje; return $false }
        if (-not (Poner-Encima $destino $nuevo)) { return $false }
    }

    # 5. Tus datos: se crean desde plantillas/datos (fuera de git)
    Crear-Datos $destino | Out-Null
    Paso 'node'
    $hayNode = Poner-Node $destino
    if ($idiomaPedido -eq 'en') { Poner-Idioma $destino 'en' }
    Ocultar-Internas $destino
    if (Test-Path -LiteralPath (Join-Path $destino 'my-stuff')) { Decir "[ok] Your folders: inbox (what you give it), deliverables (what you get) and my-stuff. They're only yours." 'Green' }
    else { Decir (T '[ok] Tus carpetas: bandeja (lo que le das), entregas (lo que recibes) y mis-cosas. Son solo tuyas.' "[ok] Your folders: bandeja (what you give it), entregas (what you get) and mis-cosas. They're only yours.") 'Green' }

    Decir ''
    Decir (T "[ok] Atajo qued${o} instalado." '[ok] Atajo is installed.') 'Green'
    Se-Mudo $destino
    Paso 'icono'
    $conIcono = Poner-Icono $destino
    Siguientes $destino ([bool]$yaTeniaDatos) $conIcono
    Paso 'fin'
    if ((Tiene 'claude') -and (Preguntar (T "${q}Lo abro ya? (S/n)" 'Open it now? (Y/n)') 's' 'n') -notmatch '^(n|no)$') { $script:atajoAbrir = Join-Path $destino 'Atajo.cmd' }
    return $true
}

$atajoAbrir = ''
$atajoOk = Install-Atajo
# Fuera de la funcion, para que Claude Code reciba la pantalla completa.
if ($atajoAbrir) { & $atajoAbrir }
if ($PSCommandPath -and -not $atajoOk) { exit 1 }
