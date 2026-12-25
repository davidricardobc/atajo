// Vuelve PDF una página, con el navegador que ya tiene el computador (Edge, Chrome, Brave o Chromium), sin abrir ventanas.
// Imprime sin red: una página con una imagen de internet podría llevarse, en la dirección, algo que la persona no quiso mandar.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** La ruta de un navegador que sepa imprimir, o ''. ATAJO_NAVEGADOR manda si está. */
export function navegador(sistema = process.platform, env = process.env) {
  if (env.ATAJO_NAVEGADOR !== undefined) return env.ATAJO_NAVEGADOR;
  const candidatos =
    sistema === 'win32'
      ? [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA]
          .filter(Boolean)
          .flatMap((b) =>
            [
              'Microsoft\\Edge\\Application\\msedge.exe',
              'Google\\Chrome\\Application\\chrome.exe',
              'BraveSoftware\\Brave-Browser\\Application\\brave.exe',
            ].map((x) => path.join(b, x)),
          )
      : sistema === 'darwin'
        ? ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium'].flatMap((x) =>
            ['/Applications', path.join(os.homedir(), 'Applications')].map((d) => `${d}/${x}.app/Contents/MacOS/${x}`),
          )
        : (env.PATH || '')
            .split(':')
            .flatMap((d) =>
              [
                'google-chrome',
                'google-chrome-stable',
                'chromium',
                'chromium-browser',
                'microsoft-edge',
                'brave-browser',
              ].map((x) => path.join(d, x)),
            );
  return candidatos.find((x) => fs.existsSync(x)) ?? '';
}

const SIN_RED = [
  '--host-resolver-rules=MAP * ~NOTFOUND',
  '--proxy-server=http://127.0.0.1:1',
  '--proxy-bypass-list=<-loopback>',
  '--webrtc-ip-handling-policy=disable_non_proxied_udp',
  '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
];

/** Imprime el HTML en `salida`. Devuelve true, o false si no hay navegador o no lo logró. */
export function imprimirPdf(html, salida, { espera = 40_000 } = {}) {
  const programa = navegador();
  if (!programa) return false;
  const aparte = fs.mkdtempSync(path.join(os.tmpdir(), 'atajo-pdf-')); // un perfil vacío: no toca el navegador de la persona
  try {
    const pagina = path.join(aparte, 'documento.html');
    const listo = path.join(aparte, 'documento.pdf');
    fs.writeFileSync(pagina, html, 'utf8');
    spawnSync(
      programa,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--disable-background-networking',
        ...SIN_RED,
        `--user-data-dir=${path.join(aparte, 'perfil')}`,
        '--no-pdf-header-footer',
        `--print-to-pdf=${listo}`,
        pathToFileURL(pagina).href,
      ],
      { timeout: espera, stdio: 'ignore', windowsHide: true },
    );
    if (!fs.existsSync(listo) || fs.statSync(listo).size < 500) return false;
    fs.copyFileSync(listo, salida, fs.constants.COPYFILE_EXCL);
    return true;
  } finally {
    // El navegador puede tardar un momento en soltar su carpeta. Si no la suelta, es temporal y el sistema la limpia.
    try {
      fs.rmSync(aparte, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      /* queda en la carpeta temporal */
    }
  }
}
