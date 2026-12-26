// Pruebas de scripts/lib/produccion.mjs: las pruebas y el ensayo corren mientras el guardián lee, y nada sale sin su
// «pasa». Y es uno solo para toda la lista. Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { conTienda, SANA } from './tienda.mjs';
import { apuntarVeredicto, revisar, subir } from '../lib/produccion.mjs';
import { elMismoRevisor } from '../lib/produccion/veredicto.mjs';
import { cambiar, pausar } from '../lib/produccion/lista.mjs';

const BOTON = { 'pagina.txt': `${SANA}Botón\n` };

/** El guardián contesta sobre ese commit, como lo apunta su gancho. */
function contesta({ raiz, base }, { hoja, commit }, como, mas = {}) {
  const conversacion = path.join(base, 'agente.jsonl');
  const abrio = { type: 'tool_use', name: 'Read', input: { file_path: hoja } };
  fs.writeFileSync(conversacion, `${JSON.stringify({ type: 'assistant', message: { content: [abrio] } })}\n`);
  return apuntarVeredicto(raiz, {
    agent_type: 'guardian',
    agent_id: 'a1',
    session_id: 's1',
    last_assistant_message: `Miré todo.\n\nVEREDICTO ${commit.slice(0, 7)}: ${como}`,
    agent_transcript_path: conversacion,
    ...mas,
  });
}
/** Espera a que el ensayo haya corrido y pasa algo: a esa hora el guardián sigue leyendo. */
async function cuandoEnsaye(t, hacer) {
  while (!t.ensayos().length) await new Promise((si) => setTimeout(si, 5));
  assert.equal(t.enVivo(), SANA, 'sin su «pasa», producción sigue igual');
  return hacer();
}

test('se ensaya mientras el guardián lee, y sale cuando dice que pasa', () =>
  conTienda(
    async (t) => {
      const hoja = t.hacer(1, BOTON, '');
      const va = subir(t.raiz, 1);
      await cuandoEnsaye(t, () => contesta(t, hoja, 'pasa'));
      const r = await va;
      assert.ok(r.arriba, r.no ?? r.mal);
      assert.match(t.enVivo(), /Botón/);
      assert.equal(t.lista().lista[0].revisado.commit, hoja.commit, 'lo que apuntó el gancho no se pisó');
    },
    { copia: true },
  ));

test('si dice que no, no sale: producción quieta, y el proyecto en la rama del cambio', () =>
  conTienda(
    async (t) => {
      const hoja = t.hacer(1, BOTON, '');
      const va = subir(t.raiz, 1);
      await cuandoEnsaye(t, () => contesta(t, hoja, 'no pasa'));
      assert.match((await va).no, /el guardián dijo que no pasa/);
      assert.deepEqual([t.enVivo(), t.enRemoto(), t.publicaciones()], [SANA, SANA, 0]);
      assert.equal(t.git('branch', '--show-current'), 'atajo/1-poner-el-boton');
      const [c] = t.lista().lista;
      assert.deepEqual([c.estado, c.devueltas.length], ['falta', 1]);
      assert.match((await subir(t.raiz, 1)).no, /no pasa/, 'y repetirlo no lo salta');
    },
    { copia: true },
  ));

test('si falla en el ensayo y el guardián dice «pasa» después, ese commit no se vuelve a intentar', () =>
  conTienda(
    async (t) => {
      const hoja = t.hacer(1, { 'pagina.txt': 'ERROR\n' }, '');
      assert.ok((await subir(t.raiz, 1)).ensayo, 'la copia se dañó');
      assert.equal(contesta(t, hoja, 'pasa'), null);
      assert.match((await subir(t.raiz, 1)).no, /falta que lo revise/);
      assert.deepEqual([t.enVivo(), t.lista().lista[0].intentos.length], [SANA, 1]);
    },
    { copia: true },
  ));

test('si no contesta, o contesta de otro commit, tampoco sale', () =>
  conTienda(async (t) => {
    const hoja = t.hacer(1, BOTON, '');
    assert.match((await subir(t.raiz, 1)).no, /no contestó en diez minutos, y sin él no sale/);
    assert.equal(contesta(t, hoja, 'pasa').pasa, true);
    // Cambió después de que lo aprobó: el que vale es otro, y ese todavía no lo ha leído
    fs.writeFileSync(path.join(t.carpeta, 'pagina.txt'), `${SANA}Botón rojo\n`);
    revisar(t.raiz, 1, { guardar: 'rojo' });
    assert.match((await subir(t.raiz, 1)).no, /no contestó/);
    assert.deepEqual([t.enVivo(), t.enRemoto()], [SANA, SANA]);
  }));

test('si la persona pide parar mientras se espera al guardián, no sale', () =>
  conTienda(
    async (t) => {
      const hoja = t.hacer(1, BOTON, '');
      const va = subir(t.raiz, 1);
      await cuandoEnsaye(t, () => {
        pausar(t.raiz);
        contesta(t, hoja, 'pasa');
      });
      assert.match((await va).no, /la persona pidió parar: no salió/);
      assert.deepEqual([t.enVivo(), t.enRemoto()], [SANA, SANA]);
    },
    { copia: true },
  ));

test('el que sigue va al mismo guardián, si acaba de contestar y es de esta conversación', () =>
  conTienda(async (t) => {
    contesta(t, t.hacer(1, BOTON, ''), 'pasa');
    const f = t.lista();
    const { cuando } = f.revisor;
    assert.equal(elMismoRevisor(f, 's1', cuando + 60_000), 'a1');
    assert.equal(elMismoRevisor(f, 's1', cuando + 6 * 60_000), '', 'lo que leyó ya se enfrió: sale igual uno nuevo');
    assert.equal(elMismoRevisor(f, 'otra', cuando + 60_000), '');
    cambiar(t.raiz, (hoy) => {
      hoy.revisor.van = 8;
    });
    assert.equal(elMismoRevisor(t.lista(), 's1', cuando + 60_000), '', 'ya lleva muchos');
  }));
