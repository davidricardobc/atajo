// @ts-check
// ¿Este cambio borra datos al salir? Una migración corre sola sobre los datos de verdad apenas se despliega, así que ahí
// cualquier DELETE espera el sí de la persona, también con su WHERE. En el código de la aplicación es otra cosa: un
// «quitar del carrito» borra cuando alguien lo pide, no al salir. De ese código solo frena lo que se lleva una tabla
// entera (BORRA_DATOS).
//
// Se sabe por el nombre del archivo y por cómo está escrito el renglón. Es una red: lo que se le escapa está dicho en
// docs/arquitectura.md, y además el guardián lee el cambio completo.
//
// EN: Does this change delete data as it ships? A migration runs by itself on the real data when it is deployed, so any
// DELETE in one waits for the person's yes, WHERE or not. Application code is different: "remove from cart" deletes when
// someone asks, not on deploy. There, only what takes a whole table is stopped (BORRA_DATOS). It goes by the file's name
// and how the line is written. It is a net: what gets past it is listed in docs/architecture.md, and the guardian reads
// the whole change as well.

import { BORRA_DATOS } from '../conectores.mjs';

/** Rails (db/migrate), Django, Knex, TypeORM, Laravel (migrations) y Alembic. Prisma y Drizzle las escriben en SQL. */
const DE_UN_PROGRAMA =
  /(?:^|\/)(?:migrations?|migrate|alembic\/versions)\/(?:.+\/)?[^/]+\.(?:sql|[cm]?[jt]s|py|rb|php)$/i;
const SQL_SUELTO = /\.sql$/i;
/** Las consultas que la aplicación guarda en .sql (sqlc): corren cuando alguien usa la página. */
const CONSULTAS = /(?:^|\/)quer(?:y|ies)(?:\/|\.sql$)/i;

export const esMigracion = (archivo) =>
  DE_UN_PROGRAMA.test(archivo) || (SQL_SUELTO.test(archivo) && !CONSULTAS.test(archivo));

/** Un DELETE de SQL. «ON DELETE CASCADE» o un permiso «FOR DELETE» no borran nada. */
const DELETE_SQL = new RegExp(
  String.raw`\bdelete\s+(?:["'\`\w.]+\s+)?from\b` +
    String.raw`|(?:^|[;(]|\b(?:begin|then)\s)\s*delete\b(?!\s*[(,:=]|\s+(?:on|cascade)\b)`,
  'i',
);
/** Lo mismo, como lo escribe cada programa: .delete(), .del(), ->delete(), .destroy_all, RemoveField, drop_table. */
const DELETE_DE_PROGRAMA = new RegExp(
  String.raw`(?:\.|->|::)\s*(?:del|(?:delete|destroy|bulk_?delete|force_?delete)(?!d)\w*)\b` +
    String.raw`|\b(?:DeleteModel|RemoveField|drop_table|drop_column|remove_columns?)\b`,
  'i',
);
const borraEnMigracion = (renglon) =>
  BORRA_DATOS.test(renglon) || DELETE_SQL.test(renglon) || DELETE_DE_PROGRAMA.test(renglon);

/** En el código, el WHERE a veces va en el renglón de abajo, con sus propias comillas. */
const CIERRA = /["'`+\s]+$/;
const ABRE = /^["'`+\s]+/;
function borraEnElCodigo(renglon, abajo = '') {
  const sigue = abajo.replace(ABRE, '');
  return BORRA_DATOS.test(/^where\b/i.test(sigue) ? `${renglon.replace(CIERRA, '')} ${sigue}` : renglon);
}

/** El primer renglón nuevo que borra datos al salir, o undefined. `deMigraciones` son los de esos archivos. */
export const elQueBorra = ({ nuevas, deMigraciones }) =>
  deMigraciones.find(borraEnMigracion) ?? nuevas.find((l, i) => borraEnElCodigo(l, nuevas[i + 1]));
