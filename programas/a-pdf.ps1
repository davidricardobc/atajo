# Pasa a PDF, con Word de verdad y sin mostrar nada, cada Word de una carpeta: asi se sabe cuantas hojas salen de la impresora.
#   -File a-pdf.ps1 <carpeta con .docx> <carpeta para los .pdf>
# Abre su propio Word, solo para leer, y anota su numero en word.pid por si hay que cerrarlo desde afuera.
param([string]$Carpeta, [string]$Pdfs)
$faltan = @(Get-ChildItem -LiteralPath $Carpeta -Filter *.docx | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Pdfs ($_.BaseName + '.pdf'))) })
if (-not $faltan.Count) { 'nada nuevo'; exit 0 }
$antes = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object Id)
$w = New-Object -ComObject Word.Application
$mio = @(Get-Process WINWORD -ErrorAction SilentlyContinue | Where-Object { $antes -notcontains $_.Id })
if ($mio.Count -eq 1) { [IO.File]::WriteAllText((Join-Path $Pdfs 'word.pid'), "$($mio[0].Id)") }
$w.Visible = $false
$w.DisplayAlerts = 0
$bien = 0
try {
  foreach ($f in $faltan) {
    try {
      $d = $w.Documents.Open($f.FullName, $false, $true)
      [string]$sale = "$Pdfs\$($f.BaseName).pdf" # texto simple: con lo que devuelve Join-Path, Word se queda esperando para siempre
      $d.ExportAsFixedFormat($sale, 17)
      $d.Close($false)
      $bien++
    } catch { "no abre: $($f.BaseName)" }
  }
} finally { $w.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($w); Remove-Item -LiteralPath (Join-Path $Pdfs 'word.pid') -ErrorAction SilentlyContinue }
"$bien de $($faltan.Count)"
