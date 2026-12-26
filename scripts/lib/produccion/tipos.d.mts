// La firma y el cambio: los dos objetos que viajan por toda la entrega a producción, con lo que trae cada campo y quién
// lo escribe. La firma vive en .atajo/firmas/produccion.json, con sus cambios adentro: lo que está aquí es lo que hay
// en disco, y por eso todo es JSON. Una hora es siempre un número de milisegundos (Date.now()).
//
// Esto no corre: es para leerlo y para que tsc revise a quien los usa (scripts/jsconfig.json).
//
// EN: The signature and the change: the two objects that travel through the whole road to production, with what each
// field holds and who writes it. The signature lives in .atajo/firmas/produccion.json with its changes inside, so this
// is what's on disk and everything is JSON. A time is always a number of milliseconds. Nothing here runs: it is for
// reading, and for tsc to check whoever uses them.

/** Una dirección que dice si la página está sana. */
export interface Direccion {
  url: string;
  /** La palabra que solo sale cuando de verdad carga. */
  dice?: string;
  /** Al mirar un ensayo: la dirección de la copia, para saber si se fue de ahí. No queda en disco. */
  copia?: string;
}

/** Lo que se necesita para mirar si algo quedó sano: producción, o la copia puesta en su lugar. */
export interface Mirada {
  sana: Direccion[];
  /** Una dirección que dice el commit que está en vivo, o ''. */
  sale: string;
  /** Segundos que se demora en salir, si no hay `sale`. */
  tarda: number;
  /** La dirección de la copia, si es un ensayo. */
  enCopia?: string;
}

/** Lo que se firma aparte, con --tambien. */
export type Tambien = 'datos' | 'despliegue';

export interface Canal {
  /** «Slack» */
  donde: string;
  /** Sin el #. */
  canal: string;
  id?: string;
}

/** Cómo se prueba, por dónde sale y cómo se mira. Los comandos se copian aquí al firmar: después no cambian. */
export interface Como extends Mirada {
  /** La rama de producción. */
  rama: string;
  /** El remoto de git, o '' si no tiene. */
  remoto: string;
  /** El comando de las pruebas. */
  pruebas: string;
  /** El comando que publica, o '' si sale con el push. */
  desplegar: string;
  /** El comando que pone el cambio en una copia, o ''. */
  ensayar: string;
  /** La dirección de la copia, si siempre es la misma; o ''. */
  copia: string;
  /** El comando que vuelve rápido a la versión de antes, o ''. */
  volver: string;
  /** El comando que muestra lo último que dejó escrito el servidor, o ''. */
  registro: string;
  /** Cada cambio queda como un PR: nada llega a producción. */
  porPr?: boolean;
  /** «ana/tienda», si va por PR. */
  repo?: string;
}

/** Lo que se le muestra a la persona, antes de que escriba «firmo». */
export interface Propuesta extends Como {
  /** El nombre de la carpeta: así se le nombra. */
  proyecto: string;
  /** Dónde está el proyecto en este computador. */
  carpeta: string;
  /** Cuándo se vence. */
  hasta: number;
  /** Los canales donde se pueden preguntar dudas de esta lista. */
  equipo: Canal[];
  tambien: Tambien[];
  lista: Cambio[];
  /** Los archivos que ya estaban por fuera de git al firmar: esos no frenan. */
  sueltos: string[];
  /** Lo que faltaba de la lista anterior, si esta la reemplaza. */
  reemplaza?: string[];
}

/** La lista firmada. */
export interface Firma extends Propuesta {
  // Al firmar (lib/firmas.mjs)

  /** La conversación donde se firmó. */
  sesion: string;
  /** El archivo de esa conversación: ahí se busca el «firmo» antes de usarla. */
  conversacion: string;
  /** Cuándo se le mostró la propuesta. */
  creada: number;
  /** Cuándo firmó. También es lo que distingue esta firma de otra. */
  firmada: number;
  /** Lo que escribió: «firmo». */
  palabras: string;

  // Mientras se trabaja (lista.mjs)

  /** El número del cambio que se está subiendo. Si quedó aquí y el programa ya no corre, es que se cortó. */
  sube?: number;
  /** El programa que lo está subiendo; 0 cuando terminó. */
  pid?: number;
  /** Desde cuándo está en eso. */
  desde?: number;
  /** La conversación que la lleva ahora, si no es donde se firmó. */
  trabaja?: string;
  /** Veces seguidas que se le dijo a Claude «sigue» sin que cambiara nada en el proyecto. */
  empujones?: number;
  /** Cómo estaba el proyecto en el último empujón. */
  huella?: string;
  /** El número del cambio que dejó mala la producción: nada más sube hasta recuperarla. */
  emergencia?: number;
  /** Una tanda dañó producción, y qué pasó: desde ahí van de a uno. */
  deAUno?: { cuales: number[]; detalle: string };
  /** Por qué lo que se firmó no sirve para ensayar. */
  ensayoNo?: string;

  // Lo que escriben los ganchos

  /** Cuándo pidió parar. */
  pausa?: number;
  /** Los permisos y preguntas que nadie contestó, y en qué parte de la conversación están. */
  pidio?: { que: string; cuando: number; donde?: string; id?: string }[];
  /** El guardián que lleva esta lista: si acaba de contestar, se le manda el que sigue en vez de abrir otro. */
  revisor?: { id: string; sesion: string; cuando: number; van: number };
  /** Ya no sube nada más. `sola`: porque no quedaba nada por hacer. */
  cerrada?: { cuando: number; porque: string; sola?: boolean };
}

/**
 * falta: por hacer. subiendo: ya salió de aquí y no consta que quedara sano. arriba: en vivo y sano. revision: su PR
 * espera a una persona. espera: depende de alguien. apartada: no va a salir, y `porque` dice la razón.
 */
export type Estado = 'falta' | 'subiendo' | 'arriba' | 'revision' | 'espera' | 'apartada';

/** Una vez que no salió bien. A la tercera queda apartado. */
export interface Intento {
  commit?: string;
  cuando: number;
  /** Lo que pasó, con lo que contestó la página. */
  detalle: string;
  /** Falló en la copia: producción no se tocó. */
  ensayo?: boolean;
}

/** La versión completa de antes, y los números de los que salen con ella. */
export interface VersionDeAntes {
  a: string;
  salen: number[];
}

/** Un cambio de la lista. */
export interface Cambio {
  /** Su número, desde el 1. */
  n: number;
  /** Lo que se firmó, en palabras de la persona. */
  que: string;
  estado: Estado;
  /** Por qué espera o quedó apartada. */
  porque?: string;
  intentos: Intento[];

  // Antes de subir

  /** Su rama: atajo/1-poner-el-boton. */
  rama?: string;
  /** El número del cambio sobre el que se hizo, si aún no había salido, y en qué commit estaba (tanda.mjs). */
  sobre?: number;
  base?: string;
  /** El último commit de su rama que se mandó a revisar. */
  commit?: string;
  /** El archivo que lee el guardián. */
  hoja?: string;
  /**
   * Lo que dijo el guardián. Vale para ese commit exacto. `avisos` es lo que notó sin frenar el cambio, y `contado`
   * dice que ya le llegó a la persona.
   */
  revisado?: {
    commit: string;
    pasa: boolean;
    cuando: number;
    dijo: string;
    avisos: string[];
    contado?: boolean;
    /** Eran unas palabras: las releyó quien las cambió. */
    propio?: boolean;
  };
  /** Las veces que el guardián lo devolvió antes, hasta tres: en qué commit y qué dijo. Va en el PR. */
  devueltas?: { commit: string; dijo: string }[];
  /** El mensaje del commit, si el repo no acepta como título lo que se firmó. */
  mensaje?: string;
  /** Con qué se ensayó y qué se miró. Va en el PR. */
  ensayado?: { comando: string; miradas: Direccion[] };

  // Al subir

  /** En qué commit estaba producción antes: a ese se vuelve. */
  antes?: string;
  /** Producción ya venía mala: a `antes` no se vuelve. */
  veniaMala?: boolean;
  /** El commit que salió. */
  subio?: string;
  /** Los que salen con él, porque iban debajo, y el commit de cada uno. */
  con?: { n: number; subio: string }[];
  /** Hasta dónde llegó, por si se corta: falta desplegarlo, o solo falta mirar si quedó sana. */
  paso?: 'desplegar' | 'mirar';
  /** Se está volviendo a la versión de antes, y por qué. */
  volviendo?: Vuelta & { detalle: string };
  /** La dirección de su PR. */
  pr?: string;

  // Después

  /** La persona pidió quitarlo: no se retoma. */
  fuera?: boolean;
  /** Está en vivo con otros encima: `empezar` lo recibe para arreglarlo sin sacarlo. */
  adelante?: boolean;
  /** Mientras se arregla así: el commit suyo que sigue en vivo. */
  enVivo?: string;
}

/** Por qué se vuelve atrás. Sin nada de esto, el cambio dañó producción. */
export interface Vuelta {
  /** La persona pidió quitarlo. */
  fuera?: boolean;
  /** Producción estaba sana: sale para mejorarlo. */
  sana?: boolean;
  /** Otros van encima: se vuelve a la versión completa de antes. */
  entera?: VersionDeAntes | null;
  /** El programa se había cortado volviendo. */
  retoma?: boolean;
}

/** Lo que un cambio agrega en un archivo. */
export interface Escrito {
  ruta: string;
  /** No existía en producción: aquí están todos sus renglones, y no solo los que cambiaron. */
  nuevo: boolean;
  renglones: string[];
}

/** El cambio ya revisado y junto a lo último de producción: lo que se prueba, se ensaya y sale. */
export interface Junto {
  rama: string;
  /** El commit que aprobó el guardián. */
  commit: string;
  archivos: string[];
  /** Desde dónde empieza lo suyo, si va encima de otro de la lista. */
  base?: string;
  /** Los que van debajo y salen con él, desde el primero. */
  abajo?: { n: number; rama: string; commit: string; base?: string }[];
  /** Dónde está producción. */
  antes: string;
  /** El commit con las dos cosas. */
  nuevo: string;
}

/** Cómo terminó una orden. `subir` y `volver` contestan uno de estos, y scripts/produccion.mjs lo cuenta. */
export interface Resultado {
  /** Quedó en producción y sana: su commit. */
  arriba?: string;
  /** Quedó en un PR: su dirección. */
  pr?: string;
  /** El que sigue. */
  sigue?: Cambio | null;
  /** De cuál se habla, si no es el que se pidió. */
  n?: number;
  /** Los que ya quedaron en producción en esta misma orden, además de ese. */
  salieron?: number[];
  /** La tanda no salió junta: estos sí se pueden subir, en ese orden. */
  separa?: number[];
  deAUno?: boolean;
  /** Los que salieron en la misma tanda y, juntos, dañaron producción. */
  juntos?: number[];
  /** No se hizo, y por qué. */
  no?: string;
  /** Espera el sí de la persona, y por qué. */
  espera?: string;
  /** Por dónde se sigue, si espera. */
  salida?: string;
  /** Dañó producción, o no pasó el ensayo: qué pasó. */
  mal?: string;
  /** Volvió, y ni así quedó sana. */
  sigueMal?: string;
  /** Fue en el ensayo. */
  ensayo?: boolean;
  /** Cómo está la página de verdad después del ensayo, si no está igual. */
  suPagina?: string;
  /** Cuántos intentos van, y cuántos fueron ensayos. */
  van?: number;
  ensayos?: number;
  apartada?: boolean;
  /** Salió sin haber dañado nada. */
  salio?: 'mejorar' | 'quitar';
  sana?: boolean;
  /** Los que iban encima y salieron con él. */
  salen?: number[];
}
