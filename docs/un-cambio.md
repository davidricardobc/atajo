# Un cambio, paso a paso

[Read it in English](one-change.md)

Qué pasa entre `node scripts/produccion.mjs subir 3` y que el cambio 3 esté en vivo, en el orden en que lo hace el
programa. Es la función `subirlo`, en [`scripts/lib/produccion.mjs`](../scripts/lib/produccion.mjs). Ábrela al lado.

Antes de esto, la persona ya firmó la lista, Claude ya hizo el cambio en su propia rama, y el revisor ya leyó ese commit
exacto, o lo está leyendo: los pasos 1 a 5 no tocan producción, así que no lo esperan. Si el 1 y el 2 van debajo y no han
salido, salen con él: `juntar` pone cada uno en su commit, y lo demás pasa una sola vez para los tres. Qué pasa cuando no
pueden salir juntos está en [`tanda.mjs`](../scripts/lib/produccion/tanda.mjs) y en `subir`, justo antes de `subirlo`. Cada paso contesta `null` si se puede seguir, o lo que hay que decir si hasta ahí llegó.

| | En el código | Qué evita | La prueba que lo demuestra |
|---|---|---|---|
| 1. ¿Le toca? | `noLeToca`, `terminarLoCortado` | Dos cambios a la vez, o uno encima de un sitio que no está sano. Si la vez pasada se cortó a la mitad, primero se termina eso | [`produccion-cortes`](../scripts/pruebas/produccion-cortes.test.mjs) |
| 2. ¿Es lo que tiene el revisor? | `loRevisado` | Que se apruebe una versión y salga otra. Si cambia una letra, cambia el commit, y se revisa otra vez. Si son solo unas palabras, las relee quien las cambió ([`solo-texto.mjs`](../scripts/lib/produccion/solo-texto.mjs)) | [`produccion-sube`](../scripts/pruebas/produccion-sube.test.mjs) |
| 3. ¿Producción está sana? | `yaEstabaMala` | Echarle la culpa al cambio de algo que ya venía mal | [`produccion-dana`](../scripts/pruebas/produccion-dana.test.mjs) |
| 4. Las pruebas, sobre lo que va a salir | `juntar`, `noPasoLasPruebas` | Pruebas que pasan en la rama y fallan al lado de lo que alguien subió ayer | [`produccion-cuida`](../scripts/pruebas/produccion-cuida.test.mjs) |
| 5. El ensayo, si se firmó una copia | `ensayar` | Enterarse en producción de lo que ninguna prueba cubre | [`produccion-ensayo`](../scripts/pruebas/produccion-ensayo.test.mjs), [`produccion-tanda-falla`](../scripts/pruebas/produccion-tanda-falla.test.mjs) |
| 6. ¿El revisor dijo que pasa? | `esperarAlGuardian` | Que salga algo que nadie más miró, o que alcance a salir antes de su respuesta | [`produccion-revisor`](../scripts/pruebas/produccion-revisor.test.mjs) |
| 7. Sale | `dejarEnUnPr`, `alRemoto` | Subir encima del trabajo de otro, o a una rama que solo recibe PR | [`produccion-pr`](../scripts/pruebas/produccion-pr.test.mjs) |
| 8. Se despliega y se mira | `desplegarYMirar`, `volverALaSana` | Darlo por hecho porque el comando de desplegar terminó bien | [`produccion-encima`](../scripts/pruebas/produccion-encima.test.mjs) |

## Cuatro preguntas que vale la pena hacer

**¿Y si el programa se muere entre el push y el despliegue?** Antes de cada paso que sale de este computador, apunta en
qué va: `alRemoto` guarda el cambio como `subiendo` antes del push, y `desplegarYMirar` guarda el paso antes de
desplegar. La vez siguiente empieza en `terminarLoCortado`, que no se queda con la nota: le pregunta al remoto si el
commit llegó. Si llegó y no consta que se desplegó, lo despliega otra vez. Hacerlo dos veces no daña nada; darlo por
arriba sin que saliera, sí. Y si alguien subió algo encima mientras tanto, no despliega: nadie probó las dos cosas juntas.

**¿Y si alguien sube a `main` mientras corren las pruebas?** `juntar` apuntó dónde estaba producción. `alRemoto` mira que
siga ahí antes de mover nada, y el push no va forzado, así que el remoto también lo rechaza. No sale nada, y la vez
siguiente arranca desde la producción nueva.

**¿Quién dice que la persona firmó?** `sinSuFirmo`, antes de todo esto. Busca su «firmo» en el archivo donde Claude Code
guarda esa conversación. Una firma que dejó escrita un programa no alcanza. Lo que un programa que corre con tu usuario
todavía podría falsificar está en [los límites conocidos](arquitectura.md#límites-conocidos).

**¿Qué se les pasa a los ocho?** Un error que ninguna prueba cubre, que el revisor no ve y que la página no muestra. El
revisor también es Claude, así que se le puede pasar lo mismo. «Sana» es que la dirección conteste tres veces seguidas con
la frase que escogiste, si escogiste una, y nada más. Por eso los cambios son pequeños, y cada uno es un solo commit que se
puede quitar.

Qué traen la firma y el cambio, campo por campo: [`tipos.d.mts`](../scripts/lib/produccion/tipos.d.mts). El resto del
diseño: [cómo está hecho](arquitectura.md).
