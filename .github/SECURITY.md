# Seguridad

**In English:** found a security problem? Use **Report a vulnerability** in this repository's Security tab. If you don't see it, open an issue that only says you found something, without details, and we'll agree on a private way to share it.

## Cómo avisar

¿Encontraste algo que deje leer, borrar o mandar lo que no se debe? Avisa en privado: en la pestaña **Security** de este repositorio, botón **Report a vulnerability**. Si no te sale, abre un issue que diga solo que encontraste algo de seguridad, sin los detalles, y acordamos por dónde.

Ayuda mucho que cuentes:

- Qué versión tienes (`kit.json`) y en qué sistema.
- Qué hiciste y qué pasó. Con datos inventados, nunca con los tuyos ni los de tus clientes.
- Qué se podría hacer con eso.

Atajo lo mantiene una sola persona. Se responde lo antes posible y te contamos cuándo sale el arreglo. Si quieres, tu nombre queda en los créditos.

## Qué versión recibe arreglos

La más nueva. Para actualizar, corre otra vez el comando de instalación.

## Qué sí promete Atajo y qué no

- La guardia y los permisos frenan los comandos típicos de publicar, borrar y leer claves. Son una red de seguridad, no una garantía: que un comando escrito de otra forma pase es un límite conocido, y vale la pena contarlo para que lo revise.
- Una firma («firmo») vale solo si aparece en la conversación donde se firmó. Aun así, un programa que corre con tu usuario puede hacer lo que tú puedes, también escribir en ese archivo. En una empresa, el sí vive donde el agente no puede escribir: el PR y los ambientes protegidos de GitHub (`--por-pr`).
- Las páginas locales escuchan solo en tu computador y piden una llave. Si algo de afuera logra leerlas o escribir en ellas, eso es una falla: avisa.
- Lo que Claude lee para contestar viaja a Anthropic, como en cualquier conversación con Claude. No es una falla de Atajo.

El detalle de cada capa está en [docs/arquitectura.md](../docs/arquitectura.md#barreras-de-seguridad). In English, what gets past it: [docs/architecture.md](../docs/architecture.md#what-it-does-not-do-and-what-gets-past-it).
