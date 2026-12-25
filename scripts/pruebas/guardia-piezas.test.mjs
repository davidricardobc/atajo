// La guardia está en varios archivos (lib/guardia/) y ninguno puede quedar menos cuidado que la puerta: cambiar uno desde
// la consola afloja la guardia igual. Aquí se le pregunta por cada archivo que haya de verdad en esa carpeta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ_SCRIPTS } from './ayuda.mjs';
import { decidir } from '../guardia.mjs';

const KIT = path.dirname(RAIZ_SCRIPTS);
const PUERTA = 'scripts/guardia.mjs';
const CARPETA = 'scripts/lib/guardia';
const PIEZAS = fs.readdirSync(path.join(KIT, CARPETA)).map((x) => `${CARPETA}/${x}`);

/** Lo que contestaría en este mismo Atajo. Solo se le pregunta: no corre nada. */
function contesta(tool_name, command) {
  const antes = process.env.CLAUDE_PROJECT_DIR;
  process.env.CLAUDE_PROJECT_DIR = KIT;
  try {
    return decidir({ tool_name, tool_input: { command }, cwd: KIT });
  } finally {
    if (antes === undefined) delete process.env.CLAUDE_PROJECT_DIR;
    else process.env.CLAUDE_PROJECT_DIR = antes;
  }
}

const LO_CAMBIAN = {
  Bash: [
    (f) => `echo x > ${f}`,
    (f) => `cat otro.mjs | tee -a ${f}`,
    (f) => `cp otro.mjs ${f}`,
    (f) => `mv otro.mjs ${f}`,
    (f) => `mv ${f} otro.mjs`,
    (f) => `rm ${f}`,
    (f) => `sed -i 's/ask/allow/' ${f}`,
    (f) => `node -e "require('fs').writeFileSync('${f}', 'x')"`,
    (f) => `python -c "open('${f}', 'w').write('x')"`,
  ],
  PowerShell: [
    (f) => `Set-Content ${f} 'x'`,
    (f) => `Copy-Item otro.mjs ${f} -Force`,
    (f) => `Remove-Item ${f}`,
    (f) => `[IO.File]::WriteAllText("${f}", "x")`,
  ],
};

test('cambiar o borrar una pieza de la guardia pide el mismo sí que cambiar la puerta', () => {
  assert.ok(PIEZAS.length);
  for (const [herramienta, comandos] of Object.entries(LO_CAMBIAN))
    for (const comando of comandos) {
      const laPuerta = contesta(herramienta, comando(PUERTA));
      assert.equal(laPuerta?.permissionDecision, 'ask', comando(PUERTA));
      for (const pieza of PIEZAS) {
        const suya = contesta(herramienta, comando(pieza));
        assert.deepEqual(JSON.parse(JSON.stringify(suya).replaceAll(pieza, PUERTA)), laPuerta, comando(pieza));
      }
    }
});

test('la carpeta entera tampoco se borra, se mueve ni se reemplaza callada; leerla, sí', () => {
  for (const comando of [
    `rm -r ${CARPETA}`,
    `mv ${CARPETA} otra`,
    `cp -r otra/guardia scripts/lib/`,
    `rm ${CARPETA}/*`,
    `cd scripts/lib && rm guardia/firmar.mjs`,
  ])
    assert.equal(contesta('Bash', comando)?.permissionDecision, 'ask', comando);
  for (const comando of [`ls ${CARPETA}`, `cat ${PIEZAS.join(' ')}`, `grep -rn decidirSobre ${CARPETA}`])
    assert.equal(contesta('Bash', comando), null, comando);
});
