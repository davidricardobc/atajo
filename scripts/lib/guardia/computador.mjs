// Lo que le puede pasar al computador de la persona: que corra un programa que nadie ha leído (bajado de internet o
// escondido), que algo siga andando con Atajo cerrado, o que Windows le mande su usuario y una huella de su clave a otro
// equipo de la red.
//
// EN: What can happen to the person's computer: it runs a program nobody has read (downloaded or hidden), something keeps
// going once Atajo is closed, or Windows sends their user name and a fingerprint of their password to another machine on
// the network.

import { di } from '../idiomas.mjs';
import { enOtroEquipo } from '../lecturas.mjs';
import { nombreDe } from '../programas.mjs';
import { PIDE_AYUDA } from './reglas.mjs';

const BAJAN = /^(?:curl|wget|irm|iwr|invoke-restmethod|invoke-webrequest|start-bitstransfer)$/i;
/** Baja un programa de internet y lo corre sin que nadie lo haya leído: curl … | bash, iex (irm …). */
export function correLoQueBaja(c) {
  const consola = /^(?:(?:ba|z|da|k)?sh|iex|invoke-expression|pwsh|powershell)$/i.test(c.programa);
  if (!consola && !/^(?:python[\d.]*|py|node|perl|ruby)$/i.test(c.programa)) return null;
  const da = c.palabras.slice(c.desde + 1).filter(Boolean);
  const traeCodigo = da.some((w) => /^(?:-[cepm]|--(?:eval|print))$/.test(w)); // python -m json.tool, node -e '…': lo que le llega son datos
  const loRecibe =
    BAJAN.test(c.recibe?.programa ?? '') &&
    (/^i/i.test(c.programa) ||
      (consola && da.includes('-s')) ||
      (!(traeCodigo && !consola) && da.every((w) => w.startsWith('-'))));
  const baja = loRecibe || ((consola || traeCodigo) && c.hijos?.some((x) => BAJAN.test(x.programa)));
  return baja
    ? {
        motivo: di(
          'baja un programa de internet y lo corre en este computador sin que nadie lo haya leído. Dale sí solo si conoces esa página',
          'it downloads a program from the internet and runs it on this computer without anyone reading it first. Say yes only if you know that site',
        ),
      }
    : null;
}

/** powershell -EncodedCommand …: lo que correría va escondido. */
export const vaEscondido = (c) =>
  c.palabras.some((x) => /^(?:powershell|pwsh)$/.test(nombreDe(x))) &&
  c.palabras.some((x) => /^-e(?:c|n(?:c\w*)?)?$/i.test(x))
    ? di(
        'powershell con -EncodedCommand oculta el comando real y la guardia no puede revisarlo',
        'powershell with -EncodedCommand hides the real command, and the guard cannot check it',
      )
    : null;

// El programador de tareas, cron, un servicio o lo que arranca con el computador: sigue ahí cuando Atajo se cierra. Lo que ella firma va por cada.mjs
const DE_FONDO =
  /^(?:schtasks\s(?!.*\/(?:query\b|\?))|(?:register|new|set|unregister)-scheduledtask(?![\w-])|crontab(?!\s+-l\b)|at\s+\S|launchctl\s+(?:load|bootstrap|submit|enable|unload|bootout|remove)\b|systemctl\s(?:.*\s)?(?:enable|disable|link|mask)(?=\s|$)|systemd-run\s(?:.*\s)?--on-|sc\s+create\b|new-service\b|pm2\s+startup\b|(?:reg\s+add|(?:set|new)-itemproperty)\s.*\\run(?:once)?(?!\w))/i;
export function quedaCorriendo(c) {
  const linea = `${nombreDe(c.programa)}${c.linea.slice(c.programa.length)}`;
  return DE_FONDO.test(linea) && !PIDE_AYUDA.test(c.linea)
    ? {
        motivo: di(
          'cambia lo que este computador hace solo, aunque Atajo esté cerrado. Dale sí solo si lo pediste',
          'it changes what this computer does on its own, even with Atajo closed. Say yes only if you asked for it',
        ),
      }
    : null;
}

/** En Windows, lo que mira en otro computador de la red. */
export function vaLejos(c) {
  const donde = process.platform === 'win32' && enOtroEquipo(c)?.slice(0, 200);
  return donde
    ? {
        motivo: di(
          `va a mirar en otro computador de la red (${donde}), y para entrar Windows le manda tu usuario y una huella de tu clave. Dale sí solo si conoces ese computador`,
          `it will look on another computer in the network (${donde}), and to get in Windows sends it your user name and a fingerprint of your password. Say yes only if you know that computer`,
        ),
      }
    : null;
}
