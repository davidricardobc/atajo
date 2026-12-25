# Lecciones de construir apps con agentes

Reglas cortas que salen de rondas reales. Cada una dice qué hacer y, en pocas palabras, qué pasó cuando no se hizo. Este archivo es del kit: tus lecciones nuevas van a `mis-cosas/conocimiento/` con `/aprender`.

## Antes de construir

1. **Los archivos reales valen más que la investigación.** La investigación no supo decir el formato de unos extractos; tres archivos reales lo resolvieron en minutos. Pídelos en la fase 0 y ábrelos tú (que abran, cuántas filas, que sumen) antes de la spec.
2. **Los números esperados van en el encargo.** "Deben salir 234 filas; si no, el error es tuyo" corta discusiones y vueltas.
3. **Nunca inventes formatos de terceros.** Sin muestras reales se construye un lector genérico que deja todo "por revisar" y un modo que guarda la muestra real para afinar después.
4. **La investigación falla en lo específico.** Versiones de sistema, qué oculta un permiso, qué canal usa un proveedor. Lo marcado "no verificado" es una lista de pruebas pendientes, no un detalle.
5. **Averigua con qué cuenta y credencial corre todo antes de diseñar alrededor de eso.** Compruébalo con el comando de estado de la herramienta en un entorno limpio, nunca por la existencia de un archivo.

## Al repartir

6. **Una carpeta de trabajo y una rama por agente** (`git worktree`). Las uniones las hace el orquestador.
7. **Un puerto por agente y por demo, sin excepción.** Un agente de prueba y una demo compartieron puerto y la demo falló sin explicación visible. Las pruebas que levantan un servidor toman el puerto de una variable o piden uno libre al sistema (puerto 0).
8. **No corras pruebas largas mientras otro agente escribe en esa carpeta.** Probadores en paralelo en la misma máquina también chocan por atajos globales y GPU; la "prueba inestable" suele ser eso.
9. **La interfaz va después del backend.** Hecha contra la API real no se rehace, pero se cruza con cada tanda de arreglos de seguridad.
10. **Retomar al mismo agente sale más barato que lanzar uno nuevo.** Su contador de tokens puede reiniciarse: lleva la suma aparte.
11. **Encargos con punto de control.** "Si vas por N mil tokens, haz commit y reporta" salva el trabajo cuando se corta el cupo. Si el cupo se va a acabar, avisa antes, pide commit inmediato y deja el punto de reanudación en `ESTADO.md`.
12. **Los estimados de tokens de un agente se quedan cortos**, a veces a la mitad. La cuenta sale de la notificación de cierre.

## Calidad y seguridad

13. **La revisión de seguridad independiente encuentra lo que cientos de pruebas en verde no ven.** Un gasto que desaparecía, un registro que contaba doble, una cuenta que veía datos de otra área. No es opcional cuando hay plata o datos personales.
14. **Lo último que se construye es lo menos revisado.** Cada código nuevo vuelve al revisor, también lo que ya se publicó de afán. Dilo en la entrega.
15. **Un arreglo sin prueba de regresión no cuenta.** Las sondas del revisor se vuelven pruebas, y deben fallar contra la versión anterior.
16. **Hacer y deshacer deja todo igual.** Unir, separar, descartar, restaurar, importar y deshacer, en todos los órdenes. Ahí se esconden casi todas las fallas de integridad.
17. **Lo que la app adivina queda visible y corregible.** Una regla "inteligente" que marcaba movimientos como internos escondía gastos. Nada adivinado decide un saldo por su cuenta.
18. **El ensayo con datos reales sobre copia desechable es la prueba que más confianza da.** Repítelo después de cada tanda de arreglos.
19. **Revisa los dos extremos del ciclo de vida de un dato.** Arreglos en el backend dejaron atrapado un archivo en el celular, que no tenía reintento. Mirando un solo lado no se ve.
20. **Ningún camino de respaldo se salta el modo de prueba.** Un "si falla, usa el modo clásico" abrió el micrófono real desde una prueba con voz falsa. En modo prueba, ningún respaldo toca equipos ni cuentas reales.
21. **Aislar clientes no puede depender de que el modelo acierte.** El destino se fija por regla al empezar; el modelo solo etiqueta.
22. **Un canario no lleva la palabra que se filtra.** Si el filtro lo omite por esa palabra, la prueba pasa con la falla viva.

## Plataforma

23. **Mide el plan de hospedaje antes de publicar.** Un plan gratis con pocos milisegundos de CPU por petición: en local todo pasaba y medido no cabía. Se arregló partiendo la subida y filtrando en SQL.
24. **Los límites se leen en la documentación oficial,** no se recuerdan. Por ejemplo, si un lote cuenta como una consulta o como muchas.
25. **Lo que hace la base no cuenta como CPU del servidor.** Empuja filtros y sumas a SQL.
26. **Las tareas programadas suelen correr en UTC.** Convierte siempre antes de decirle una hora a la persona.
27. **El cliente suelta las conexiones quietas antes de que el servidor las cierre.** Si no, el primer pedido después de una pausa se pierde en silencio.
28. **Lo que cambia seguido vive en el servidor con versión** (catálogos, reglas, lectores). Así un arreglo de seguridad sale con un despliegue, sin reinstalar la app.

## App de celular

29. **El emulador no es el celular.** Permisos que ocultan contenido según la versión del sistema, ajustes que devuelven vacío, canales que no son los que se suponían: solo salen en el aparato real.
30. **Diagnostica por qué puerta, no qué contenido.** Una versión que registra origen, canal, desenlace y largos (nunca el texto) encuentra la causa en minutos. Antes de medir hubo dos hipótesis equivocadas.
31. **Variante de ensayo por cable:** otro identificador, misma firma, servidor local por el cable. Prueba en el aparato real sin publicar y convive con la definitiva.
32. **La llave de firma va fuera de git y la persona guarda copia.** Sin ella no hay actualizaciones.
33. **Tokens de diseño: copia los valores que de verdad se usan.** Una app copió el primer bloque de la hoja de estilos y la web usaba otro que lo pisaba.
34. **Fuentes de entrada externas: lista de verificados, nunca un patrón amplio.** Aceptar "cualquier remitente corto" dejó entrar mensajes falsos que creaban registros.

## Publicación

35. **Publica solo desde la carpeta con los secretos reales.** Las carpetas de trabajo tienen secretos de prueba. Lee el guion de publicar completo antes de usarlo.
36. **Cuidado con las opciones de "sí a todo".** También responden sí a copiar datos locales a la nube.
37. **Migraciones que solo agregan.** El servidor viejo sigue funcionando entre migrar y desplegar, y devolverse es revertir el servidor.
38. **Conteos antes y después.** Registros iguales, versión servida igual a la compilada, rutas nuevas que rechazan a quien no tiene sesión, secretos presentes por nombre.
39. **Los enlaces de sesión de una demo vencen.** Si la persona tarda, se reabre la demo sin reiniciar la base.

## Primera sesión de uso real

40. **Resérvala justo después de publicar.** En media hora salen más fallas de uso que en toda la construcción, con todas las pruebas en verde. Presupuesta 2 o 3 despliegues pequeños.
41. **Los descartes silenciosos son la peor falla.** Todo lo ignorado queda visible con su motivo y se puede releer cuando mejore el lector. Una entrada incompleta se pregunta ("¿cuánto fue?"), no se bota.
42. **La prueba de la persona con su caso real cambia el diagnóstico.** La causa medida casi nunca es la supuesta.
43. **Sin jerga en los nombres de pantalla.** Prueba: pídele a la persona que diga qué hace cada entrada del menú.

## Orquestación y trato con la persona

44. **Suma el gasto con cuidado.** Una línea por agente con su último acumulado, y se suma al final. Los totales inflados restan confianza.
45. **Las horas se miran, no se suponen.** `node scripts/diario.mjs --hora`.
46. **No asumas lo que la persona no dijo.** Pregunta o mira.
47. **Los procesos de otras sesiones existen.** No toques procesos ajenos y di de frente cuando un fallo es tuyo.
48. **Muestra capturas pronto.** A quien le importa el diseño le sirve ver pantallas apenas existan.
49. **La entrega dice qué no se probó:** qué corrió el orquestador, qué reportó cada agente, qué solo se prueba en el aparato y qué quedó sin revisar.

## Windows

50. **Algunas herramientas de prueba fallan si la ruta empieza con la letra de unidad en minúscula.** Antes de culpar a una unión, corre la batería con la unidad en mayúscula.
51. **Unir dos ramas que agregan dependencias deja conflicto en el archivo de bloqueo.** Toma la versión de la principal y reinstala; no se resuelve a mano. Si una prueba usa el programa compilado, compila antes de correr la batería.

> Atajo · © 2026 David Bajonero · MIT
