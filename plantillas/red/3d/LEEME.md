# Motor 3D de la red (solo para quien mantiene el kit)

Quien usa Atajo no necesita nada de esta carpeta: `../plantilla/` ya trae el motor empaquetado y el cerebro, y `../construir.mjs` arma las páginas solo con Node.

| Archivo | Qué es |
|---|---|
| `entrada.js` | La puerta: mira si el equipo puede con el 3D y arranca el motor. |
| `equipo.js` | Detecta tarjeta gráfica y WebGL, y pasa a la versión plana si hace falta. |
| `red3d.js` | El motor: neuronas, conexiones, cámara, recorrido, buscador y nueva idea. |
| `cerebro.mjs` | Forja `../plantilla/cerebro.bin`, el cerebro de la entrada. Todo sale de este código, con semilla fija. |
| `empaquetar.mjs` | Junta el motor y three.js en `../plantilla/red3d.min.js`. |
| `probar.mjs` | Prueba en navegador: con tarjeta gráfica, sin ella y sin WebGL. |

## Cambiar algo

1. `npm install` en esta carpeta (three.js y esbuild; `node_modules/` está fuera de git).
2. Cambia el código y corre `node empaquetar.mjs`. Si tocaste el cerebro, antes `node cerebro.mjs`.
3. `node probar.mjs` y `node probar.mjs --navegador=chrome`. Necesita Playwright; si lo tienes en otra carpeta, `PLAYWRIGHT_DESDE=/ruta/package.json`.
4. `node --test "scripts/pruebas/*.test.mjs"` desde la raíz: una prueba avisa si el paquete quedó atrás de su código.

## Opciones en la dirección de la página

- `?3d`: se queda en 3D aunque el equipo vaya lento.
- `?sinentrada`: abre directo en la red.
- `?recorrido` y `?paso=5`: arranca el recorrido solo, con 5 segundos por parada.
- `?calidad=baja`: sin luces de posproceso.
- `?limpio`: sin textos ni botones, para una captura o un video.

three.js es de sus autores, con licencia MIT (`LICENCIA-three.txt`); el texto completo viaja dentro de `red3d.min.js`.
