// Un clic, una vez. Lo usan el tablero, la memoria y el revisor.
// Mientras un pedido anda, y en lo que tarda un doble clic, el siguiente no hace nada: caería dos veces sobre lo mismo,
// o sobre lo que quedó en ese lugar.

const DOBLE_CLIC = 700; // con margen: hay manos lentas
let ocupada = false;
export const andando = () => ocupada;
/** Hace una sola cosa a la vez. Devuelve lo que devuelva, o false si había otra andando. */
export async function unaVez(hacerlo) {
  if (ocupada) return false;
  ocupada = true;
  const pasa = new Promise((r) => {
    setTimeout(r, DOBLE_CLIC);
  });
  try {
    return await hacerlo();
  } finally {
    pasa.then(() => {
      ocupada = false;
    });
  }
}
