# Contribuir y mantener Atajo

**In English:** issues and pull requests in English are welcome. The kit is written in Spanish and everything the person sees exists in both languages, so a new text always comes in a pair: `di('español', 'English')`. Steps 1 to 3 below are the whole checklist, plus `npx prettier@3 --write "**/*.{js,mjs}"` if you touched code; the commands are the same.

Para quien mantiene el kit o quiere proponer cambios. Si solo usas Atajo, no necesitas esto.

## Qué es kit y qué es dato

- Kit (rastreado en git): `.claude/`, `.agents/`, `scripts/`, `plantillas/`, `guias/`, `idiomas/`, `docs/`, `CLAUDE.md`, `AGENTS.md`, `kit.json`, `README.md`, `README.es.md`, `LEEME.txt`, `LICENSE`, `.claude-plugin/`.
- Datos de la persona (ignorados por git): `mis-cosas/`, `bandeja/` y `entregas/`; en inglés, `my-stuff/`, `inbox/` y `deliverables/`. Dónde vive cada cosa lo sabe solo `scripts/lib/lugares.mjs`. Nacen de `plantillas/datos/` la primera vez que arranca una sesión (hook `SessionStart`), o con `/arranque` y `/retomar` sin Node.
- Creaciones de la persona (ignoradas por git): archivos con prefijo `mi-` en `.claude/skills/`, `.agents/skills/`, `scripts/`, `scripts/pruebas/` y `plantillas/`. Ningún archivo del kit puede empezar por `mi-`.
- Regla: un cambio del kit nunca debe exigir tocar un archivo de datos. Si una plantilla de datos cambia, los usuarios que ya tienen el archivo no lo reciben; documenta el cambio en `docs/preguntas.md` (Actualizar) y en `docs/faq.md` y, si hace falta, agrega una migración a `/retomar`.

## Antes de proponer un cambio

1. `node --test "scripts/pruebas/*.test.mjs"` en verde. Cada script de `scripts/` tiene su prueba en `scripts/pruebas/<script>.test.mjs`.
2. `node scripts/sincronizar-skills.mjs` después de tocar una skill o `CLAUDE.md` (regenera `.agents/skills/` y `AGENTS.md`).
3. `node scripts/verificar.mjs` y `claude plugin validate . --strict` en verde. GitHub Actions corre las pruebas, la verificación y una instalación limpia en Ubuntu, macOS y Windows (`.github/workflows/verificar.yml`).
4. Si tocaste el motor 3D de `/red` (`plantillas/red/3d/`), vuelve a empaquetarlo y corre su prueba en navegador: los pasos están en `plantillas/red/3d/LEEME.md`.
5. Si tocaste `CLAUDE.md`, una plantilla del manual o una skill de uso diario, mide antes y después con `node scripts/medir.mjs --si --contra <versión>`: gasta cupo de tu cuenta y dice cuánto. Lee las respuestas, no solo los números.
6. Lo que lee la persona va en los dos idiomas: `di('español', 'English')` en los programas, y su par en `idiomas/en/` si es una skill, una guía o una plantilla. Sin rayas largas, sin términos ajenos (ver abajo), español de tú, frases cortas.
7. Si cambiaste un número, la orden de instalar o una foto de los README, cámbialo también en la página web (`docs/index.html` y `docs/en/index.html`): `sitio.test.mjs` avisa si dicen cosas distintas. La página y las fotos no van en el zip que baja la gente (`.gitattributes`).
8. Nada de datos personales ni secretos en el repositorio: `git ls-files` no debe listar nada de la lista de datos.
9. El código lleva el formato de Prettier (`.prettierrc.json`): `npx prettier@3 --write "**/*.{js,mjs}"`. No es una dependencia del kit y nada lo exige al instalar. Los textos, el HTML y el CSS se escriben a mano.

## Chequeo de originalidad (solo mantenedor)

Atajo se escribió desde cero. Para comprobar que no se coló texto de otros kits, `scripts/originalidad.mjs` compara cada `.md` del kit contra un corpus de referencia con tejas de 8 palabras y busca términos prohibidos. El corpus no se distribuye con el kit, así que este chequeo no corre en `/auditoria` (allí se marca "no aplica").

```bash
node scripts/originalidad.mjs --corpus <carpeta-del-corpus> --todo --sin-informe
```

Sale con código 0 en verde, 1 si hay una racha de 12 palabras o más compartidas, más de 1 % de tejas compartidas en un archivo largo, o un término prohibido fuera de `docs/creditos.md` o `README.md`. Sin `--sin-informe`, deja `mis-cosas/revisiones/originalidad-AAAA-MM-DD.md`. No detecta traducciones: para eso, una revisión por un subagente sin contexto previo.

## Versionado

`kit.json` lleva la versión del kit; `.claude-plugin/marketplace.json` repite la versión en cada plugin. Súbelas juntas. Los datos de la persona no tienen versión: son suyos.

© 2026 David Bajonero · MIT
