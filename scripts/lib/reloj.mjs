// Un archivo mal hecho, o hecho con mala intención, puede dejar a un lector dando vueltas sin fin, y a la persona mirando una pantalla
// quieta. Aquí cada archivo tiene su reloj: si se pasa, se corta ahí y lo demás sigue. Cuesta un tercio de milésima.

import vm from 'node:vm';
import { di } from './idiomas.mjs';

const LLAVE = Symbol.for('atajo.reloj');
const GUION = new vm.Script('globalThis[Symbol.for("atajo.reloj")]()'); // el reloj solo cuenta lo que corre aquí adentro

/** Corre fn y devuelve lo suyo. Si pasa de `ms`, la corta y lanza un error con `pegado`. */
export function conReloj(ms, fn) {
  const antes = globalThis[LLAVE];
  globalThis[LLAVE] = fn;
  try {
    return GUION.runInThisContext({ timeout: Math.max(1, Math.round(ms)) });
  } catch (error) {
    if (error?.code !== 'ERR_SCRIPT_EXECUTION_TIMEOUT') throw error;
    throw Object.assign(
      new Error(
        di(
          'trae algo mal hecho por dentro y no termina de abrir: que lo manden otra vez, o en PDF',
          'something inside it is broken and it never finishes opening: ask for it again, or as a PDF',
        ),
      ),
      { pegado: true },
    );
  } finally {
    globalThis[LLAVE] = antes;
  }
}
/** Lo mismo, y si se pasa o falla devuelve `si_no`: para lo que ayuda pero no puede frenar a nadie. */
export const conRelojO = (ms, si_no, fn) => {
  try {
    return conReloj(ms, fn);
  } catch {
    return si_no;
  }
};
