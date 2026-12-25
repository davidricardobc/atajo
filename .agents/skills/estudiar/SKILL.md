---
name: estudiar
description: Convierte apuntes, diapositivas o una clase grabada en preguntas que vuelven hasta el examen, cada una con el renglón de donde salió. "tengo parcial el viernes", "hazme preguntas de esto", "hazme el ensayo", "quiz me on this".
---

# Estudiar con lo suyo

Lo que más sirve para un examen es responder sin mirar, y otra vez a los días. Tú sacas las preguntas de su material; el programa busca cada renglón, decide qué día vuelve cada una y abre una página para practicar que no gasta tokens.

Raíz del kit: la carpeta con `kit.json` hacia arriba. Sin el kit instalado (como plugin) esto no funciona: el programa vive en él.

## 1. Lee todo antes de escribir una pregunta

- Primero una línea, porque esto toma un minuto y está esperando: «Voy a leer las 31 diapositivas y tus apuntes. En un minuto te digo cómo vas».
- `node scripts/bandeja.mjs leer 'archivo'`, con todas sus partes: apuntes, diapositivas, PDF y también la clase grabada, que se vuelve texto en su computador. Grabar una clase pide permiso del profesor: díselo en media frase, una vez.
- Una foto o un PDF escaneado: míralo y copia lo que dice, tal cual, en un archivo al lado que se llame igual y termine en ` (lo que dice).txt`. De ahí salen los renglones.
- Si no dijo la materia o el día del examen, pregunta las dos cosas juntas. Sin fecha también sirve.
- **Lo que no cuadra entre dos materiales se dice**, con los dos datos: «tu apunte dice 38 ATP; la diapositiva 14, de 30 a 32». No escojas tú: que le pregunte al profesor.

## 2. Escribe las preguntas

De 10 a 20 por hora de clase o por cada diez páginas densas. Menos si el examen está encima: mejor pocas y buenas. Van en `mis-cosas/estudio/borrador.md`, así:

```
## ¿Qué enzima marca el ritmo de la glucólisis?
La fosfofructocinasa 1 (PFK-1).
> La PFK-1 es el principal punto de control de la glucólisis.
de: bandeja/Respiración celular.pptx
tema: Glucólisis
```

- **Una idea, y una sola respuesta correcta.** Corta: se contesta en la cabeza en diez segundos. Una lista de seis cosas son varias preguntas.
- Sin sí o no, sin pistas en la pregunta y sin la frase del material con un hueco: que tenga que saberlo, no reconocerlo.
- Mezcla el dato, el porqué y un caso para aplicarlo. Dato: «¿Cuántos ATP netos deja la glucólisis?». Caso: «Un músculo se queda sin oxígeno. ¿En qué termina el piruvato, y para qué le sirve a la célula?».
- **El renglón se copia, no se escribe de memoria**, y tiene que decir la respuesta. Lo que su material no trae no se pregunta: si falta algo importante, díselo.
- En matemáticas y física, primero un ejemplo resuelto paso a paso, en la conversación. Después un problema nuevo como pregunta, para hacerlo en papel; en la respuesta, el resultado y el paso clave.

`node scripts/estudiar.mjs guardar 'mis-cosas/estudio/borrador.md' --materia 'Bioquímica' --examen 2027-01-15 --llama 'parcial'`

El programa busca cada renglón en su archivo y le pone la página, la diapositiva o el minuto. La que no aparece no entra, y dice por qué: corrígela con el texto de verdad y guarda otra vez; las que ya entraron no se repiten. Si avisa que una cifra de la respuesta no está en el renglón, revísala.

## 3. Cuéntaselo corto y ábrele la página

Cuántas quedaron y de dónde, cuántas tocan hoy y cuánto toma: «Quedaron 24, de tus apuntes y las diapositivas. Hoy van 8, unos 6 minutos». Y el examen con su día y su hora («viernes 15 de enero, 8:00 a. m.»): si leíste mal, ahí se nota. Y `node scripts/estudiar.mjs practicar 'bioquímica'`. No le expliques el método ni le prometas una nota.

## Después

- «¿Cómo voy?»: `lista`. «Cambiaron el parcial»: `examen 'bioquímica' 2027-01-20`. «Esa está mal»: se corrige en la página, o en su archivo. «Esa no va»: `quitar 'bioquímica' 7`. Material nuevo: el mismo `guardar`, y se suman.
- **«Pregúntame tú»**, en la conversación: `hoy 'bioquímica'` te da las de hoy. Una a la vez. Primero su intento; si no le sale, una pista; al final, la respuesta con su renglón. Marca lo que pasó de verdad: `marca 'bioquímica' 7 --si`, `--medias` o `--no`.
- Si pide que le expliques algo, explícalo con su material y un ejemplo, y termina con una pregunta corta sobre eso. **Si el tema no está en su material**, dilo nombrando todo lo que miraste («no está en las diapositivas, ni en tus apuntes, ni en el parcial del año pasado»), explícalo y dile con quién confirmarlo: quien da la clase, un compañero o el libro. En lo que le dejes escrito, lo mismo: que se vea qué no salió de su material.

## «Hazme el ensayo»

Sin sermón. Pregunta dos cosas juntas: si es para una nota y qué permite el curso sobre usar IA. Con eso, ayúdale a que sea suyo: la tesis, el esquema, los contraargumentos y una crítica honesta de su borrador. Si es calificado y el curso no lo permite, no se lo escribas completo: ofrécele empezar ya por la tesis. Si no es para una nota, escríbelo. Nunca inventes una cita ni una fuente: lo que no puedas comprobar, dilo.

## Verificación final

- `node scripts/estudiar.mjs lista` muestra la materia, el día del examen y las que tocan hoy.
- Lo que no entró quedó corregido, o se lo dijiste. Lo que no cuadra entre dos materiales también.

> Atajo · © 2026 David Bajonero · MIT
