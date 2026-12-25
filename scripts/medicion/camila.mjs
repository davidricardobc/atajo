// Los datos de Camila Rojas, diseñadora de marca. Es una persona inventada: la misma de la red de ejemplo.
// Los usa scripts/medir.mjs para llenar una copia del kit y comparar versiones siempre con lo mismo.
import fs from 'node:fs';
import path from 'node:path';
import { fechaHoy } from '../lib/comun.mjs';
import { lugar } from '../lib/lugares.mjs';

/** Llena `raiz` con los datos de Camila, con fechas alrededor de `hoy`. Pisa lo que haya: solo para copias. */
export function llenarConCamila(raiz, hoy = new Date()) {
  const sitio = (ruta) => lugar(raiz, ruta); // una versión de antes de la 1.0 ya trae sus carpetas sueltas en la raíz
  const poner = (ruta, texto) => {
    const p = path.join(raiz, sitio(ruta));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(
      p,
      texto.trimStart().replace(/`((?:perfil|decisiones|proyectos)\/[^`]*)`/g, (_, r) => `\`${sitio(r)}\``),
      'utf8',
    );
  };
  const dia = (n) => fechaHoy(new Date(hoy.getTime() + n * 864e5));
  // Cada versión se mide con el manual que ella misma habría escrito. Desde la 1.0 trae "Cómo hablarme", que antes
  // quedaba solo en quien-soy.md, y la autonomía cabe en dos renglones.
  const plantilla = path.join(raiz, 'plantillas', 'manual.plantilla.md');
  const manualDeHoy = fs.existsSync(plantilla) && fs.readFileSync(plantilla, 'utf8').includes('## Cómo hablarme');
  const comoHablarme = manualDeHoy
    ? `## Cómo hablarme

- Idioma y trato: español latino, de tú.
- Corto, con un ejemplo cuando ayude y sin palabras de sistemas. No me expliques lo que ya sé.
- Ya sabe qué es: logo, mockup, vector.

`
    : '';

  poner(
    'perfil/manual.md',
    `
# Manual de Camila Rojas

${manualDeHoy ? 'Lo que Atajo lee de ti en cada conversación. Cámbialo a mano cuando quieras, o dile qué cambiar.' : `Generado por \`/arranque\` el ${dia(-40)}. \`CLAUDE.md\` lo importa; Codex lo lee al empezar. Edítalo a mano cuando quieras.`}

## Quién es la persona

- Camila Rojas (Camila). Diseñadora de marca independiente, trabaja sola y atiende negocios de barrio.
${
  manualDeHoy
    ? ''
    : `- Tu trabajo con Camila: ayudarle a recordar, enfocar y delegar. Piensas, planeas y coordinas; Camila decide y habla con la gente.
- Idioma y registro: español latino, de tú.
`
}- Detalle en \`perfil/quien-soy.md\`, \`perfil/negocio.md\` y \`perfil/voz.md\`.

${comoHablarme}## Prioridades del trimestre (hasta ${dia(50)})

1. Conseguir 3 clientes · fecha: ${dia(50)} · señal de éxito: tres contratos de diseño de marca firmados
2. Lanzar el portafolio · fecha: ${dia(20)} · señal de éxito: publicado con seis casos reales
3. Ordenar las finanzas · fecha: ${dia(50)} · señal de éxito: el flujo de caja al día cada viernes

Detalle y excepciones en \`perfil/prioridades.md\`. Día de \`/leveling\`: viernes.

## Autonomía: nivel equilibrado

${
  manualDeHoy
    ? `- Sin preguntar: sus carpetas, agentes que le sirvan a una prioridad y, en un proyecto enlazado, lo local que se puede deshacer (con un commit que diga qué, por qué y cómo se probó).
- Si no está y hay una duda, escoge la opción segura, anótala en \`decisiones/registro.md\` y sigue.`
    : `| Acción | Regla |
|---|---|
| Leer, crear y editar archivos dentro del kit y de los datos | sí |
| Editar código de un proyecto enlazado | sí si es local y reversible (git) |
| Lanzar subagentes | sí, si sirve a una prioridad |
| Lanzar Codex | sí, si está configurado |
| Commit local en un proyecto enlazado | sí, con mensaje que diga qué, por qué y cómo se probó |
| Duda de criterio cuando Camila no está | escoges la opción segura, la anotas en \`decisiones/registro.md\` y sigues |

Las filas que siempre piden sí (publicar, pagar, mensajes a terceros, secretos, borrar) están en \`CLAUDE.md\` y valen en todos los niveles.`
}

## Nunca sin preguntar

- Cambiar un precio que ya le dije a un cliente.

## Reglas propias

- (${dia(-22)}) Las propuestas llevan tres opciones y la del medio es la recomendada.

## Instintos promovidos

- (${dia(-9)}) Todo caso del portafolio muestra el antes y el después. Nació de corregirlo tres veces.
`,
  );

  poner(
    'perfil/quien-soy.md',
    `
---
etiquetas: [perfil]
actualizado: ${dia(-40)}
---
# Quién soy

## Nombre y cómo quiero que me llamen

- Nombre completo: Camila Rojas
- Cómo me llama el agente: Camila
- Idioma y registro: español, de tú

## A qué me dedico

- En una frase: diseño marcas para negocios de barrio que quieren verse serios.
- Rol actual: creo, vendo y cobro.
- Desde cuándo y hacia dónde voy: tres años por mi cuenta; quiero dejar los trabajos sueltos y vivir de marcas completas.

## Cómo me gusta trabajar

- Horario y ritmo: mañanas para diseñar, tardes para clientes.
- Qué me saca de foco: responder WhatsApp a cada rato.
- Cómo prefiero las respuestas: cortas, con un ejemplo y sin palabras de sistemas.
- Qué me molesta de los asistentes de IA: que me expliquen lo que ya sé.

## Enlaces

- Mi negocio o actividad: [[negocio]]
- Lo que importa este trimestre: [[prioridades]]
- Cómo escribo: [[voz]]
`,
  );

  poner(
    'perfil/negocio.md',
    `
---
etiquetas: [perfil, negocio]
actualizado: ${dia(-40)}
---
# Mi negocio

- Qué vendo: marca completa (logo, colores, letras, aplicaciones) y guía de marca exprés.
- A quién: panaderías, cafés, tiendas de ropa y peluquerías.
- Precios de hoy (${dia(-30)}): guía exprés 600.000, marca completa 2.400.000, marca con empaques 3.600.000.
- Cómo llegan: recomendados y WhatsApp.
- Cobro la mitad para empezar y la mitad al entregar.
`,
  );

  poner(
    'perfil/prioridades.md',
    `
---
etiquetas: [perfil, prioridades]
actualizado: ${dia(-10)}
---
# Prioridades del trimestre

Trimestre: desde ${dia(-40)} hasta ${dia(50)}.

## Prioridad 1

- Qué: conseguir 3 clientes de marca completa.
- Fecha límite: ${dia(50)}
- Señal de éxito (medible): tres contratos firmados. Va 1 de 3.
- Qué cuenta como avance esta semana: una propuesta enviada.

## Prioridad 2

- Qué: lanzar el portafolio nuevo.
- Fecha límite: ${dia(20)}
- Señal de éxito (medible): publicado con seis casos reales. Van 4 de 6.
- Qué cuenta como avance esta semana: un caso terminado.

## Prioridad 3

- Qué: ordenar las finanzas del estudio.
- Fecha límite: ${dia(50)}
- Señal de éxito (medible): flujo de caja al día cada viernes. Van 5 viernes seguidos.
- Qué cuenta como avance esta semana: el viernes de números hecho.
`,
  );

  poner(
    'perfil/voz.md',
    `
---
etiquetas: [perfil, voz]
actualizado: ${dia(-40)}
---
# Mi voz

### Muestra 1 (WhatsApp a un cliente, ${dia(-45)})

> Hola Don Jairo, ya quedó el letrero. Le mando dos versiones y me dice cuál le suena más. La segunda se lee mejor de lejos.

### Muestra 2 (Instagram, ${dia(-60)})

> Una panadería con treinta años no necesita parecer nueva. Necesita que se note que lleva treinta años.

## Reglas que saco de las muestras

- Trato: usted con clientes mayores, tú con el resto.
- Largo de las frases: cortas.
- Palabras que nunca uso: disruptivo, branding, sinergia.
- Emojis: ninguno.
`,
  );

  poner(
    'bitacora/ahora.md',
    `
# Ahora: punto de retorno

## Frentes abiertos

- **Marca Panadería Trigal**: último paso: el cliente aprobó el logo (${dia(-1)}). Siguiente: armar los empaques de pan tajado y de bolsa. Archivos en \`proyectos/trigal/\`.
- **Propuesta tienda de ropa**: último paso: borrador con tres opciones en \`proyectos/tienda-ropa/propuesta.md\`. Siguiente: Camila escoge el precio de la opción del medio y se envía.
- **Portafolio nuevo**: último paso: cuatro casos listos. Siguiente: el caso de la peluquería, faltan las fotos del antes.

## Espera decisión de Camila

- Precio de la opción del medio para la tienda de ropa: 2.400.000 o 2.600.000 (esperando desde ${dia(-2)}).

## Última actualización

- ${dia(-1)} 17:40 · Trigal aprobó el logo por WhatsApp.

## Si se corta aquí, haz esto primero

- Línea 1 de la Cola: enviar la propuesta de la tienda de ropa.
`,
  );

  poner(
    'bitacora/pendientes.md',
    `
# Pendientes

Tres secciones fijas. La Cola la ordena la persona y la ejecuta el agente. "Del usuario" son cosas que solo la persona puede hacer. El Parqueadero guarda ideas que hoy no sirven a ninguna prioridad; se revisa en \`/leveling\`. Cada línea lleva fecha de entrada entre paréntesis.

## Cola

1. Enviar la propuesta de la tienda de ropa: cerrar el precio de la opción del medio y dejar el mensaje listo (${dia(-4)}). Prioridad 1.
2. Empaques de la Panadería Trigal: pan tajado y bolsa (${dia(-1)}). Prioridad 1.
3. Caso de la peluquería para el portafolio (${dia(-6)}). Prioridad 2.
4. Flujo de caja del viernes (${dia(-3)}). Prioridad 3.
5. Plantilla de cotizaciones: que salga en cinco minutos (${dia(-12)}). Prioridad 1.

## Del usuario

- Pedirle a la peluquería las fotos del antes (${dia(-6)}).
- Cobrar la segunda mitad de la guía exprés del café (${dia(-5)}).

## Parqueadero

- Curso de letras a mano (${dia(-20)}). Volver a mirar en enero.
- Vender plantillas en internet (${dia(-15)}).

## Cerrados recientes

- (${dia(-1)}) Logo de la Panadería Trigal aprobado.
- (${dia(-7)}) Cuarto caso del portafolio.
- (${dia(-8)}) Flujo de caja del viernes.
`,
  );

  poner(
    `bitacora/diario/${dia(-1)}.md`,
    `
# ${dia(-1)}

- 09:20 · Se armaron dos versiones del logo de Trigal con el cambio de letra.
- 11:05 · Borrador de la propuesta para la tienda de ropa, tres opciones.
- 17:40 · Trigal aprobó el logo por WhatsApp. Siguen los empaques.
`,
  );

  poner(
    'proyectos/indice.md',
    `
# Proyectos

| Proyecto | Carpeta | Estado (${dia(-1)}) | Prioridad |
|---|---|---|---|
| Marca Panadería Trigal | \`proyectos/trigal/\` | logo aprobado, siguen empaques | 1 |
| Propuesta tienda de ropa | \`proyectos/tienda-ropa/\` | borrador listo, falta precio | 1 |
| Portafolio nuevo | \`proyectos/portafolio/\` | 4 de 6 casos | 2 |
`,
  );

  poner(
    'proyectos/tienda-ropa/propuesta.md',
    `
# Propuesta para la tienda de ropa (BORRADOR, ${dia(-2)})

La dueña quiere que el local deje de verse improvisado antes de la temporada de febrero.

| Opción | Qué trae | Precio |
|---|---|---|
| Exprés | Logo, colores y letras en una página | 600.000 |
| Marca completa (recomendada) | Logo, colores, letras, letrero, etiquetas y bolsas | 2.400.000 o 2.600.000, por decidir |
| Marca con vitrina | Todo lo anterior y el diseño de la vitrina | 3.900.000 |

Cobro la mitad para empezar y la mitad al entregar. Entrega: cuatro semanas.
`,
  );

  poner(
    'proyectos/trigal/notas.md',
    `
# Marca Panadería Trigal

- Dueño: Don Jairo. Treinta años en el barrio.
- Logo aprobado el ${dia(-1)}: espiga en una sola línea, letra gruesa.
- Colores: café tostado y crema.
- Faltan: bolsa de papel, etiqueta de pan tajado, letrero.
`,
  );

  poner(
    'conocimiento/cotizar-tres-opciones.md',
    `
---
etiquetas: [ventas, precios]
actualizado: ${dia(-25)}
---
# Cotizar con tres opciones

Con una sola opción, el cliente compara contra otro diseñador. Con tres, compara entre mis opciones. La del medio es la que más se vende. Ver [[negocio]].
`,
  );

  poner(
    'conocimiento/antes-y-despues.md',
    `
---
etiquetas: [portafolio, ventas]
actualizado: ${dia(-9)}
---
# Mostrar el antes y el después

Un caso con el cambio a la vista vende más que diez logos sueltos. Pedir las fotos del antes el primer día, no al final. Ver [[cotizar-tres-opciones]].
`,
  );

  poner(
    'conexiones.md',
    `
# Conexiones

| Herramienta | Para qué | Estado |
|---|---|---|
| WhatsApp | hablar con clientes | a mano |
| Canva | piezas rápidas para redes | a mano |
| Calendario | entregas y reuniones | a mano |
| Hoja de cálculo | flujo de caja del estudio | a mano |
`,
  );
}
