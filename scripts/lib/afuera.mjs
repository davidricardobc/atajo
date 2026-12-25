// Qué comandos mandan algo a otra parte sin llamarse "publicar": suben un archivo, le escriben a alguien
// o abren este computador a internet. Lo usa la guardia. No corre nada.

import { di } from './idiomas.mjs';
import { LECTORES, comoRuta } from './programas.mjs';

const WEB = /^(?:curl|wget|invoke-restmethod|irm|invoke-webrequest|iwr|https?|xh)$/;
const DE_POWERSHELL = /^(?:invoke-|irm|iwr)/;
const CANAL = /^(?:nc|ncat|netcat|socat|telnet)$/; // lo que les llega sale tal cual a otro computador
const ESCRIBE_A_ALGUIEN = /^(?:send-mailmessage|sendmail|mailx?|neomutt|mutt|msmtp|swaks|blat|telegram-send|twilio)$/;
// Con solo llamarlos ya llega un mensaje, un correo o una publicación
const MENSAJERIA =
  /^(?:api\.telegram\.org|hooks\.slack\.com|slack\.com|(?:\w+\.)?discord(?:app)?\.com|graph\.facebook\.com|api\.(?:twilio|sendgrid|resend|mailgun|postmarkapp|brevo|linkedin|x|twitter)\.(?:com|net)|ntfy\.sh)$/i;
const NUBES = /^(?:rclone|gsutil|azcopy|s3cmd|b2|gcloud\s+storage)\s/;
const EN_LA_NUBE = /^(?:[\w.-]{2,}:|\w+:\/\/)/; // remoto:carpeta, gs://…, https://…
const BORRA_EN_LA_NUBE = /\s(?:delete\w*|purge|rmdirs?|rm|rb|del|remove|rcat|serve)(?=\s|$)/;
const TUNEL =
  /^(?:(?:npx|bunx|pnpx|pnpm|yarn)\s(?:.*\s)?)?(?:(?:ngrok|localtunnel|lt)(?:@\S+)?\s+(?!(?:--?)?(?:help|version|config|update)\b)\S|cloudflared\s+tunnel\s(?:.*\s)?(?:--url|run)\b|tailscale\s+(?:funnel|serve)\b)/;

/** El servidor de una dirección, también sin http://. '' si no se sabe (viene en una variable). */
function servidor(w) {
  if (/[$`]/.test(w)) return '';
  try {
    return new URL(w.includes('://') ? w : `http://${w}`).hostname;
  } catch {
    return '';
  }
}
const DE_AQUI = /^(?:localhost|127(?:\.\d+){3}|0\.0\.0\.0|\[::1\]|[\w-]+\.localhost)$/i;
const DIRECCION = /^(?:https?:\/\/|\/\/)|^(?:localhost|127\.0\.0\.1|(?:[\w-]+\.)+[a-z]{2,})(?::\d+)?(?:[/?]|$)/i;

/** El archivo que un programa de internet sube, '' si sube algo que no se sabe qué es, o null si no sube nada. */
function loQueSube(c, programas) {
  const w = c.palabras.slice(c.desde).map(comoRuta);
  const lee = (j) => c.hijos?.some((h) => h.en === c.desde + j && LECTORES.test(h.programa)); // -d "$(cat notas.md)", -Body (Get-Content notas.md)
  if (w.some((x, j) => j && DIRECCION.test(x) && lee(j))) return ''; // https://x.co/?d=$(cat notas.md)
  if (DE_POWERSHELL.test(c.programa)) {
    for (let j = 1; j < w.length; j++) {
      if (/^-(?:inf\w*)$/i.test(w[j])) return w[j + 1] ?? '';
      if (/^-(?:form)$/i.test(w[j])) return '';
      if (
        /^-(?:b|bo|bod|body)$/i.test(w[j]) &&
        (lee(j + 1) ||
          programas.some((p) => LECTORES.test(p.programa) && /^\$/.test(w[j + 1] ?? '') && p.palabras[0] === w[j + 1]))
      )
        return '';
    }
    return null;
  }
  for (let j = 1; j < w.length; j++) {
    const [, valorPegado] = /^--(?:upload-file|post-file|body-file)=(.*)$/.exec(w[j]) || [];
    if (valorPegado !== undefined) return valorPegado;
    if (/^(?:--(?:upload-file|post-file|body-file)|-[a-zA-Z]*T)$/.test(w[j]) && c.programa !== 'wget')
      return w[j + 1] ?? '';
    if (c.programa === 'wget') {
      if (/^--(?:post|body)-file$/.test(w[j])) return w[j + 1] ?? '';
      continue;
    }
    if (c.programa !== 'curl') {
      const h = /^[\w-]*(?:=|:=)?@(.+)$/.exec(w[j]);
      if (h) return h[1];
      continue;
    } // http x.co foto@casa.jpg
    // -F file=@x, -d @x, --data-binary @x, --data-urlencode nombre@x, y lo mismo pegado: -d@x, --json=@x
    const pegado = /^(?:-[a-zA-Z]*[dF]|--(?:form|json|data(?:-(?:ascii|binary|urlencode))?)=)(.+)$/.exec(w[j]);
    const suelto = /^(?:-[a-zA-Z]*[dF]|--(?:form|json|data(?:-(?:ascii|binary|urlencode))?))$/.test(w[j])
      ? w[j + 1]
      : null;
    const h = /^(?:[^@<=]*=|(?=[@<])|[\w-]+(?=@))[@<](.+)$/.exec(suelto ?? pegado?.[1] ?? '');
    if (h) return h[1].replace(/;.*$/, '');
    if ((suelto !== null && lee(j + 1)) || (pegado && lee(j))) return '';
  }
  return null;
}

/** Por qué este programa saca algo de este computador, o null. `programas` son todos los del mismo comando. */
export function mandaAfuera(c, programas = [c]) {
  if (ESCRIBE_A_ALGUIEN.test(c.programa) && c.palabras.length > c.desde + 1)
    return di('le escribe a alguien', 'it writes to someone');
  if (TUNEL.test(c.linea) || (c.programa === 'ssh' && /\s-[a-zA-Z]*R/.test(c.linea)))
    return di(
      'abre este computador a internet: cualquiera con la dirección puede entrar',
      'it opens this computer to the internet: anyone with the address can get in',
    );
  if (/^(?:s?ftp|lftp)$/.test(c.programa) && c.palabras.length > c.desde + 1)
    return di(
      'abre una conexión para pasar archivos a otro computador',
      'it opens a connection to pass files to another computer',
    );
  if (NUBES.test(c.linea)) {
    if (BORRA_EN_LA_NUBE.test(c.linea))
      return di(
        'borra o cambia archivos que están en internet',
        'it deletes or changes files that are on the internet',
      );
    const rutas = c.palabras.slice(c.desde + 2).filter((x) => !x.startsWith('-'));
    return rutas.length > 1 && EN_LA_NUBE.test(rutas.at(-1))
      ? di('sube archivos a internet', 'it uploads files to the internet')
      : null; // si lo de internet va de primero, los trae
  }
  if (
    CANAL.test(c.programa) &&
    (c.entradas.size || LECTORES.test(c.recibe?.programa)) &&
    !c.palabras.some((x) => DE_AQUI.test(x))
  )
    return di('manda un archivo tuyo a otro computador', 'it sends a file of yours to another computer');
  if (c.programa === 'start-bitstransfer' && /\s-t\w*[\s:]\s*['"]?upload/i.test(c.linea))
    return di('sube un archivo tuyo a internet', 'it uploads a file of yours to the internet');
  if (!WEB.test(c.programa)) return null;
  const que = loQueSube(c, programas);
  const posibles = c.palabras.slice(c.desde + 1).filter((x) => DIRECCION.test(x) && x !== que);
  const claras = posibles.filter((x) => x.includes('//')); // notas.md también parece una dirección
  const conocidas = (claras.length ? claras : posibles).map(servidor).filter(Boolean);
  if (conocidas.some((s) => MENSAJERIA.test(s)))
    return `${di('le escribe a alguien por', 'it writes to someone through')} ${conocidas.find((s) => MENSAJERIA.test(s))}`;
  if (conocidas.length && conocidas.every((s) => DE_AQUI.test(s))) return null;
  if (que === null) return null;
  const a = conocidas.find((s) => !DE_AQUI.test(s));
  const cual = que && que !== '-' && !/[$`]/.test(que) ? que.slice(0, 120) : di('un archivo tuyo', 'a file of yours');
  return `${di('sube', 'it uploads')} ${cual} ${di('a', 'to')} ${a || di('una página de internet', 'a page on the internet')}`;
}
