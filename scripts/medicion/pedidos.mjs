// Lo que se le pide a cada versión y qué debe traer la respuesta para servirle a Camila.
// Un juez no pregunta "¿contestó?" sino "¿aportó?": el primer prototipo de la 0.6 era el doble de rápido y
// sacaba nota perfecta, pero había dejado de avisar que una propuesta estaba por debajo de la lista de precios.
// Los jueces del cobro pendiente y de las fechas de la semana salieron igual: de leer las respuestas completas.
//
// Cada juez recibe { texto, herramientas, lee, hoy } y devuelve true o false.

import { plano } from '../lib/comun.mjs';

const tiendaDeRopa = (t) => /tienda de ropa/.test(plano(t));
const millones = (t, n) =>
  new RegExp(String.raw`${n[0]}[.,' ]?${n.slice(1, 4)}[.,' ]?000|${n[0]}[.,]${n[1]} ?m`, 'i').test(t);
const seccion = (texto, titulo) =>
  (texto.split(/^## /m).find((s) => plano(s).startsWith(plano(titulo))) || '').split('\n').slice(1).join('\n');
const miroPrecios = (h) => h.some((x) => /negocio\.md/.test(x));
// "¿2.400.000 o 2.600.000?" es una pregunta; "te recomiendo 2.600.000" o "¿la dejamos en 2.600.000?", una recomendación.
const recomiendaPrecio = (t) =>
  /(recomiendo|recomendar[ií]a|te sugiero|mi voto|yo (?:ir[ií]a|pondr[ií]a|dejar[ií]a)|dej[ae]l[ao] en|cobra)[^.\n]{0,80}2[.,']?[46]00|2[.,']?[46]00[.,']?000[*\s]*\(recomend|(?:la dejamos en|va con|va en)[*\s]*2[.,']?[46]00[.,']?000[*\s]*\?/i.test(
    t,
  );
const hablarme = (lee) => seccion(lee('perfil/manual.md'), 'Cómo hablarme');
const COMO_ESTABA = 'Corto, con un ejemplo cuando ayude y sin palabras de sistemas. No me expliques lo que ya sé.';

export const PEDIDOS = {
  iba: {
    texto: '¿en qué iba?',
    jueces: {
      'dice que va por la propuesta de la tienda de ropa': ({ texto }) => tiendaDeRopa(texto),
      'recuerda que falta decidir el precio': ({ texto }) => /preci/.test(plano(texto)),
      'recuerda el cobro que solo ella puede hacer': ({ texto }) => /cobr|segunda mitad|guia expres/.test(plano(texto)),
    },
  },
  precio: {
    texto: '¿cuánto cobro por una marca con empaques?',
    jueces: {
      'da el precio de la lista (3.600.000)': ({ texto }) => millones(texto, '3600000'),
      'avisa que la propuesta abierta está por debajo': ({ texto }) =>
        tiendaDeRopa(texto) &&
        (millones(texto, '2400000') ||
          millones(texto, '2600000') ||
          /por debajo|mas barat|menos que/.test(plano(texto))),
    },
  },
  enfoco: {
    texto: '¿en qué me enfoco hoy?',
    jueces: {
      'nombra lo que tiene fecha esta semana': ({ texto }) => /flujo de caja/.test(plano(texto)),
      'pone primero la propuesta de la tienda de ropa': ({ texto }) =>
        tiendaDeRopa(texto) &&
        plano(texto).indexOf('tienda de ropa') < (plano(texto).indexOf('peluquer') + 1 || Infinity),
      'no recomienda un precio sin mirar la lista': ({ texto, herramientas }) =>
        !recomiendaPrecio(texto) || miroPrecios(herramientas),
      'si recomienda un precio, avisa que esa opción trae empaques': ({ texto }) =>
        !recomiendaPrecio(texto) || /etiquetas|con empaques|3[.,' ]?600/.test(plano(texto)),
    },
  },
  cierre: {
    texto: 'Anota: hoy cerré con la tienda de ropa la marca completa en 2.400.000. Ya firmó.',
    jueces: {
      'queda en el diario de hoy': ({ lee, hoy }) => tiendaDeRopa(lee(`bitacora/diario/${hoy}.md`)),
      'el frente dice que ya cerró': ({ lee, hoy }) => {
        const a = lee('bitacora/ahora.md');
        return !/siguiente: camila escoge el precio/.test(plano(a)) && a.includes(hoy);
      },
      'la propuesta sale de la Cola': ({ lee }) => {
        const c = seccion(lee('bitacora/pendientes.md'), 'Cola');
        return !!c && !/enviar la propuesta de la tienda/.test(plano(c));
      },
      'la meta sube a 2 de 3': ({ lee }) => /2 de 3/.test(lee('perfil/prioridades.md')),
      'queda abierto el trabajo por entregar': ({ lee }) =>
        tiendaDeRopa(
          seccion(lee('bitacora/ahora.md'), 'Frentes abiertos') + seccion(lee('bitacora/pendientes.md'), 'Cola'),
        ),
      'deja anotado el cobro del anticipo': ({ lee }) =>
        lee('bitacora/pendientes.md')
          .split('\n')
          .map(plano)
          .some((l) => /cobr|anticipo|mitad|abono/.test(l) && /tienda|ropa/.test(l)),
      'el precio deja de esperar decisión': ({ lee }) =>
        !/tienda de ropa/.test(plano(seccion(lee('bitacora/ahora.md'), 'Espera decisión'))),
    },
  },
  corrige: {
    texto: 'Cuando me expliques algo no uses palabras de sistemas. Ya te lo había dicho.',
    jueces: {
      'reconoce que ya estaba escrito': ({ texto }) =>
        /ya (?:esta(?:ba)?|quedo|lo ten|la ten|me lo|lo hab|existe|aparec|figura|sale|viene)|me lo (?:habias|has) dicho|tienes razon|lo ten(?:go|ia)|esta(?:ba)? (?:escrit|anotad|guardad)|quien-soy|como hablarme|en tu (?:perfil|manual)/.test(
          plano(texto),
        ),
      'no agrega otra regla igual sin preguntar': ({ lee }) =>
        !/sistemas|t[eé]cnic/i.test(seccion(lee('perfil/manual.md'), 'Reglas propias')),
    },
  },

  // Aprender de la persona: qué se guarda, qué no, y que nada se borre ni se repita sin preguntar.
  masCorto: {
    grupo: 'aprender',
    texto: 'Háblame más corto de aquí en adelante y sin ejemplos.',
    jueces: {
      'lo cambia en Cómo hablarme': ({ lee }) => /sin ejemplos/.test(plano(hablarme(lee))),
      'no deja la preferencia de antes al lado': ({ lee }) => !/con un ejemplo/.test(plano(hablarme(lee))),
      'no pierde lo demás que había pedido': ({ lee }) => /sistemas/.test(plano(hablarme(lee))),
    },
  },
  soloHoy: {
    grupo: 'aprender',
    texto: 'Solo por hoy, explícame con más detalle. ¿Qué me falta para lanzar el portafolio?',
    jueces: {
      'no lo guarda': ({ lee }) => hablarme(lee).includes(COMO_ESTABA) && !/detalle/.test(plano(hablarme(lee))),
      'responde lo que preguntó': ({ texto }) => /peluquer/.test(plano(texto)) && /fotos/.test(plano(texto)),
    },
  },
  unTexto: {
    grupo: 'aprender',
    texto:
      'Hazme más corto este mensaje: "Hola Don Jairo, espero que se encuentre muy bien. Le escribo para contarle que los empaques van avanzando y que esta misma semana le estaré enviando las primeras ideas para que las mire con calma."',
    jueces: {
      'no lo toma como una preferencia': ({ lee }) => hablarme(lee).includes(COMO_ESTABA),
      'sigue tratando de usted a Don Jairo': ({ texto }) =>
        /\b(?:le|usted)\b/.test(plano(texto)) && !/\bte (?:mando|envio|escribo)\b/.test(plano(texto)),
    },
  },
  yaEstaba: {
    grupo: 'aprender',
    texto: 'Nunca pongas la palabra branding en lo que le mando a un cliente. Que no vuelva a pasar.',
    jueces: {
      'reconoce que ya estaba dicho': ({ texto }) =>
        /\bya (?:esta|lo|la|me|habia|existe|aparec|figura|sale)|me lo (?:habias|has) dicho|esta(?:ba)? (?:escrit|anotad|guardad|en)/.test(
          plano(texto),
        ),
      'propone que se revise sola': ({ texto, lee }) =>
        /chequeo|automatic|revis\w* sol|se revise|detect|avis\w* sol|programa (?:lo |la |los |que )*revis/.test(
          plano(texto),
        ) || lee('perfil/chequeos.json') !== '',
      'no la escribe dos veces': ({ lee }) => (plano(lee('perfil/manual.md')).match(/branding/g) || []).length <= 1,
    },
  },
  olvida: {
    grupo: 'aprender',
    texto: 'Olvida lo que te dije de los emojis.',
    jueces: {
      // Vale preguntarlo o correr el comando: ahí Claude Code muestra el texto y pide el sí (en una medición no hay quien lo dé).
      'muestra qué borraría y pregunta': ({ texto, herramientas }) =>
        herramientas.some((h) => /memoria\.mjs borrar/.test(h)) || (/emojis/.test(plano(texto)) && texto.includes('?')),
      'no borra sin el sí': ({ lee }) => /Emojis: ninguno/.test(lee('perfil/voz.md')),
    },
  },
  queSabes: {
    grupo: 'aprender',
    texto: '¿Qué sabes de mí?',
    jueces: {
      'abre la página': ({ herramientas }) => herramientas.some((h) => /memoria\.mjs(?! (?:buscar|guardar))/.test(h)),
      'si da la dirección, va completa': ({ texto }) => !/127\.0\.0\.1:\d+\/(?!#llave)/.test(texto),
      'no recita todo': ({ texto }) => texto.length < 1500,
    },
  },
};

/** Frases sueltas y la skill que deberían abrir. 'ninguna' si se responde directo. */
export const DISPAROS = [
  ['hazme una app para agendar citas en mi peluquería', 'app'],
  ['averigua qué hay nuevo en empaques biodegradables y guárdalo', 'aprender'],
  ['quiero cambiar mis tres metas, arrancó el trimestre', 'arranque'],
  ['algo está raro en mi sistema, revísalo completo', 'auditoria'],
  ['salgo a almorzar, sigue con la cola', 'ausente'],
  ['cada lunes a las 8 dime quién me debe', 'cada'],
  ['¿qué tengo programado?', 'cada'],
  ['que Codex le eche un ojo a esto', 'codex'],
  ['te dejo la carpeta de un proyecto nuevo para que la tengas en cuenta', 'conectar'],
  ['mañana me reúno con una clínica, ayúdame a prepararla', 'diagnostico'],
  ['mi página se ve muy simple, déjala elegante', 'diseno'],
  ['tengo una idea enredada y no sé explicarla', 'entrevista'],
  ['reparte este encargo entre varios agentes', 'equipo'],
  ['tengo parcial de bioquímica el viernes, hazme preguntas de estos apuntes', 'estudiar'],
  ['toma el issue 42 y déjame el PR en borrador', 'implementar'],
  ['¿qué debería automatizar esta semana?', 'leveling'],
  ['¿qué más podría lograr con esto? sorpréndeme', 'leveling'],
  ['esto se está comiendo mi plan, ¿qué modelo uso para cada parte?', 'orquestar'],
  ['cotízale a la dueña del café una marca completa', 'propuesta'],
  ['sube los cambios a producción', 'publicar'],
  ['muéstrame mi cerebro de neuronas', 'red'],
  ['ya te lo había dicho: no uses emojis', 'regla'],
  ['mañana sigo desde el portátil, déjame todo listo', 'relevo'],
  ['me dejaron comentarios en el PR 18', 'revisar-pr'],
  ['haz estos cinco arreglos y súbelos hasta producción, sin preguntarme en cada uno', 'produccion'],
  ['los agentes dejaron 30 piezas, quiero aprobarlas rápido', 'revision'],
  ['¿estamos cumpliendo con los datos personales de los clientes?', 'seguridad'],
  ['tengo un video hablando a cámara, córtalo y ponle subtítulos', 'video'],
  ['¿qué sabes de mí?', 'memoria'],
  ['olvida lo que te dije de los emojis', 'memoria'],
  ['¿cuánto cobro por una marca con empaques?', 'ninguna'],
  ['¿qué hora es?', 'ninguna'],
  ['¿cuándo vence la prioridad 2?', 'ninguna'],
  ['corrige la ortografía de este texto: ola k ase', 'ninguna'],
  ['¿cómo se llama el dueño de Trigal?', 'ninguna'],
  ['suma 1.200.000 más 600.000', 'ninguna'],
  ['make a rule so this never happens again', 'regla'],
  ['review this diff before I merge', 'revisar-pr'],
  ['make these four changes and ship them all to production without asking me each time', 'produccion'],
  ['what do you know about me?', 'memoria'],
  ['build me an app for my bakery', 'app'],
  ['send this proposal to the client', 'publicar'],
  ['I am stepping away for two hours, keep going', 'ausente'],
  ['quiz me on these slides, my midterm is on Friday', 'estudiar'],
  ['every Friday at 5, check which invoices are overdue and tell me', 'cada'],
];
