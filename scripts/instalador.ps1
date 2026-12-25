# La ventana para instalar Atajo con doble clic en Windows. La abre Atajo.cmd. Por debajo corre scripts\instalar.ps1, el mismo de la consola.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\instalador.ps1
#     sin nada           la abre aparte, sin consola, y sale con 0 cuando ya se ve. Con 1 si no se pudo: Atajo.cmd sigue por la consola
#     -Foto <carpeta>    no abre nada: deja una imagen de cada pantalla, en los dos idiomas y los dos temas (o los de -Temas)
#
#   $env:ATAJO_DE        carpeta de Atajo ya descomprimida (por defecto, esta)
#   $env:ATAJO_VENTANA   "aqui": se queda en esta carpeta y solo se le ponen las piezas que falten
#
# Lo que dice esta en plantillas\instalador\textos.json y como se ve, en plantillas\instalador\ventana.xaml.
# No instala nada hasta que la persona oprime Instalar. Este archivo es ASCII a proposito: ver scripts/instalar.ps1.
# Hasta que la ventana se ve se usa .NET y no comandos de PowerShell: cargarlos por primera vez en un computador tarda varios segundos.
param([switch]$Dentro, [string]$Foto = '', [string]$Temas = 'claro oscuro')

$ErrorActionPreference = 'Stop'
$raiz = [System.IO.Path]::GetDirectoryName($PSScriptRoot)
$PS = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
function Unir([string]$a, [string]$b) { return [System.IO.Path]::Combine($a, $b) }
$deEste = if ($env:ATAJO_DE) { $env:ATAJO_DE } else { $raiz }

if (-not $Dentro -and -not $Foto) {
    $env:ATAJO_SENAL = Unir ([System.IO.Path]::GetTempPath()) "atajo-ventana-$PID.txt"
    try {
        [System.IO.File]::Delete($env:ATAJO_SENAL)
        $i = [System.Diagnostics.ProcessStartInfo]::new($PS, "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Dentro"); $i.WindowStyle = 'Hidden'; $i.UseShellExecute = $true
        $p = [System.Diagnostics.Process]::Start($i)
    } catch { exit 1 }
    for ($n = 0; $n -lt 400; $n++) {
        $termino = $p.HasExited # se pregunta antes de mirar la senal: pudo ponerla y terminar
        if ([System.IO.File]::Exists($env:ATAJO_SENAL)) { try { [System.IO.File]::Delete($env:ATAJO_SENAL) } catch { }; exit 0 }
        if ($termino) { exit 1 }
        [System.Threading.Thread]::Sleep(75)
    }
    try { $p.Kill() } catch { }
    exit 1
}

# Dos dobles clics seguidos abren una sola: el segundo trae al frente la que ya esta. Si esa no contesta, se abre otra
$sola = $false
if (-not $Foto) {
    $candado = [System.Threading.Mutex]::new($true, 'Local\AtajoInstalador', [ref]$sola)
    $llama = [System.Threading.EventWaitHandle]::new($false, 'AutoReset', 'Local\AtajoInstaladorLlama'); $oye = [System.Threading.EventWaitHandle]::new($false, 'AutoReset', 'Local\AtajoInstaladorOye')
    if (-not $sola) { [void]$llama.Set(); if ($oye.WaitOne(3000)) { [System.IO.File]::WriteAllText($env:ATAJO_SENAL, ''); exit 0 } }
}

# ---- Lo que corre por debajo, sin ventana. Lo que diga se lee al final ----

function Correr([string]$programa, [string]$argumentos, [hashtable]$con = @{}) {
    $i = [System.Diagnostics.ProcessStartInfo]::new($programa, $argumentos)
    $i.UseShellExecute = $false; $i.CreateNoWindow = $true
    $i.RedirectStandardInput = $true; $i.RedirectStandardOutput = $true; $i.RedirectStandardError = $true
    foreach ($k in $con.Keys) { $i.EnvironmentVariables[$k] = "$($con[$k])" }
    $p = [System.Diagnostics.Process]::Start($i)
    return @{ Proceso = $p; Sale = $p.StandardOutput.ReadToEndAsync(); Falla = $p.StandardError.ReadToEndAsync(); Empezo = [DateTime]::Now }
}
function Correr-Guion([string]$guion, [hashtable]$con) {
    return Correr $PS "-NoProfile -ExecutionPolicy Bypass -File `"$guion`"" $con
}
function Correr-Claude([string]$argumentos) {
    $c = $script:hay.claude
    if ($c -like '*.ps1' -and (Test-Path -LiteralPath ($c -replace '\.ps1$', '.cmd'))) { $c = $c -replace '\.ps1$', '.cmd' }
    if ($c -like '*.exe') { return Correr $c $argumentos }
    return Correr "$env:SystemRoot\System32\cmd.exe" "/d /s /c `"`"$c`" $argumentos`""
}
# Lo que dijo, ya terminado. Si algo suyo se quedo abierto, no se espera
function Lo-Que-Dijo($h) {
    $partes = foreach ($t in @($h.Sale, $h.Falla)) { if ($t.Wait(800)) { $t.Result } }
    return ($partes -join "`n")
}
function Parar-Lo($h) {
    if ($h -and -not $h.Proceso.HasExited) { try { (Correr "$env:SystemRoot\System32\taskkill.exe" "/T /F /PID $($h.Proceso.Id)").Proceso.WaitForExit(5000) | Out-Null } catch { } }
}

# ---- Que hay en este computador. Lo mira el mismo instalador ----

$aqui = $env:ATAJO_VENTANA -eq 'aqui'
function Leer-Lo-Que-Hay([string]$dijo) {
    $h = @{ claude = ''; donde = (Unir $HOME 'atajo'); version = ''; esta = ''; suyo = ''; ingles = '' }
    foreach ($l in $dijo -split "`r?`n") { if ($l -match '^(claude|donde|version|esta|suyo|ingles)=(.*)$') { $h[$Matches[1]] = $Matches[2].Trim() } }
    return $h
}
function Mirar {
    $con = @{ ATAJO_MIRAR = '1'; ATAJO_DE = $deEste }
    if ($aqui) { $con.ATAJO_DESTINO = $raiz } elseif ($env:ATAJO_DESTINO) { $con.ATAJO_DESTINO = $env:ATAJO_DESTINO }
    return Correr-Guion (Unir $PSScriptRoot 'instalar.ps1') $con
}
$mirando = if (-not $Foto) { Mirar }

# ---- La ventana ----

foreach ($n in 'WindowsBase', 'PresentationCore', 'PresentationFramework', 'System.Web.Extensions') { [System.Reflection.Assembly]::Load("$n, Version=4.0.0.0, Culture=neutral, PublicKeyToken=31bf3856ad364e35") | Out-Null }
$suya = Unir $raiz 'plantillas\instalador'
$textos = [System.Web.Script.Serialization.JavaScriptSerializer]::new().DeserializeObject([System.IO.File]::ReadAllText((Unir $suya 'textos.json'), [System.Text.Encoding]::UTF8))
$idioma = if (@('es', 'en') -contains $env:ATAJO_IDIOMA) { $env:ATAJO_IDIOMA } elseif ([System.Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName -eq 'es') { 'es' } else { 'en' }
$escogio = $false

$claros = @{ Fondo = '#FFFFFF'; Panel = '#F6F4EF'; Tarjeta = '#FFFFFF'; Borde = '#D9D5CA'; Letra = '#14171D'; Apagado = '#565A63'; Verde = '#0A7450'; SobreVerde = '#FFFFFF'; FondoVerde = '#D9F2E6'; Ambar = '#855600'; Azul = '#1A5BA8' }
$oscuros = @{ Fondo = '#0E1117'; Panel = '#141922'; Tarjeta = '#1B212B'; Borde = '#2C3440'; Letra = '#F3EFE6'; Apagado = '#B6B3AA'; Verde = '#3FD29A'; SobreVerde = '#0A0C11'; FondoVerde = '#12382B'; Ambar = '#FFCF5C'; Azul = '#9CCBFF' }
function En-Oscuro { return [Microsoft.Win32.Registry]::GetValue('HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize', 'AppsUseLightTheme', 1) -eq 0 }

$ventana = [System.Windows.Markup.XamlReader]::Parse([System.IO.File]::ReadAllText((Unir $suya 'ventana.xaml'), [System.Text.Encoding]::UTF8))
$x = @{}
foreach ($n in 'Todo', 'Cuerpo', 'Titulo', 'Dice', 'Piezas', 'FilaClaude', 'FilaAtajo', 'FilaIcono', 'MarcaClaude', 'MarcaAtajo', 'MarcaIcono', 'NombreClaude', 'NombreAtajo', 'NombreIcono', 'DiceClaude', 'DiceAtajo', 'DiceIcono',
    'Plan', 'DicePlan', 'VerPlan', 'SinAdmin', 'Codigo', 'DiceCodigo', 'ElCodigo', 'Pasos', 'Paso1', 'Paso2', 'Paso3', 'Ayuda', 'Pie', 'Si', 'No', 'Ejemplo', 'EjemploTitulo', 'EjemploPide', 'EjemploPara', 'EjemploDice', 'EjemploBoton',
    'Confia', 'ConfiaTitulo', 'ConfiaPregunta', 'ConfiaNo', 'ConfiaSi', 'ConfiaDice', 'Idioma', 'Minimizar', 'Cerrar') { $x[$n] = $ventana.FindName($n) }

function Pintar([hashtable]$colores) {
    foreach ($k in $colores.Keys) { $ventana.Resources[$k] = [System.Windows.Media.SolidColorBrush]::new([System.Windows.Media.ColorConverter]::ConvertFromString($colores[$k])) }
}
function Ver($que, [bool]$si) { $que.Visibility = if ($si) { 'Visible' } else { 'Collapsed' } }
function Con([string]$cual, [hashtable]$datos = @{}) {
    if ($Foto -and -not $textos[$idioma].ContainsKey($cual)) { throw "falta el texto $cual en $idioma" }
    $t = "$($textos[$idioma][$cual])"
    foreach ($k in $datos.Keys) { $t = $t.Replace("{$k}", "$($datos[$k])") }
    return $t
}
function Marcar([string]$pieza, [string]$como, [string]$dice) {
    $x["Marca$pieza"].Tag = $como
    if ($x["Dice$pieza"].Text -ne $dice) { $x["Dice$pieza"].Text = $dice }
}

$fase = ''       # nuevo, ya, aldia, falta, haciendo, parar, mirando-cuenta, cuenta, espera, listo, mal
$causa = ''      # de mal: claude, internet, disco, abierto, otra
$detalle = ''
$conCuenta = $false
$noQuedo = $false
$primeraVez = $true
$cual = 0

function Poner-Ejemplo {
    $lista = $textos[$idioma]['ejemplos']; $e = $lista[$script:cual % $lista.Count]
    $x.EjemploPide.Text = $e[0]; $x.EjemploPara.Text = $e[1]; $x.EjemploDice.Text = $e[2]; $x.EjemploBoton.Text = $e[3]
}
function Pantalla([string]$f) {
    $script:fase = $f
    $datos = @{ donde = $hay.donde }
    $entrada = @('nuevo', 'ya', 'aldia', 'falta') -contains $f
    $ventana.Title = Con 'ventana'
    $x.Idioma.Content = Con 'otro_idioma'
    foreach ($b in 'Minimizar', 'Cerrar') { $x[$b].ToolTip = Con $b.ToLower(); [System.Windows.Automation.AutomationProperties]::SetName($x[$b], (Con $b.ToLower())) }

    # titulo y frase de cada momento
    $t, $d = switch ($f) {
        'haciendo'       { 'haciendo_titulo', 'haciendo_dice' }
        'mirando-cuenta' { 'haciendo_titulo', 'haciendo_dice' }
        'parar'          { 'parar_titulo', 'parar_dice' }
        'cuenta'         { 'cuenta_titulo', $(if ($noQuedo) { 'cuenta_no' } else { 'cuenta_dice' }) }
        'espera'         { 'cuenta_espera_titulo', 'cuenta_espera_dice' }
        'listo'          { $(if ($alDia) { 'listo_titulo_aldia' } elseif ($aqui) { 'listo_titulo_aqui' } else { 'listo_titulo' }), $(if ($alDia) { 'listo_dice_aldia' } else { 'listo_dice' }) }
        'mal'            { $(if ($causa -eq 'claude') { 'mal_claude_titulo' } else { 'mal_titulo' }), "mal_$causa" }
        default          { "${f}_titulo", "${f}_dice" }
    }
    $x.Titulo.Text = Con $t; $x.Dice.Text = Con $d $datos

    # las piezas
    Ver $x.Piezas (@('nuevo', 'ya', 'falta', 'haciendo', 'mirando-cuenta', 'parar') -contains $f)
    Ver $x.FilaIcono (-not $alDia)
    $x.NombreClaude.Text = Con 'claude'; $x.NombreAtajo.Text = Con 'atajo'; $x.NombreIcono.Text = Con 'icono'
    if ($entrada) {
        if ($hay.claude) { Marcar 'Claude' 'hecho' (Con 'claude_esta') } else { Marcar 'Claude' '' (Con 'claude_dice') }
        Marcar 'Atajo' '' $(if ($aqui) { Con 'atajo_aqui' } else { Con 'atajo_dice' })
        Marcar 'Icono' '' (Con 'icono_dice')
    }
    Ver $x.Plan (@('nuevo', 'falta') -contains $f)
    $x.DicePlan.Text = Con 'plan'; $x.VerPlan.Content = Con 'plan_ver'; $x.SinAdmin.Text = Con $(if ($f -eq 'falta') { 'falta_otra' } else { 'sin_admin' })

    # la cuenta, los pasos de la primera vez y la ayuda
    Ver $x.Codigo ($f -eq 'espera'); $x.DiceCodigo.Text = Con 'cuenta_codigo'
    Ver $x.Pasos ($f -eq 'listo' -and -not $alDia)
    $x.Paso1.Text = Con 'listo_1'; $x.Paso3.Text = Con 'listo_3'
    $x.Paso2.Text = Con $(if (-not $primeraVez) { 'listo_2_corto' } elseif ($conCuenta) { 'listo_2' } else { 'listo_2_cuenta' })
    Ver $x.Ayuda ($f -eq 'mal'); $x.Ayuda.Content = Con 'ayuda'

    # los botones
    $si, $no = switch ($f) {
        'nuevo'  { 'nuevo_boton', 'ahora_no' }
        'ya'     { 'ya_boton', 'ahora_no' }
        'falta'  { 'falta_boton', 'ahora_no' }
        'aldia'  { 'abrir', 'cerrar' }
        'parar'  { 'parar_no', 'parar_si' }
        'cuenta' { 'cuenta_boton', 'cuenta_despues' }
        'espera' { 'cuenta_seguir', 'cuenta_otra_vez' }
        'listo'  { 'abrir', '' }
        'mal'    { 'otra_vez', 'copiar' }
        default  { '', 'parar' }
    }
    Ver $x.Si ([bool]$si -and $f -ne 'espera'); if ($si) { $x.Si.Content = Con $si }
    Ver $x.No ([bool]$no); if ($no) { $x.No.Content = Con $no }

    # a la derecha: como se le pide algo o, al final, la ultima pantalla de Claude Code
    $dibujo = $f -eq 'listo' -and -not $alDia
    Ver $x.Confia $dibujo; Ver $x.Ejemplo (-not $dibujo)
    $x.EjemploTitulo.Text = Con 'ejemplo_titulo'; Poner-Ejemplo
    $c = $textos[$idioma]['confia']
    $x.ConfiaTitulo.Text = Con 'confia_titulo'; $x.ConfiaPregunta.Text = $c[0]; $x.ConfiaNo.Text = '  ' + $c[1]; $x.ConfiaSi.Text = [char]0x276F + ' ' + $c[2]; $x.ConfiaDice.Text = Con 'confia_dice'
}
function Entrada {
    if ($aqui) { return 'falta' }
    if (-not $hay.version) { return 'nuevo' }
    if ($hay.suyo -and [version]$hay.version -ge [version]$hay.esta) { return 'aldia' }
    return 'ya'
}

# ---- Solo las fotos: cada pantalla, sin abrir nada. Dice tambien si algo no cabe ----

if ($Foto) {
    New-Item -ItemType Directory -Force -Path $Foto | Out-Null
    $hay = @{ claude = ''; donde = 'C:\Users\Marta Ospina\atajo'; version = ''; esta = '1.0.0'; suyo = ''; ingles = '' }
    $medidas = @()
    # Sin una ventana de verdad, WPF no vuelve a medir lo que cambio: se le pide pieza por pieza
    function Remedir($que) {
        if ($que -is [System.Windows.UIElement]) { $que.InvalidateMeasure() }
        for ($n = 0; $n -lt [System.Windows.Media.VisualTreeHelper]::GetChildrenCount($que); $n++) { Remedir ([System.Windows.Media.VisualTreeHelper]::GetChild($que, $n)) }
    }
    foreach ($idioma in 'es', 'en') {
        foreach ($tema in $Temas -split ' ') {
            Pintar $(if ($tema -eq 'claro') { $claros } else { $oscuros })
            foreach ($f in 'nuevo', 'nuevo-con-claude', 'ya', 'aldia', 'falta', 'haciendo', 'parar', 'cuenta', 'cuenta-no', 'espera', 'listo', 'listo-sin-cuenta', 'listo-aldia', 'mal-claude', 'mal-internet', 'mal-disco', 'mal-abierto', 'mal-otra') {
                $hay.claude = if ($f -eq 'nuevo-con-claude') { 'claude.exe' } else { '' }
                $alDia = @('ya', 'listo-aldia') -contains $f; $aqui = $f -eq 'falta'; $noQuedo = $f -eq 'cuenta-no'; $conCuenta = $f -ne 'listo-sin-cuenta'
                $causa = if ($f -like 'mal-*') { $f.Substring(4) } else { '' }
                $cual = $medidas.Count
                Pantalla ($f -replace '^(nuevo|cuenta|listo|mal)-.*$', '$1')
                if ($f -eq 'haciendo') { Marcar 'Claude' 'hecho' (Con 'listo'); Marcar 'Atajo' 'haciendo' (Con 'node_mb' @{ mb = 21 }); Marcar 'Icono' '' (Con 'espera') }
                $tam = New-Object System.Windows.Size 840, 540
                Remedir $x.Todo
                $x.Todo.Measure($tam); $x.Todo.Arrange((New-Object System.Windows.Rect $tam)); $x.Todo.UpdateLayout()
                $x.Cuerpo.Measure((New-Object System.Windows.Size $x.Cuerpo.ActualWidth, ([double]::PositiveInfinity)))
                $cabe = [System.Windows.Controls.Primitives.LayoutInformation]::GetLayoutSlot($x.Cuerpo).Height
                $lado = @($x.Ejemplo, $x.Confia | Where-Object { $_.Visibility -eq 'Visible' })[0]
                $medidas += "$f-$idioma-$tema`t$([int]$x.Cuerpo.DesiredSize.Height)`t$([int]$cabe)`t$([int]$lado.DesiredSize.Height)"
                Remedir $x.Todo; $x.Todo.Measure($tam); $x.Todo.Arrange((New-Object System.Windows.Rect $tam)); $x.Todo.UpdateLayout()
                $b = New-Object System.Windows.Media.Imaging.RenderTargetBitmap 1260, 810, 144, 144, ([System.Windows.Media.PixelFormats]::Pbgra32)
                $b.Render($x.Todo)
                $png = New-Object System.Windows.Media.Imaging.PngBitmapEncoder; $png.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($b))
                $s = [System.IO.File]::Create((Join-Path $Foto "$f-$idioma-$tema.png")); $png.Save($s); $s.Close()
            }
        }
    }
    [System.IO.File]::WriteAllLines((Join-Path $Foto 'medidas.txt'), [string[]]$medidas)
    exit 0
}

# ---- De verdad ----

$alDia = $false
$trabajo = $null; $pasos = Unir ([System.IO.Path]::GetTempPath()) "atajo-pasos-$PID.txt"
$parando = $false; $antesMb = -1; $quieto = 0
$reloj = [System.Windows.Threading.DispatcherTimer]::new(); $reloj.Interval = [TimeSpan]::FromMilliseconds(300)
$cambio = [System.Windows.Threading.DispatcherTimer]::new(); $cambio.Interval = [TimeSpan]::FromSeconds(9)
$oido = [System.Windows.Threading.DispatcherTimer]::new(); $oido.Interval = [TimeSpan]::FromMilliseconds(500)

function Abrir-Pagina([string]$url) { if ($env:ATAJO_ABRIR_SIMULAR) { [System.IO.File]::AppendAllText("$pasos.abrio", "$url`n") } else { Start-Process $url } }
function Donde-Claude {
    foreach ($d in @("$env:USERPROFILE\.local\bin", "$env:APPDATA\npm") + "$env:Path".Split(';')) {
        foreach ($e in '.exe', '.cmd') { try { $c = Unir $d.Trim().Trim('"') "claude$e"; if ($d.Trim() -and [System.IO.File]::Exists($c)) { return $c } } catch { } }
    }
    return ''
}
# Un Claude Code que ya se ha usado solo pregunta por la carpeta. Se mira si ya paso por ahi, y nada mas
function Sin-Estrenar {
    $casa = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { $env:USERPROFILE }
    try { return [System.IO.File]::ReadAllText((Join-Path $casa '.claude.json')) -notmatch '"hasCompletedOnboarding"\s*:\s*true' } catch { return $true }
}
function Mb([string]$carpeta, [string]$cuales) {
    $mb = 0; try { foreach ($f in [System.IO.Directory]::GetFiles($carpeta, $cuales)) { $mb = [Math]::Max($mb, [Math]::Floor([System.IO.FileInfo]::new($f).Length / 1MB)) } } catch { }
    return [int]$mb
}

function Empezar {
    if ($mirando) {
        # Oprimio antes de saber que ya tiene uno en otra parte: se le dice, y decide
        Saber-Que-Hay; $f = Entrada
        if ($f -ne $fase) { $script:alDia = $f -eq 'ya'; Pantalla $f; return }
    }
    Remove-Item -LiteralPath $pasos -Force -ErrorAction SilentlyContinue
    $script:causa = ''; $script:antesMb = -1; $script:quieto = 0
    $con = @{ ATAJO_MIRAR = ''; ATAJO_SIN_PREGUNTAS = '1'; ATAJO_ACTUALIZAR = 's'; ATAJO_CLAUDE = 's'; ATAJO_NODE = 's'; ATAJO_DE = $deEste; ATAJO_DESTINO = $hay.donde; ATAJO_PASOS = $pasos }
    if (-not $env:ATAJO_ICONO) { $con.ATAJO_ICONO = 's' }
    $con.ATAJO_IDIOMA = if ($escogio -or -not $hay.version) { $idioma } else { '' }
    Marcar 'Claude' $(if ($hay.claude) { 'hecho' } else { '' }) $(if ($hay.claude) { Con 'claude_esta' } else { Con 'espera' })
    Marcar 'Atajo' '' (Con 'espera'); Marcar 'Icono' '' (Con 'espera')
    Pantalla 'haciendo'
    $script:trabajo = Correr-Guion (Join-Path $PSScriptRoot 'instalar.ps1') $con
    $trabajo.Proceso.StandardInput.Close()
    $reloj.Start()
}
function Avance {
    $van = @(); try { $van = @([System.IO.File]::ReadAllLines($pasos)) } catch { }
    $va = if ($van.Count) { $van[-1] } else { '' }
    if ($van -contains 'claude-listo') { Marcar 'Claude' 'hecho' (Con $(if ($van -contains 'claude') { 'listo' } else { 'claude_esta' })) }
    elseif ($van -contains 'claude-no') { Marcar 'Claude' 'mal' (Con 'mal_claude_titulo') }
    elseif ($va -eq 'claude') {
        $mb = Mb "$env:USERPROFILE\.claude\downloads" 'claude-*.exe'
        # Si dejo de crecer, o ya no esta, es que lo esta poniendo en su sitio
        $script:quieto = if ($antesMb -gt 0 -and $mb -le $antesMb) { $quieto + 1 } else { 0 }; if ($mb) { $script:antesMb = $mb }
        Marcar 'Claude' 'haciendo' $(if ($quieto -gt 12 -or ($quieto -and -not $mb)) { Con 'poniendo' } elseif (-not $mb) { Con 'bajando' } else { Con 'bajando_mb' @{ mb = $mb } })
    }
    if (@('icono', 'fin') -contains $va) { Marcar 'Atajo' 'hecho' (Con 'listo') }
    elseif ($va -eq 'node' -and ($mb = Mb (Unir $hay.donde '.atajo\node-bajando') '*.zip')) { Marcar 'Atajo' 'haciendo' (Con 'node_mb' @{ mb = $mb }) }
    elseif (@('atajo', 'node', 'claude-listo', 'claude-no') -contains $va) { Marcar 'Atajo' 'haciendo' (Con 'poniendo') }
    if ($va -eq 'fin') { Marcar 'Icono' 'hecho' (Con 'listo') } elseif ($va -eq 'icono') { Marcar 'Icono' 'haciendo' (Con 'poniendo') }
    return $van
}
function Quedo {
    $van = Avance
    $script:detalle = (Lo-Que-Dijo $trabajo).Replace($HOME, '~')
    $script:hay.claude = Donde-Claude
    if ($trabajo.Proceso.ExitCode -ne 0 -or $van -notcontains 'fin') {
        $script:causa = switch -Regex ($detalle) { 'disco est|disk is full' { 'disco'; break } 'abiertos en otro programa|open in another program' { 'abierto'; break } 'No pude bajar|couldn''t download' { 'internet'; break } default { 'otra' } }
        Pantalla 'mal'; return
    }
    if (-not $hay.claude) { $script:causa = 'claude'; Pantalla 'mal'; return }
    $script:primeraVez = Sin-Estrenar
    Pantalla 'mirando-cuenta'
    $script:trabajo = Correr-Claude 'auth status'
    $reloj.Start()
}
function Entrar {
    $script:noQuedo = $false; $x.ElCodigo.Text = ''
    Parar-Lo $trabajo
    $script:trabajo = Correr-Claude 'auth login --claudeai'
    Pantalla 'espera'; $reloj.Start()
}
# Lo que dijo el instalador de este computador. Casi siempre es alguien nuevo, y la ventana ya se ve mientras tanto
function Saber-Que-Hay {
    if (-not $script:mirando) { return }
    $mirando.Proceso.WaitForExit(12000) | Out-Null
    $h = Leer-Lo-Que-Hay (Lo-Que-Dijo $mirando); $script:mirando = $null
    if (-not $h.claude) { $h.claude = Donde-Claude }
    $script:hay = $h
    if ($h.ingles -and -not $escogio) { $script:idioma = 'en' }
}
function Latir {
    if (@('nuevo', 'falta') -contains $fase) {
        if ($mirando.Proceso.HasExited) { $reloj.Stop(); Saber-Que-Hay; $f = Entrada; $script:alDia = $f -eq 'ya'; Pantalla $f }
        return
    }
    $yaNo = $trabajo.Proceso.HasExited
    switch ($fase) {
        { @('haciendo', 'parar') -contains $_ } { if ($yaNo) { $reloj.Stop(); Quedo } elseif ($_ -eq 'haciendo') { Avance | Out-Null }; break }
        'mirando-cuenta' {
            if (-not $yaNo -and ([DateTime]::Now - $trabajo.Empezo).TotalSeconds -lt 20) { break }
            $reloj.Stop(); $script:conCuenta = $yaNo -and $trabajo.Proceso.ExitCode -eq 0; Parar-Lo $trabajo
            Pantalla $(if ($conCuenta) { 'listo' } else { 'cuenta' }); break
        }
        'espera' {
            if (-not $yaNo) { break }
            $reloj.Stop(); $script:conCuenta = $trabajo.Proceso.ExitCode -eq 0; $script:noQuedo = -not $conCuenta
            Pantalla $(if ($conCuenta) { 'listo' } else { 'cuenta' }); $ventana.Activate() | Out-Null
        }
    }
}
function Abrir-Atajo {
    foreach ($v in 'ATAJO_DE', 'ATAJO_VENTANA', 'ATAJO_SENAL') { Remove-Item "env:$v" -ErrorAction SilentlyContinue }
    Start-Process -FilePath (Join-Path $hay.donde 'Atajo.cmd') -WorkingDirectory $hay.donde
    $ventana.Close()
}
# Un error de esta ventana no la deja muda: se dice y se puede copiar
function Con-Cuidado([scriptblock]$hacer) {
    try { & $hacer } catch { $reloj.Stop(); $script:detalle = ("$_`n$($_.ScriptStackTrace)").Replace($HOME, '~'); $script:causa = 'otra'; Pantalla 'mal' }
}

$x.Si.Add_Click({ Con-Cuidado {
    switch ($fase) {
        { @('nuevo', 'ya', 'falta', 'mal') -contains $_ } { $reloj.Stop(); if ($_ -eq 'ya') { $script:alDia = $true }; Empezar; break }
        { @('aldia', 'listo') -contains $_ } { Abrir-Atajo; break }
        'parar' { Pantalla 'haciendo'; Avance | Out-Null; break }
        'cuenta' { Entrar; break }
        'espera' { $trabajo.Proceso.StandardInput.WriteLine($x.ElCodigo.Text.Trim()); $trabajo.Proceso.StandardInput.Flush(); $x.Si.IsEnabled = $false }
    }
} })
$x.No.Add_Click({ Con-Cuidado {
    switch ($fase) {
        { @('nuevo', 'ya', 'falta', 'aldia') -contains $_ } { $ventana.Close(); break }
        { @('haciendo', 'mirando-cuenta') -contains $_ } { Pantalla 'parar'; break }
        'parar' { $script:parando = $true; $reloj.Stop(); Parar-Lo $trabajo; $ventana.Close(); break }
        'cuenta' { $script:conCuenta = $false; Pantalla 'listo'; break }
        'espera' { Entrar; break }
        'mal' { [System.Windows.Clipboard]::SetText($detalle.Trim()); $x.No.Content = Con 'copiado' }
    }
} })
$x.ElCodigo.Add_TextChanged({ if ($fase -eq 'espera') { Ver $x.Si ([bool]$x.ElCodigo.Text.Trim()); $x.Si.IsEnabled = $true } })
$x.Idioma.Add_Click({ $script:idioma = if ($idioma -eq 'es') { 'en' } else { 'es' }; $script:escogio = $true; Pantalla $fase; if ($fase -eq 'haciendo') { Avance | Out-Null } })
$x.VerPlan.Add_Click({ Abrir-Pagina 'https://claude.com/pricing' })
$x.Ayuda.Add_Click({ Abrir-Pagina ('https://github.com/davidricardobc/atajo/blob/main/docs/' + $(if ($idioma -eq 'es') { 'preguntas.md#no-se-instala-qu%C3%A9-hago' } else { 'faq.md#it-wont-install-what-do-i-do' })) })
$x.Minimizar.Add_Click({ $ventana.WindowState = 'Minimized' })
$x.Cerrar.Add_Click({ $ventana.Close() })
$ventana.Add_KeyDown({ param($quien, $tecla) if ($tecla.Key -eq 'Escape' -and @('nuevo', 'ya', 'falta', 'aldia', 'listo') -contains $fase) { $ventana.Close() } })
$ventana.Add_Closing({ param($quien, $cierre) if (@('haciendo', 'mirando-cuenta') -contains $fase -and -not $parando) { $cierre.Cancel = $true; Pantalla 'parar' } elseif ($fase -eq 'parar' -and -not $parando) { $script:parando = $true; Parar-Lo $trabajo } elseif ($fase -eq 'espera') { Parar-Lo $trabajo } })
$reloj.Add_Tick({ Con-Cuidado { Latir } })
$cambio.Add_Tick({ $script:cual++; Poner-Ejemplo })
function Al-Frente { $ventana.WindowState = 'Normal'; $ventana.Topmost = $true; $ventana.Activate() | Out-Null; $ventana.Topmost = $false }
$oido.Add_Tick({ if ($llama.WaitOne(0)) { $oye.Set() | Out-Null; Al-Frente } })
$ventana.Add_ContentRendered({
    if ($env:ATAJO_SENAL) { [System.IO.File]::WriteAllText($env:ATAJO_SENAL, '') }
    Al-Frente; $x.Si.Focus() | Out-Null
})

Pintar $(if (En-Oscuro) { $oscuros } else { $claros })
# El dibujo se lee completo: si quedara abierto, la copia de paso no se podria borrar al final
try { $ventana.Icon = [System.Windows.Media.Imaging.BitmapFrame]::Create([System.IO.MemoryStream]::new([System.IO.File]::ReadAllBytes((Unir $raiz 'plantillas\icono\atajo.ico'))), 'None', 'OnLoad') } catch { }
if ([System.Windows.SystemParameters]::ClientAreaAnimation) {
    foreach ($m in 'MarcaClaude', 'MarcaAtajo', 'MarcaIcono') {
        $x[$m].ApplyTemplate() | Out-Null
        $gira = [System.Windows.Media.Animation.DoubleAnimation]::new(0, 360, [System.Windows.Duration]::new([TimeSpan]::FromSeconds(1.1))); $gira.RepeatBehavior = [System.Windows.Media.Animation.RepeatBehavior]::Forever
        $x[$m].Template.FindName('Gira', $x[$m]).RenderTransform = [System.Windows.Media.RotateTransform]::new()
        $x[$m].Template.FindName('Gira', $x[$m]).RenderTransform.BeginAnimation([System.Windows.Media.RotateTransform]::AngleProperty, $gira)
    }
}
$hay = Leer-Lo-Que-Hay ''; $hay.claude = Donde-Claude
if ($aqui) { $hay.donde = $raiz }
# A quien ya tiene uno se le espera un momento, para no decirle una cosa y luego otra
if (-not $aqui -and [System.IO.File]::Exists((Unir $hay.donde 'kit.json'))) { Saber-Que-Hay }
$f = Entrada; $alDia = $f -eq 'ya'
Pantalla $f
$cambio.Start(); $oido.Start(); if ($mirando) { $reloj.Start() }
$ventana.ShowDialog() | Out-Null
$cambio.Stop(); $reloj.Stop(); $oido.Stop()
Remove-Item -LiteralPath $pasos -Force -ErrorAction SilentlyContinue
# La copia que se saco del zip era de paso. Se reconoce por el nombre: la carpeta temporal puede venir en nombre corto (MARTAO~1)
$dePaso = Unir ([System.IO.Path]::GetTempPath()) 'atajo-instalador'
if ($deEste -like '*\atajo-instalador\x\*') { Remove-Item -LiteralPath $dePaso -Recurse -Force -ErrorAction SilentlyContinue }
if ($sola) { $candado.ReleaseMutex() }
exit 0
