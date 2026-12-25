// Un PDF que pide clave, como el extracto del banco. La persona la escribe en una ventana de su computador: no pasa por Claude, no
// sale en ninguna parte y no se guarda. Lo que dice el PDF queda abierto unas horas en .atajo/abiertos, para leerlo por partes, y
// después se borra solo.
//
// El programa de la ventana es fijo: el nombre del archivo viaja aparte, en una variable, y la clave vuelve por un tubo entre los dos.
// Para las pruebas, ATAJO_CLAVES trae lo que la persona "escribe", una tras otra y separadas por |, y no se abre nada.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { desdeElCelular, deWindows, simulado } from './abrir.mjs';
import { rutaRelativa } from './comun.mjs';
import { di } from './idiomas.mjs';
import { leerDoc } from './leer-doc.mjs';
import { enSuTrato } from './persona.mjs';

const DURA = 12 * 3600_000;
const ESPERA = 10 * 60_000; // una ventana olvidada se cierra sola
const carpeta = (raiz) => path.join(raiz, '.atajo', 'abiertos');
/** Dónde queda lo que dice ese archivo. Si el archivo cambia, es otro. */
const suCopia = (raiz, ruta) => {
  const { size, mtimeMs } = fs.statSync(ruta);
  return path.join(
    carpeta(raiz),
    `${crypto
      .createHash('sha1')
      .update(`${rutaRelativa(raiz, ruta)}|${size}|${Math.round(mtimeMs)}`)
      .digest('hex')
      .slice(0, 20)}.json`,
  );
};

/** Lo que dice un PDF con clave que ya se abrió hace poco: { tipo, nota, texto }, o null. */
export function yaAbierto(raiz, ruta) {
  try {
    const f = suCopia(raiz, ruta);
    return Date.now() - fs.statSync(f).mtimeMs < DURA ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  } catch {
    return null;
  }
}
/** Borra lo que quedó abierto hace más de doce horas; con `todo`, lo que haya. */
export function cerrarAbiertos(raiz, { todo = false } = {}) {
  let l = [];
  try {
    l = fs.readdirSync(carpeta(raiz));
  } catch {
    return;
  }
  for (const x of l) {
    const f = path.join(carpeta(raiz), x);
    try {
      if (todo || Date.now() - fs.statSync(f).mtimeMs >= DURA) fs.rmSync(f, { force: true });
    } catch {
      /* otro la borró */
    }
  }
}

const suNota = (raiz) => path.join(raiz, '.atajo', 'clave.json');
export const olvidarNota = (raiz) => fs.rmSync(suNota(raiz), { force: true });
/** Cómo terminó la ventana: 'abierto', 'cerro' o 'sin-ventana'. '' si sigue abierta. */
export const comoVa = (raiz) => {
  try {
    return JSON.parse(fs.readFileSync(suNota(raiz), 'utf8')).va;
  } catch {
    return '';
  }
};

/** Pide la clave y deja lo que dice el PDF donde `yaAbierto` lo encuentra. Corre aparte: la persona se toma su tiempo. */
export async function abrirConClave(raiz, ruta) {
  const sirve = (clave) => {
    let d;
    try {
      d = leerDoc(ruta, { clave });
    } catch (e) {
      if (!e.seVe) return false;
      throw e;
    }
    fs.mkdirSync(carpeta(raiz), { recursive: true });
    fs.writeFileSync(suCopia(raiz, ruta), JSON.stringify(d), { encoding: 'utf8', mode: 0o600 });
    return true;
  };
  let va;
  try {
    va = await preguntar(loQueDice(raiz, path.basename(ruta)), sirve);
  } catch {
    va = 'sin-ventana';
  }
  fs.mkdirSync(path.dirname(suNota(raiz)), { recursive: true });
  fs.writeFileSync(`${suNota(raiz)}.tmp`, JSON.stringify({ va }), 'utf8');
  fs.renameSync(`${suNota(raiz)}.tmp`, suNota(raiz));
}

/** Lo que se lee en la ventana, en el trato de la persona. */
function loQueDice(raiz, archivo) {
  const [pista, mal, ver, abrir, cancelar] = enSuTrato(raiz, {
    es: [
      'Muchos bancos ponen tu número de documento, sin puntos.',
      'Con esa no abrió. Revísala y prueba otra vez.',
      'Ver lo que escribo',
      'Abrir',
      'Cancelar',
    ],
    usted: [
      'Muchos bancos ponen su número de documento, sin puntos.',
      'Con esa no abrió. Revísela y pruebe otra vez.',
      'Ver lo que escribo',
      'Abrir',
      'Cancelar',
    ],
    en: [
      'Banks often use your date of birth or part of your account number.',
      "That one didn't open it. Check it and try again.",
      'Show what I type',
      'Open',
      'Cancel',
    ],
  });
  return {
    titulo: di('Este PDF pide una clave', 'This PDF needs a password'),
    archivo,
    pista,
    mal,
    ver,
    abrir,
    cancelar,
    icono: path.join(raiz, 'plantillas', 'icono', 'atajo.ico'),
    nota: di(
      'La clave se queda en este computador: Claude no la ve y no se guarda.',
      "The password stays on this computer: Claude doesn't see it and it isn't saved.",
    ),
  };
}

const EN_WINDOWS = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework
$sinMarca = New-Object Text.UTF8Encoding $false
$sale = New-Object IO.StreamWriter([Console]::OpenStandardOutput(), $sinMarca); $sale.AutoFlush = $true
$entra = New-Object IO.StreamReader([Console]::OpenStandardInput(), $sinMarca)
$t = ConvertFrom-Json $env:ATAJO_TEXTOS
$oscuro = $false
try { $oscuro = 0 -eq (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize').AppsUseLightTheme } catch { }
$c = if ($oscuro) { @{ fondo='#0e1117'; panel='#161b22'; letra='#f0f3f6'; apagado='#a9b3bd'; borde='#3a444f'; verde='#57e3ad'; sobre='#06281d'; mal='#ffb4a8' } } else { @{ fondo='#f6f4ef'; panel='#ffffff'; letra='#14181d'; apagado='#555e68'; borde='#c9c5ba'; verde='#0a7350'; sobre='#ffffff'; mal='#a3261a' } }
$x = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
  Title="Atajo" Width="480" SizeToContent="Height" ResizeMode="NoResize" WindowStartupLocation="CenterScreen" Topmost="True" Background="@fondo" Foreground="@letra" FontFamily="Segoe UI Variable Text, Segoe UI" FontSize="15" UseLayoutRounding="True" SnapsToDevicePixels="True">
  <Window.Resources>
    <Style TargetType="Button"><Setter Property="Height" Value="42"/><Setter Property="Padding" Value="22,0"/><Setter Property="Cursor" Value="Hand"/><Setter Property="Template"><Setter.Value>
      <ControlTemplate TargetType="Button"><Border x:Name="Caja" CornerRadius="10" Background="{TemplateBinding Background}" BorderBrush="@borde" BorderThickness="{TemplateBinding BorderThickness}" Padding="{TemplateBinding Padding}"><ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/></Border>
        <ControlTemplate.Triggers><Trigger Property="IsMouseOver" Value="True"><Setter TargetName="Caja" Property="Opacity" Value="0.86"/></Trigger></ControlTemplate.Triggers></ControlTemplate></Setter.Value></Setter></Style>
  </Window.Resources>
  <StackPanel Margin="28,22,28,26">
    <TextBlock x:Name="Titulo" FontSize="21" FontWeight="SemiBold" TextWrapping="Wrap"/>
    <TextBlock x:Name="Archivo" Foreground="@apagado" Margin="0,3,0,16" TextTrimming="CharacterEllipsis"/>
    <Border Background="@panel" BorderBrush="@borde" BorderThickness="1" CornerRadius="10" Padding="12,0"><Grid Height="42">
      <PasswordBox x:Name="Clave" Background="Transparent" Foreground="@letra" CaretBrush="@letra" BorderThickness="0" VerticalContentAlignment="Center" FontSize="17"/>
      <TextBox x:Name="Vista" Visibility="Collapsed" Background="Transparent" Foreground="@letra" CaretBrush="@letra" BorderThickness="0" VerticalContentAlignment="Center" FontSize="17"/>
    </Grid></Border>
    <TextBlock x:Name="Mal" Visibility="Collapsed" Foreground="@mal" FontWeight="SemiBold" TextWrapping="Wrap" Margin="0,8,0,0"/>
    <TextBlock x:Name="Pista" Foreground="@apagado" TextWrapping="Wrap" Margin="0,8,0,0"/>
    <CheckBox x:Name="Ver" Foreground="@letra" Margin="0,12,0,0" VerticalContentAlignment="Center"/>
    <TextBlock x:Name="Nota" Foreground="@apagado" FontSize="13.5" TextWrapping="Wrap" Margin="0,18,0,18"/>
    <StackPanel Orientation="Horizontal" HorizontalAlignment="Right">
      <Button x:Name="Cancelar" IsCancel="True" Background="Transparent" Foreground="@letra" BorderThickness="1" Margin="0,0,10,0"/>
      <Button x:Name="Abrir" IsDefault="True" Background="@verde" Foreground="@sobre" BorderThickness="0" FontWeight="SemiBold" Padding="28,0"/>
    </StackPanel>
  </StackPanel>
</Window>
'@
foreach ($k in $c.Keys) { $x = $x.Replace("""@$k""", """$($c[$k])""") }
$v = [Windows.Markup.XamlReader]::Parse($x)
$p = @{}; foreach ($n in 'Titulo','Archivo','Clave','Vista','Mal','Pista','Ver','Nota','Cancelar','Abrir') { $p[$n] = $v.FindName($n) }
try { $v.Icon = [Windows.Media.Imaging.BitmapFrame]::Create([Uri]$t.icono) } catch { }
$p.Titulo.Text = $t.titulo; $p.Archivo.Text = $t.archivo; $p.Pista.Text = $t.pista; $p.Mal.Text = $t.mal; $p.Nota.Text = $t.nota
$p.Ver.Content = $t.ver; $p.Cancelar.Content = $t.cancelar; $p.Abrir.Content = $t.abrir
[Windows.Automation.AutomationProperties]::SetName($p.Clave, $t.titulo); [Windows.Automation.AutomationProperties]::SetName($p.Vista, $t.titulo)
$p.Ver.Add_Checked({ $p.Vista.Text = $p.Clave.Password; $p.Clave.Visibility = 'Collapsed'; $p.Vista.Visibility = 'Visible'; [void]$p.Vista.Focus(); $p.Vista.CaretIndex = $p.Vista.Text.Length })
$p.Ver.Add_Unchecked({ $p.Clave.Password = $p.Vista.Text; $p.Vista.Text = ''; $p.Vista.Visibility = 'Collapsed'; $p.Clave.Visibility = 'Visible'; [void]$p.Clave.Focus() })
$p.Abrir.Add_Click({
  $caja = if ($p.Ver.IsChecked) { $p.Vista } else { $p.Clave }
  $dijo = if ($p.Ver.IsChecked) { $p.Vista.Text } else { $p.Clave.Password }
  if ($dijo) {
    $sale.WriteLine([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($dijo)))
    if ($entra.ReadLine() -eq 'si') { $v.DialogResult = $true; return }
    $p.Mal.Visibility = 'Visible'; $p.Pista.Visibility = 'Visible'; $caja.SelectAll()
  }
  [void]$caja.Focus()
})
$v.Add_ContentRendered({ [void]$v.Activate(); [void]$p.Clave.Focus() })
$sale.WriteLine('lista')
[void]$v.ShowDialog()
`;

function enWindows(textos, sirve) {
  return new Promise((listo) => {
    let [van, visto, abrio] = ['', false, false];
    const p = spawn(
      deWindows('powershell.exe'),
      [
        '-NoProfile',
        '-NonInteractive',
        '-STA',
        '-EncodedCommand',
        Buffer.from(EN_WINDOWS, 'utf16le').toString('base64'),
      ],
      {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'ignore'],
        env: { ...process.env, ATAJO_TEXTOS: JSON.stringify(textos) },
      },
    );
    const reloj = setTimeout(() => p.kill(), ESPERA);
    p.stdin.on('error', () => {
      /* cerró la ventana mientras se le contestaba */
    });
    p.stdout.setEncoding('utf8').on('data', (x) => {
      van += x;
      for (let k; (k = van.indexOf('\n')) >= 0;) {
        const l = van.slice(0, k).trim();
        van = van.slice(k + 1);
        if (l === 'lista') {
          visto = true;
          continue;
        }
        abrio = sirve(Buffer.from(l, 'base64').toString('utf8'));
        p.stdin.write(abrio ? 'si\n' : 'no\n');
      }
    });
    const fin = () => {
      clearTimeout(reloj);
      listo(abrio ? 'abierto' : visto ? 'cerro' : 'sin-ventana');
    };
    p.on('error', fin);
    p.on('close', fin);
  });
}

const EN_MAC = `
on run argv
  tell current application to activate
  set r to display dialog (item 1 of argv) default answer "" with hidden answer with title "Atajo" buttons {item 2 of argv, item 3 of argv} default button 2 cancel button 1
  return "x" & text returned of r
end run
`;
/** En Mac y Linux la ventana no puede probar la clave: si no es, sale otra vez y lo dice. */
function enOtros({ titulo, archivo, pista, mal, abrir, cancelar, nota }, sirve) {
  for (let vez = 1; vez <= 5; vez++) {
    const dice = [vez > 1 ? mal : titulo, archivo, pista, nota].join('\n\n');
    const con = { encoding: 'utf8', timeout: ESPERA, input: EN_MAC };
    const r =
      process.platform === 'darwin'
        ? spawnSync('osascript', ['-', dice, cancelar, abrir], con)
        : [
            [
              'zenity',
              [
                '--entry',
                '--hide-text',
                '--title=Atajo',
                `--text=${dice.replace(/[&<>]/g, ' ')}`,
                `--ok-label=${abrir}`,
                `--cancel-label=${cancelar}`,
              ],
            ],
            ['kdialog', ['--title', 'Atajo', '--password', dice]],
          ]
            .map(([x, a]) => spawnSync(x, a, con))
            .find((x) => !x.error);
    if (!r || r.error || /display/i.test(r.stderr ?? '')) return 'sin-ventana';
    if (r.status !== 0) return 'cerro';
    const dijo = r.stdout.replace(/\r?\n$/, '').slice(process.platform === 'darwin' ? 1 : 0);
    if (dijo && sirve(dijo)) return 'abierto';
  }
  return 'cerro';
}

function preguntar(textos, sirve) {
  if (process.env.ATAJO_CLAVES !== undefined || process.env.ATAJO_ABRIR_SIMULAR) {
    simulado(`Pediría la clave: «${textos.titulo}» ${textos.archivo}`);
    return (process.env.ATAJO_CLAVES ?? '').split('|').filter(Boolean).some(sirve) ? 'abierto' : 'cerro';
  }
  if (desdeElCelular()) return 'celular';
  return process.platform === 'win32' ? enWindows(textos, sirve) : enOtros(textos, sirve);
}
