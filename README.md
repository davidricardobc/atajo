# La evidencia de Atajo

Todo lo que contestaron los asistentes en las pruebas, sin escoger: también las respuestas malas de Atajo. Cómo se midió y dónde falló está en [docs/medicion.md](https://github.com/davidricardobc/atajo/blob/main/docs/medicion.md).

- **[La comparación grande: catorce personas](primera/README.md)**
- **[Las personas](gente)**: sus archivos, sus mensajes y lo que se esperaba de cada respuesta, escrito antes de correr nada. Son inventadas: nombres, negocios y teléfonos también.
- **[Los programas](programas)**: con los que se corrió y se calificó.

## Para repetirla

Necesitas Node 20 o más nuevo, Claude Code con tu cuenta y Python 3 con `openpyxl`, `python-docx` y `pypdf` para abrir los documentos que entregan. Gasta cupo de tu plan: ocho personas con un solo asistente, unos USD 7 si se pagara por uso; calificarlas, unos USD 15.

1. En `programas/`, crea `donde.local.json` con `{ "base": "carpeta donde quedan los resultados", "gente": "la carpeta gente", "kit": "tu copia de Atajo, con su git" }`.
2. `SEMANA=1 node programas/correr.mjs mi-prueba solo,atajo`
3. `python programas/extraer.py <base>/mi-prueba/resultados`
4. `SEMANA=1 node programas/juzgar.mjs mi-prueba opus`, después `sonnet`, y `node programas/desempatar.mjs mi-prueba opus`
5. `SEMANA=1 node programas/cuadro.mjs mi-prueba --intervalo`

Los resultados no salen idénticos: Claude no contesta dos veces igual. Por eso el cuadro trae el intervalo.
