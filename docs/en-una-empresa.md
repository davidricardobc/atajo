# Atajo en una empresa

[Read this in English](in-a-company.md)

Atajo se hizo para una persona en su computador. Esta página dice qué serviría en una empresa desde el primer día, qué no, y en qué orden se haría. Nadie lo ha llevado todavía a una de cincuenta personas.

## Lo que sirve tal cual

- **La forma de medir.** Lo que debe cumplir una buena respuesta se escribe antes de correr nada, el examen final usa casos que no sirvieron para construirlo y quien califica no sabe de quién es la respuesta. [Así se midió Atajo](medicion.md), con lo que falló.
- **El camino hasta producción.** Cada cambio en su commit, un revisor atado a ese commit exacto y, donde hay una copia, un ensayo ahí antes de que lo vea un cliente. En un equipo, cada cambio llega como un PR con su evidencia y lo une una persona. Se pide como se lo pedirías a alguien: «arréglalo y déjamelo en un PR».
- **El sí por adelantado.** Alguien autoriza una lista cerrada, con hora de vencimiento, y lo registra un programa, no el modelo.
- **Cuando nadie mira, la respuesta es no.** Un encargo programado tiene tope de tiempo y de plata, y se pausa si falla tres veces seguidas.

## Lo que habría que cambiar

| Hoy, para una persona | En una empresa |
|---|---|
| La guardia reconoce comandos por su forma, y un programa puede pasarle por un lado. | El límite va debajo del modelo: un ambiente aislado, solo los dominios permitidos y credenciales cortas que el agente nunca ve. La guardia se queda para evitar accidentes y explicar por qué. |
| Una persona, un computador, una carpeta. | Entra con la cuenta de la empresa. Quién puede firmar qué depende de su rol, y lo delicado lo firman dos. |
| Las aprobaciones quedan en un archivo que la misma persona puede editar. | Un registro central que nadie edita. Claude Code ya [exporta cada decisión de permiso](https://code.claude.com/docs/en/monitoring-usage), con quién la tomó. |
| Las reglas viven en la carpeta y se pueden cambiar. | Van en los [ajustes administrados](https://code.claude.com/docs/en/managed-settings), que nadie cambia desde su computador, y el kit se reparte por un catálogo interno con versiones. |
| Claude lee los datos de un cliente como cualquier otro archivo. | Se decide antes qué puede leer, qué se tapa y qué nunca sale. Eso se escribe en el contrato con el proveedor, no en un prompt. |
| Si lleva una semana contestando mal, lo nota quien lo usa. | Cada semana una persona califica una muestra de respuestas de verdad, y las mismas preguntas se repiten antes de cada cambio. Si bajan, avisa. |
| Lo que gasta lo paga cada quien. | Tope por persona y por proceso, y un reporte que se entienda sin preguntarle a nadie. |

## En qué orden

1. **Escuchar.** Un solo proceso, con quien lo hace todos los días: cuánto tarda, cuánto cuesta y qué pasa cuando sale mal. De ahí salen treinta casos de verdad con la respuesta correcta, escrita por ellos.
2. **Una versión que solo propone.** No escribe en ningún sistema. Se mide con esos treinta casos y se compara con lo que hacen hoy.
3. **Cinco personas, con registro y con tope.** El agente escribe solo donde se puede deshacer.
4. **El sí por adelantado,** solo para lo que ya demostró que sale bien.
5. **Una decisión con números:** crecer, cambiar o parar.

Cada paso termina en algo que se puede mirar. Si el segundo no le gana a lo que hacen hoy, ahí se para, y salió barato.

## Lo que no se puede prometer

- Que la guardia detenga a alguien que quiere hacer daño. Está hecha para accidentes.
- Que una respuesta esté bien porque pasaron las pruebas.
- Que encaje con tu GitHub desde el primer día. El modo de PR se probó con un GitHub de mentira, todavía no en una organización de verdad.
- Que los números de personas inventadas valgan para la gente de tu empresa. Por eso el primer paso son casos de ustedes.

¿Lo estás pensando para tu equipo? [Habla con David](https://davidbajonero.com/es/contratar/).
