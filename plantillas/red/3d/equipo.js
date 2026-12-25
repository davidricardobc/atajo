// ¿Este equipo puede con el 3D? Si no puede, la red se abre en plano (index.html), que corre en cualquier parte.
const q = new URLSearchParams(location.search);
export const FORZAR = q.has('3d'); // ?3d: quedarse en 3D pase lo que pase

/** Pasa a la versión plana conservando las opciones de la dirección. Devuelve false si no hay plana o si se forzó el 3D. */
export function aPlana(motivo) {
  if (!window.PLANA || FORZAR) return false;
  q.set('desde3d', motivo);
  location.replace(window.PLANA + '?' + q);
  return true;
}

/** '' si hay tarjeta gráfica; si no, el motivo: 'sin-webgl' (el navegador no lo tiene) o 'sin-gpu' (dibuja por software). */
export function faltaParaEl3d() {
  const pedir = (exigente) =>
    document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: exigente });
  const soltar = (g) => {
    const x = g.getExtension('WEBGL_lose_context');
    if (x) x.loseContext();
  };
  const g = pedir(true);
  if (!g) {
    const lento = pedir(false);
    if (!lento) return 'sin-webgl';
    soltar(lento);
    return 'sin-gpu';
  }
  const x = g.getExtension('WEBGL_debug_renderer_info'),
    nombre = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER));
  soltar(g);
  return /swiftshader|llvmpipe|softpipe|software|basic render|\bwarp\b/i.test(nombre) ? 'sin-gpu' : '';
}
