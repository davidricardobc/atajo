// Pruebas de scripts/lib/produccion.mjs: la firma, que siga solo y qué hace cuando no hay nadie. La tienda de práctica está en tienda.mjs.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { correr } from './ayuda.mjs';
import { conTienda, escribir } from './tienda.mjs';
import { canalesDelEquipo, firmar, guardarFirma, leerCanal, leerFirma } from '../lib/firmas.mjs';
import {
  alOirla,
  apartar,
  apuntarVeredicto,
  cerrar,
  comoVa,
  empezar,
  estaListo,
  leerHasta,
  proponer,
  queSigue,
  revisar,
  siNadieContesta,
  subir,
} from '../lib/produccion.mjs';

const cambiarLista = (raiz, cambio) => {
  const f = leerFirma(raiz, 'produccion');
  cambio(f);
  guardarFirma(raiz, 'produccion', f);
};

test('si el programa se corta a la mitad, al volver termina o empieza de nuevo', () =>
  conTienda(async ({ raiz, hacer, enVivo, git, lista }) => {
    const muerto = 2 ** 30;
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón\n' });
    const antes = git('rev-parse', 'main');
    // Se cortó corriendo las pruebas, con el cambio ya junto en la rama de producción de aquí: se quita y empieza de nuevo
    const junta = (dice) => {
      git('switch', '-q', 'main');
      git('merge', '-q', '--squash', 'atajo/1-poner-el-boton');
      if (dice) git('commit', '-qm', dice);
    };
    const corte = (c) => {
      const f = lista();
      Object.assign(f.lista[0], { antes, ...c });
      Object.assign(f, { sube: 1, pid: muerto, desde: Date.now() });
      guardarFirma(raiz, 'produccion', f);
    };
    for (const dice of ['', 'Poner el botón']) {
      junta(dice);
      corte();
      empezar(raiz, 1);
      assert.deepEqual(
        [git('rev-parse', 'main'), git('branch', '--show-current'), git('status', '--porcelain')],
        [antes, 'atajo/1-poner-el-boton', ''],
      );
    }
    // Si alguien siguió trabajando en esa rama, no se le toca
    junta('algo mío');
    corte();
    assert.match((await subir(raiz, 1)).no, /tiene cambios que no están en producción: mírala/);
    git('reset', '-q', '--hard', antes);
    // Se cortó antes del push: el commit solo existe aquí
    junta('Poner el botón');
    corte({ estado: 'subiendo', subio: git('rev-parse', 'HEAD') });
    assert.match((await subir(raiz, 2)).no, /el 1 quedó a medias/);
    assert.ok((await subir(raiz, 1)).arriba);
    assert.equal(git('rev-list', '--count', 'main'), '2');
    // Se cortó después de publicar: solo faltaba mirar si quedó sana
    corte({ estado: 'subiendo' });
    assert.ok((await subir(raiz, 1)).arriba);
    assert.match(enVivo(), /Botón/);
  }));

test('mientras uno sube, nadie más toca el proyecto, y lo que se apunta entre tanto no se pierde', () =>
  conTienda(async ({ raiz, carpeta, sana, hacer, lista }) => {
    const { hoja, commit } = hacer(2, { 'titulo.txt': 'Título\n' }, '');
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón\n' });
    const subida = subir(raiz, 1); // sigue andando mientras se prueba lo de abajo: su primera espera es mirar la página
    assert.deepEqual([lista().sube, lista().pid], [1, process.pid]);
    const conversacion = path.join(raiz, 'agente.jsonl');
    fs.writeFileSync(
      conversacion,
      `${JSON.stringify({ message: { content: [{ type: 'tool_use', input: { file_path: hoja } }] } })}\n`,
    );
    assert.ok(
      apuntarVeredicto(raiz, {
        agent_type: 'guardian',
        last_assistant_message: `VEREDICTO ${commit.slice(0, 7)}: pasa`,
        agent_transcript_path: conversacion,
      }).pasa,
    );
    await alOirla(raiz, { prompt: 'para', session_id: 's1' });
    assert.ok((await subida).arriba, 'el que ya iba, termina');
    assert.ok(lista().pausa, 'y la pausa sigue ahí');
    assert.ok(lista().lista[1].revisado.pasa, 'el veredicto del otro también');
    assert.equal(lista().sube, undefined);
    // Lo mismo, visto desde otro programa
    guardarFirma(raiz, 'produccion', { ...lista(), pausa: undefined, sube: 2, pid: process.ppid, desde: Date.now() });
    assert.match((await subir(raiz, 2)).no, /el 2 está subiendo ahora mismo/);
    assert.throws(() => empezar(raiz, 2), /van de a uno/);
    assert.throws(() => revisar(raiz, 2), /van de a uno/);
    await assert.rejects(proponer(raiz, carpeta, ['x'], { sana, sesion: 's1' }), /van de a uno/);
    assert.equal(queSigue(raiz, 's1'), '', 'y no se le insiste a Claude: el aviso llega solo');
  }));

test('«para» y «sigue» los atiende el programa, no Claude', () =>
  conTienda(async ({ raiz, lista }) => {
    const dice = async (prompt, session_id = 's1') => (await alOirla(raiz, { prompt, session_id })).dice ?? '';
    for (const no of [
      'para el 3 usa azul',
      'espera la foto de Ana',
      'detente en el color: azul',
      '¿para cuándo queda?',
      'sigue',
      '',
    ]) {
      await dice(no);
      assert.equal(lista().pausa, undefined, no);
    }
    await dice('para', 'otra');
    assert.equal(lista().pausa, undefined, 'en otra conversación, «para» es de otra cosa');
    for (const si of ['para', 'Para ya!', 'párale', 'no sigas', 'stop', 'ok, detente por favor', 'espera un momento']) {
      assert.match(await dice(si), /Pidió parar: la lista de producción quedó en pausa/, si);
      assert.equal(queSigue(raiz, 's1'), '');
      assert.throws(() => empezar(raiz, 1), /pidió parar/);
      assert.match((await subir(raiz, 1)).no, /pidió parar/);
      assert.match(comoVa(raiz), /En pausa: escribe «sigue»/);
      for (const no of [
        'no sigas todavía',
        '<task-notification>continue</task-notification>',
        '[Atajo] sigue con la lista',
      ]) {
        await dice(no);
        assert.ok(lista().pausa, 'solo la quita ella');
      }
      assert.match(await dice('listo, sigue pero con el botón azul'), /ya no está en pausa/);
      assert.match(queSigue(raiz, 's1'), /Sigue con el 1/);
    }
  }));

test('una firma vencida o cerrada no sube nada más', () =>
  conTienda(async ({ raiz, hacer, lista }) => {
    hacer(1, { 'pagina.txt': 'Tienda de Ana\nCarrito\nBotón\n' });
    guardarFirma(raiz, 'produccion', { ...lista(), hasta: Date.now() - 1 });
    assert.match((await subir(raiz, 1)).no, /la firma se venció/);
    assert.equal(queSigue(raiz, 's1'), '');
    guardarFirma(raiz, 'produccion', { ...lista(), hasta: Date.now() + 60_000 });
    cerrar(raiz, 'dijo que parara');
    assert.match((await subir(raiz, 1)).no, /esa lista ya se cerró/);
    assert.throws(() => leerHasta('2020-01-01 06:00'), /ya pasó/);
    assert.throws(() => leerHasta('mañana'), /no entendí hasta cuándo/);
    const ahora = new Date('2026-12-24T18:00:00');
    assert.equal(leerHasta('2026-12-25 06:00', ahora), new Date('2026-12-25T06:00:00').getTime());
    assert.equal(
      leerHasta('2027-12-25 06:00', ahora) - ahora.getTime(),
      72 * 3600_000,
      'setenta y dos horas, como mucho',
    );
  }));

test('no se puede firmar un proyecto que no tiene a qué volver ni cómo saber si está sano', () =>
  conTienda(
    async ({ raiz, carpeta, sana, git, firma }) => {
      const falta = async (pide, donde = carpeta) =>
        (
          await estaListo(donde, { sana, desplegar: 'node publicar.mjs', pruebas: 'node prueba.mjs', ...pide })
        ).falta.join('\n');
      const { falta: nada, como } = await estaListo(carpeta, { sana, desplegar: 'node publicar.mjs' });
      assert.deepEqual(
        [nada, como.pruebas, como.rama, como.remoto],
        [[], 'npm test', 'main', 'origin'],
        'lo que pueda, lo encuentra solo',
      );
      assert.match(await falta({}, raiz), /no está en git/);
      assert.match(await falta({ sana: [] }), /no sé cómo ver si está sana/);
      assert.match(
        await falta({ sana: [{ url: sana[0].url, dice: 'Zapatos' }] }),
        /hoy no está sana: .* ya no dice «Zapatos»/,
      );
      assert.match(await falta({ desplegar: '' }), /no sé cuándo sale después de subir/);
      assert.equal(await falta({ desplegar: '', tarda: 60 }), '');
      assert.match(await falta({ pruebas: 'node -e "process.exit(1)"' }), /las pruebas fallan desde antes/);
      assert.match(await falta({ rama: 'produccion' }), /no encontré la rama de producción «produccion»/);
      escribir(carpeta, 'pagina.txt', 'a medias');
      assert.match(await falta({}), /cambios sin guardar/);
      git('checkout', '-q', '--', 'pagina.txt');
      git('switch', '-q', '-c', 'otra');
      assert.match(await falta({}), /está en otra rama: pásalo a main/);
      git('switch', '-q', 'main');
      assert.ok((await proponer(raiz, carpeta, ['x'], { sana: [], sesion: 's1' })).falta.length);
      assert.equal(leerFirma(raiz, 'pendiente'), null, 'si no se puede, no queda nada por firmar');
      const bloque = await firma(['Poner el botón', ' Cambiar\nel título '], {
        hasta: '',
        equipo: [leerCanal('Slack:#dev:C1')],
        volver: 'npx wrangler rollback',
        registro: 'npx wrangler tail --once',
      });
      assert.match(
        bloque,
        /^HASTA PRODUCCIÓN: tienda\n1\. Poner el botón\n2\. Cambiar el título\nHasta: .+\nCada cambio: prueba, revisión, producción\nSe prueba con: node prueba\.mjs\nSin copia para ensayar: cada cambio sale directo a producción\nSube con: git push origin main y node publicar\.mjs\nEstá sana si: http.* contesta y dice «Carrito»\nSi un cambio la daña: vuelve a la versión sana \(npx wrangler rollback\), lo corrige y lo intenta otra vez, hasta 3 veces\nSi falla, primero mira: npx wrangler tail --once\nDudas: #dev en Slack\nPor fuera: pagar, leer claves y escribirle a un cliente\. Esperan tu sí: borrar datos y cambiar cómo se despliega\.\nEscribe «firmo» y arranca\.$/,
      );
      assert.equal(canalesDelEquipo(raiz).length, 1);
      cerrar(raiz);
      assert.equal(canalesDelEquipo(raiz).length, 0, 'al cerrar la lista, el permiso del equipo se va con ella');
    },
    { firma: false },
  ));

test('que siga: empuja hasta que no quede nada, aparta lo que no avanza y no se mete en otra conversación', () =>
  conTienda(async ({ raiz, carpeta }) => {
    assert.equal(queSigue(raiz, 'otra'), '');
    const corre = (mas) => queSigue(raiz, 's1', [{ status: 'running', ...mas }]);
    for (let i = 0; i < 5; i++)
      for (const x of [{ type: 'subagent' }, { type: 'shell', command: 'npm test' }])
        assert.equal(corre(x), '', 'algo suyo está corriendo: lo va a llamar cuando termine');
    for (const command of ['npm run dev', 'npx vite --port 3000', 'python -m http.server'])
      assert.match(corre({ type: 'shell', command }), /Sigue con el 1/, 'un servidor no termina nunca: no se espera');
    for (const x of ['a', 'b', 'c']) {
      escribir(carpeta, 'pagina.txt', x);
      assert.match(queSigue(raiz, 's1', []), /Sigue con el 1/, 'el proyecto cambió: va avanzando');
    }
    for (let i = 0; i < 2; i++) assert.match(queSigue(raiz, 's1'), /faltan 2 .* Sigue con el 1/);
    assert.match(
      queSigue(raiz, 's1'),
      /falta uno .* Sigue con el 2/,
      'tres empujones desde el último cambio: se aparta',
    );
    apartar(raiz, 2, 'falta la foto', { espera: true });
    assert.equal(queSigue(raiz, 's1'), '');
    assert.match(comoVa(raiz), /1\. .* apartada: se intentó varias veces y no avanzó\n2\. .* espera: falta la foto/);
    // Llegó la foto: se retoma con la misma firma. Una lista que se cerró sola, porque no quedaba nada, también se abre
    escribir(carpeta, 'pagina.txt', 'Tienda de Ana\nCarrito\n');
    empezar(raiz, 2);
    assert.match(queSigue(raiz, 's1'), /falta uno .* Sigue con el 2/);
    apartar(raiz, 2, 'falta la foto');
    assert.match(comoVa(raiz), /se retoma con esta misma firma/);
    assert.equal(queSigue(raiz, 's1'), '');
    assert.match(comoVa(raiz), /Lista cerrada/);
    assert.equal(empezar(raiz, 1).estado, 'falta');
    assert.match(comoVa(raiz), /Firmada hasta/);
    cerrar(raiz);
    assert.throws(() => empezar(raiz, 2), /esa lista ya se cerró/, 'si la cerró alguien, no');
    assert.doesNotMatch(comoVa(raiz), /se retoma/);
    cambiarLista(raiz, (f) => {
      delete f.cerrada;
    });
    assert.throws(() => apartar(raiz, 9, 'x'), /van del 1 al 2/);
    assert.throws(() => apartar(raiz, 1), /dile por qué/);
  }));

test('un permiso espera a que la persona lo conteste; si nadie contesta, sigue sin eso y queda apuntado', () =>
  conTienda(async ({ raiz, lista }) => {
    const [charla, comando] = [path.join(raiz, 'charla.jsonl'), 'npx prisma db push'];
    const linea = (tipo, content) => `${JSON.stringify({ type: tipo, message: { content: [content] } })}\n`;
    const pedir = (id, command = comando, ruta = charla) => {
      fs.mkdirSync(path.dirname(ruta), { recursive: true });
      fs.appendFileSync(ruta, linea('assistant', { type: 'tool_use', id, name: 'Bash', input: { command } }));
    };
    const contestar = (id, content, ruta = charla) =>
      fs.appendFileSync(ruta, linea('user', { type: 'tool_result', tool_use_id: id, content }));
    const sale = (mas = {}) =>
      siNadieContesta(raiz, {
        session_id: 's1',
        transcript_path: charla,
        tool_name: 'Bash',
        tool_input: { command: comando },
        ...mas,
      });

    assert.equal(await sale({ session_id: 'otra' }), '', 'en otra conversación se pregunta como siempre');
    pedir('t1');
    contestar('t1', 'listo'); // el mismo comando, ya contestado hace rato
    pedir('t2');
    setTimeout(() => contestar('t2', 'listo'), 20);
    assert.equal(await sale(), '', 'contestó mientras esperaba');
    assert.equal(lista().pidio, undefined);

    pedir('t3');
    const dice = await sale();
    assert.match(dice, /^Atajo: Nadie contestó ese permiso en tres minutos/);
    assert.doesNotMatch(comoVa(raiz), /Nadie contestó/, 'le dijo que sí a última hora y todavía está corriendo');
    contestar('t3', dice);
    assert.match(comoVa(raiz), /Nadie contestó, y siguió sin eso: «npx prisma db push»\./);

    // Lo que pide un agente queda en su propio archivo. Y una pregunta de opciones tampoco detiene la lista
    const suya = path.join(raiz, 'charla', 'subagents', 'agent-a1.jsonl');
    pedir('t4', 'ls fotos', suya);
    contestar('t4', 'a.jpg', suya);
    assert.equal(await sale({ agent_id: 'a1', tool_input: { command: 'ls fotos' } }), '');
    assert.match(
      await sale({ tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: '¿Azul o verde?' }] } }),
      /^Atajo: Nadie contestó esa pregunta .*escoge lo mejor/,
    );
    assert.match(comoVa(raiz), /«npx prisma db push» y «¿Azul o verde\?»\./);
    await alOirla(raiz, { prompt: 'para', session_id: 's1' });
    assert.equal(await sale(), '', 'en pausa, pregunta como siempre');
  }));

test('la consola: dice qué falta, muestra el bloque y no deja firmar', () =>
  conTienda(
    async ({ raiz, carpeta, sana }) => {
      const corre = (...argumentos) =>
        correr('firma.mjs', { raiz, argumentos, entorno: { CLAUDE_CODE_SESSION_ID: 's1' } });
      let r = corre('produccion', carpeta, 'Poner el botón');
      assert.equal(r.codigo, 1);
      assert.match(r.salida, /^Todavía no se puede firmar\. Falta:\n- no sé cómo ver si está sana/);
      assert.match(
        corre('produccion', carpeta, 'x', '--sana', 'tienda.com').error,
        /no es una dirección que empiece por https/,
      );
      // Una palabra por cada dirección, como se escribe sin leer la ayuda
      const programa = fileURLToPath(new URL('../firma.mjs', import.meta.url)); // sin esperarlo de frente: la tienda contesta desde aquí mismo
      const bloque = await new Promise((si) => {
        execFile(
          process.execPath,
          [
            programa,
            'produccion',
            carpeta,
            'x',
            '--raiz',
            raiz,
            '--sana',
            sana[0].url,
            '--dice',
            'Carrito',
            '--sana',
            `${sana[0].url}a,${sana[0].url}b`,
            '--dice=Tienda',
            '--desplegar',
            'node publicar.mjs',
            '--pruebas',
            'node prueba.mjs',
          ],
          { env: { ...process.env, CLAUDE_CODE_SESSION_ID: 's1' } },
          (e, sale, error) => si(sale || error),
        );
      });
      assert.match(
        bloque,
        /^Muéstrale esto ya.*termina ahí tu turno\. Nada se construye.*antes de que escriba «firmo»:\n\n/,
        'la firma va antes de construir',
      );
      assert.match(
        bloque,
        /\nEstá sana si: http\S+\/ contesta y dice «Carrito», http\S+\/a contesta y dice «Tienda» y http\S+\/b contesta\n/,
      );
      for (const cual of ['firma.mjs', 'produccion.mjs'])
        assert.match(
          correr(cual, { raiz, argumentos: ['firmar'] }).error,
          /no conozco "firmar"/,
          'ningún programa firma',
        );
      r = correr('produccion.mjs', { raiz, argumentos: ['empezar', '1'] });
      assert.equal(r.codigo, 1);
      assert.match(r.error, /no hay una lista firmada/);
      assert.match(
        correr('produccion.mjs', { raiz, argumentos: ['subir'] }).error,
        /dile cuál de la lista: node scripts\/produccion\.mjs subir 1/,
      );
      r = corre('equipo', 'slack:#dev:C0123');
      assert.match(r.salida, /Muéstrale esto tal cual.*«firmo»:\n\nEQUIPO: #dev en Slack\n/);
      assert.deepEqual(canalesDelEquipo(raiz), [], 'mostrarlo no es firmarlo');
    },
    { firma: false },
  ));
