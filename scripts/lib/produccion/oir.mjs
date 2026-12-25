// @ts-check
// Lo que solo la persona puede decir: «firmo», «para» y «sigue». Se atiende en el gancho que recibe lo que ella
// escribe, sin pasar por Claude: así ningún documento ni página que él lea puede decirlo por ella.
//
// EN: What only the person can say: "I sign", "stop" and "go on". It is handled in the hook that receives what they
// type, without going through Claude, so no document or page it reads can say it for them.

/** @import { Firma } from './tipos.mjs' */

import { bloqueDelEquipo, DICE_FIRMO, firmar, leerFirma, nombreDelCanal } from '../firmas.mjs';
import { di, enLista } from '../idiomas.mjs';
import { enEnsayo } from './como-va.mjs';
import { cambiar, firmada, ocupado, pausar } from './lista.mjs';
import { ARRANCA, bloqueParaFirmar } from './propuesta.mjs';

// El mensaje entero, para no confundir «para» con «para el 3 usa azul»
const SALUDO = String.raw`(?:(?:ya|bueno|oye|no|ok|hey|por favor|please)[\s,.]+)*`;
const PARE = [
  String.raw`para|p[aá]ra(?:le|lo)|pare|parar|det[eé]n(?:te|lo)?|frena|alto|no sigas?|cancela(?:lo)?|pausa(?:lo)?`,
  String.raw`esp[eé]ra(?:te)?|aguanta|stop|halt|hold on|wait|cancel|pause`,
].join('|');
const COLETILLA = [
  String.raw`ya|todo|eso|esto|ah[ií]|ahora|por favor|la lista|un (?:momento|segundo|rato)`,
  String.raw`please|now|it|this|that|there|everything|the list|a (?:moment|second|minute)`,
].join('|');
const DICE_PARA = new RegExp(String.raw`^\s*${SALUDO}(?:${PARE})(?:[\s,.]+(?:${COLETILLA}))*[\s.!]*$`, 'iu');

const SIGA = [
  String.raw`sigue|sigan|siga|seguir|sigamos|contin[uú]a|contin[uú]e|continuar|continuemos`,
  String.raw`retoma|retomar|retomemos|reanuda|dale|arranca|go on|carry on|keep going|continue|resume|proceed`,
].join('|');
const DICE_SIGUE = new RegExp(String.raw`(?<!\p{L})(?<!no )(?:${SIGA})(?!\p{L})`, 'iu');

// Un aviso, otro agente o un recordatorio: eso no lo escribió ella
const NO_ES_ELLA = /^\s*(?:<|\[(?:Atajo\]|SYSTEM\b))/;
// Los modos que preguntan en cada paso
const PREGUNTA_TODO = /^(?:default|manual|acceptEdits|plan)$/;

// ---------- «Firmo» ----------

function firmoElEquipo({ canales }) {
  const cuales = enLista(canales.map(nombreDelCanal));
  return {
    muestra: `${di('Firmado', 'Signed')}. ${bloqueDelEquipo(canales).split('\n').slice(0, 3).join('\n')}`,
    dice: di(
      `Firmó: ya puedes escribirle a su equipo en ${cuales} sin preguntarle cada vez, solo para resolver dudas ` +
        'del trabajo.',
      `They signed: you can now write to their team in ${cuales} without asking each time, only to sort out ` +
        'questions about the work.',
    ),
  };
}

function firmoLaLista(datos, modo) {
  const bloque = bloqueParaFirmar(datos)
    .split('\n')
    .filter((l) => l !== ARRANCA());
  const muestra = [
    `${di('Firmado', 'Signed')}. ${bloque.join('\n')}`,
    di('Para detenerlo, escribe «para».', 'To stop it, type "stop".'),
  ];
  if (PREGUNTA_TODO.test(modo)) {
    muestra.push(
      di(
        'Ojo: esta conversación está en un modo que pregunta en cada paso. Para que no se detenga, oprime ' +
          'Shift+Tab hasta que abajo diga «auto mode».',
        'Heads-up: this conversation is in a mode that asks at every step. To keep it from stopping, press ' +
          'Shift+Tab until it says "auto mode" at the bottom.',
      ),
    );
  }
  return {
    muestra: muestra.join('\n'),
    dice: di(
      `Firmó la lista de ${datos.proyecto}. Arranca ya con el 1 y sigue hasta terminarla, sin pedirle nada más: ` +
        `\`node scripts/produccion.mjs empezar 1\`. Cómo se trabaja está en .claude/skills/produccion/SKILL.md.`,
      `They signed the list for ${datos.proyecto}. Start with 1 now and keep going until it's finished, without ` +
        `asking for anything else: \`node scripts/produccion.mjs start 1\`. How it's done is in ` +
        '.claude/skills/production/SKILL.md.',
    ),
  };
}

async function escribioFirmo(raiz, { prompt, sesion, conversacion, modo, propuesta, f, ahora }) {
  if (f && ocupado(f) && propuesta.clase === 'produccion') {
    return {
      dice: di(
        `Escribió «firmo», pero el ${f.sube} de la lista anterior está subiendo en este momento y todavía no ` +
          'quedó firmada la nueva. Cuando termine, pídele que lo escriba otra vez.',
        `They typed "I sign", but ${f.sube} from the previous list is going up right now and the new one is not ` +
          "signed yet. When it's done, ask them to type it again.",
      ),
    };
  }
  const { no, clase, datos } = firmar(raiz, { sesion, palabras: prompt, conversacion }, { ahora });
  if (no) {
    return {
      dice: di(
        `Escribió «firmo», pero no quedó nada firmado: ${no}. Explícaselo en una línea y, si quiere seguir, ` +
          'propónselo otra vez.',
        `They typed "I sign", but nothing was signed: ${no}. Explain it in one line and, if they want to go on, ` +
          'propose it again.',
      ),
    };
  }
  if (clase === 'cada') return (await import('../encargos.mjs')).alFirmar(raiz, datos, ahora);
  if (clase === 'nube') return (await import('../nube.mjs')).alFirmar(raiz, datos);
  return clase === 'equipo' ? firmoElEquipo(datos) : firmoLaLista(datos, modo);
}

// ---------- «Para» y «sigue» ----------

/** @param {Firma} f */
function pidioParar(raiz, f) {
  pausar(raiz);
  const n = ocupado(f);
  let enCurso = '';
  if (enEnsayo(f, n)) {
    enCurso = di(
      ` El ${n} se estaba probando: termina la prueba y no sale. Díselo.`,
      ` ${n} was being tested: the test finishes and it doesn't go out. Tell them.`,
    );
  } else if (n) {
    enCurso = di(
      ` El ${n} ya iba subiendo: termina solo, y si daña algo se devuelve solo. Díselo.`,
      ` ${n} was already going up: it finishes by itself, and if it breaks anything it goes back by itself. Tell them.`,
    );
  }
  return {
    dice:
      di(
        'Pidió parar: la lista de producción quedó en pausa y no sigues con ella.',
        "They asked to stop: the production list is paused and you don't go on with it.",
      ) +
      enCurso +
      di(
        ' Dile en una línea cómo quedó (`node scripts/produccion.mjs como-va`) y que con «sigue» continúa.',
        ' Tell them in one line where it stands (`node scripts/produccion.mjs status`) and that "go on" picks it ' +
          'up again.',
      ),
  };
}

function pidioSeguir(raiz) {
  cambiar(raiz, (f) => {
    delete f.pausa;
    f.empujones = 0;
  });
  return {
    dice: di(
      'La lista de producción ya no está en pausa. Sigue donde iba: `node scripts/produccion.mjs como-va`.',
      'The production list is no longer paused. Pick up where it was: `node scripts/produccion.mjs status`.',
    ),
  };
}

/** La persona escribió. Devuelve lo que hay que contarle a Claude (y a ella, si firmó): { dice, muestra }. */
export async function alOirla(
  raiz,
  { prompt = '', session_id: sesion = '', transcript_path: conversacion = '', permission_mode: modo = '' } = {},
  ahora = new Date(),
) {
  if (NO_ES_ELLA.test(prompt)) return {};
  const f = firmada(raiz, ahora.getTime());
  const propuesta = DICE_FIRMO.test(prompt) && leerFirma(raiz, 'pendiente');
  if (propuesta) return escribioFirmo(raiz, { prompt, sesion, conversacion, modo, propuesta, f, ahora });
  if (!f) return {};
  if (!f.pausa && (f.trabaja ?? f.sesion) === sesion && DICE_PARA.test(prompt)) return pidioParar(raiz, f);
  if (f.pausa && DICE_SIGUE.test(prompt)) return pidioSeguir(raiz);
  return {};
}
