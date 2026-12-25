// Un navegador sin ventana, para probar una página como la usa una persona. Con el que ya tiene el computador; sin él, o con un Node que
// no trae WebSocket (antes del 22), `hayNavegador` es false y la prueba se salta. Usa un perfil vacío y se cierra solo.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { navegador } from '../lib/imprimir.mjs';

export const hayNavegador = () => Boolean(navegador() && globalThis.WebSocket);
const espera = (ms) =>
  new Promise((r) => {
    setTimeout(r, ms);
  });
const TECLAS = {
  ' ': ['Space', 32],
  Enter: ['Enter', 13],
  Tab: ['Tab', 9],
  Escape: ['Escape', 27],
  ArrowLeft: ['ArrowLeft', 37],
};

/** { ir, js, hasta, tecla, foto, pantalla, llamadas, cerrar }. `llamadas`: las direcciones que pidió la página. */
export async function abrirNavegador({ ancho = 1280, alto = 800, oscuro = false, quieto = false } = {}) {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'atajo-navega-'));
  const hijo = spawn(
    navegador(),
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--hide-scrollbars',
      '--remote-debugging-port=0',
      `--user-data-dir=${perfil}`,
      'about:blank',
    ],
    { stdio: 'ignore', windowsHide: true },
  );
  const nota = path.join(perfil, 'DevToolsActivePort');
  for (let k = 0; k < 150 && !(fs.existsSync(nota) && fs.readFileSync(nota, 'utf8').includes('\n')); k++)
    await espera(100);
  const puerto = fs.readFileSync(nota, 'utf8').split('\n')[0];
  const pestana = (await (await fetch(`http://127.0.0.1:${puerto}/json`)).json()).find((x) => x.type === 'page');
  const ws = new WebSocket(pestana.webSocketDebuggerUrl);
  await new Promise((r, mal) => {
    ws.onopen = r;
    ws.onerror = mal;
  });
  let n = 0;
  const pendientes = new Map();
  const llamadas = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Network.requestWillBeSent') llamadas.push(m.params.request.url);
    const p = pendientes.get(m.id);
    if (p) {
      pendientes.delete(m.id);
      if (m.error) p[1](new Error(m.error.message));
      else p[0](m.result);
    }
  };
  const orden = (method, params = {}) =>
    new Promise((ok, mal) => {
      pendientes.set(++n, [ok, mal]);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await orden('Page.enable');
  await orden('Network.enable');
  const pantalla = (w, h, { oscuro: o = oscuro, movil = w < 700 } = {}) =>
    Promise.all([
      orden('Emulation.setDeviceMetricsOverride', {
        width: w,
        height: h,
        deviceScaleFactor: movil ? 2 : 1,
        mobile: movil,
      }),
      orden('Emulation.setEmulatedMedia', {
        features: [
          { name: 'prefers-color-scheme', value: o ? 'dark' : 'light' },
          { name: 'prefers-reduced-motion', value: quieto ? 'reduce' : 'no-preference' },
        ],
      }),
    ]);
  await pantalla(ancho, alto);
  const js = async (que) => {
    const r = await orden('Runtime.evaluate', { expression: que, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const hasta = async (que, ms = 8000) => {
    for (const fin = Date.now() + ms; Date.now() < fin; await espera(40)) {
      const x = await js(que).catch(() => false);
      if (x) return x;
    }
    throw new Error(`no pasó: ${que}`);
  };
  return {
    js,
    hasta,
    pantalla,
    llamadas,
    ir: async (url) => {
      await orden('Page.navigate', { url });
      await hasta('document.readyState === "complete"');
    },
    tecla: async (t) => {
      const [code, vk] = TECLAS[t] ?? [`Digit${t}`, t.charCodeAt(0)];
      const texto = t === 'Enter' ? '\r' : t.length === 1 ? t : undefined;
      await orden('Input.dispatchKeyEvent', {
        type: texto ? 'keyDown' : 'rawKeyDown',
        key: t,
        code,
        windowsVirtualKeyCode: vk,
        ...(texto && { text: texto }),
      });
      await orden('Input.dispatchKeyEvent', { type: 'keyUp', key: t, code, windowsVirtualKeyCode: vk });
    },
    foto: async (a) => {
      fs.writeFileSync(a, Buffer.from((await orden('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    },
    cerrar: async () => {
      await Promise.race([orden('Browser.close').catch(() => {}), espera(1500)]);
      ws.close();
      for (let k = 0; k < 50 && hijo.exitCode === null; k++) await espera(100);
      if (hijo.exitCode === null) hijo.kill();
      try {
        fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      } catch {
        /* es temporal */
      }
    },
  };
}
