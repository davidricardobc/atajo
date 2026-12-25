// @ts-check
// ¿Este cambio borra datos al salir? Una migración corre sola sobre los datos de verdad apenas se despliega, así que ahí
// cualquier DELETE espera el sí de la persona, también con su WHERE. En el código de la aplicación es otra cosa: un
// «quitar del carrito» borra cuando alguien lo pide, no al salir. De ese código solo frena lo que se lleva una tabla
// entera (BORRA_DATOS).
//
// Lo que una migración trae para deshacerse (down) no cuenta: corre si alguien la devuelve, no al salir.
//
// Se sabe por el nombre del archivo y por cómo está escrito el renglón. Es una red: lo que se le escapa está dicho en
// docs/arquitectura.md, y además el guardián lee el cambio completo.
//
// EN: Does this change delete data as it ships? A migration runs by itself on the real data when it is deployed, so any
// DELETE in one waits for the person's yes, WHERE or not. Application code is different: "remove from cart" deletes when
// someone asks, not on deploy. There, only what takes a whole table is stopped (BORRA_DATOS). The part of a migration
// that undoes it (down) doesn't count: it runs if someone rolls it back, not on deploy. It goes by the file's name and
// how the line is written. It is a net: what gets past it is listed in docs/architecture.md, and the guardian reads the
// whole change as well.

/** @import { Escrito } from './tipos.mjs' */

import { BORRA_DATOS } from '../guardia/reglas.mjs';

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

// ---------- La parte que la deshace ----------

/** golang-migrate (0003_nota.down.sql) y Diesel (down.sql) la llevan en su propio archivo. */
const ES_DE_BAJADA = /(?:^|[/.])down\.sql$/i;
/** goose, sql-migrate, dbmate y node-pg-migrate marcan las dos partes. Un «-- Down» suelto no: otras herramientas corren todo. */
const parteDeSql = (cual) =>
  new RegExp(String.raw`^\s*--\s*(?:\+(?:goose|migrate)\s+${cual}\b|migrate:${cual}\b|${cual} migration\s*$)`, 'i');
const [SQL_SUBE, SQL_BAJA] = [parteDeSql('up'), parteDeSql('down')];
/** def downgrade(): · exports.down = · public async down(…) · public function down(): · down: (q) => */
const BAJA = new RegExp(
  String.raw`^\s*(?:def\s+(?:self\.)?(?:down|downgrade)\b` +
    String.raw`|(?:(?:export|public|protected|private|static|override|async|function|const)\s+|(?:module\.)?exports\.)*` +
    String.raw`down\s*[(:=])`,
  'i',
);
const SOLO_CIERRA = /^[\s{}()[\];,]*$|^\s*end\b/;

/**
 * Los renglones que corren al salir, sin los de deshacerla. De un archivo que ya existía solo se ve lo que cambió, y no
 * en qué parte está: ahí cuentan todos.
 * @param {Escrito} archivo
 */
function losDeSalida({ ruta, nuevo, renglones }) {
  if (!nuevo) return renglones;
  if (ES_DE_BAJADA.test(ruta)) return [];
  if (SQL_SUELTO.test(ruta)) {
    let baja = false;
    return renglones.filter((l) => {
      if (SQL_BAJA.test(l) || SQL_SUBE.test(l)) baja = SQL_BAJA.test(l);
      return !baja;
    });
  }
  let desde = -1; // la sangría de «down»: lo que va más adentro es suyo
  return renglones.filter((l) => {
    const sangria = l.length - l.trimStart().length;
    if (desde >= 0 && (sangria > desde || SOLO_CIERRA.test(l))) return false;
    desde = BAJA.test(l) && !/\bup\b/i.test(l) ? sangria : -1;
    return desde < 0;
  });
}

// ---------- El código de la aplicación ----------

/** En el código, el WHERE a veces va en el renglón de abajo, con sus propias comillas. */
const CIERRA = /["'`+\s]+$/;
const ABRE = /^["'`+\s]+/;
function borraEnElCodigo(renglon, abajo = '') {
  const sigue = abajo.replace(ABRE, '');
  return BORRA_DATOS.test(/^where\b/i.test(sigue) ? `${renglon.replace(CIERRA, '')} ${sigue}` : renglon);
}

/**
 * El primer renglón nuevo que borra datos al salir, o undefined.
 * @param {{ delCodigo: Escrito[], deMigraciones: Escrito[] }} loQueEscribe
 */
export const elQueBorra = ({ delCodigo, deMigraciones }) =>
  deMigraciones.flatMap(losDeSalida).find(borraEnMigracion) ??
  delCodigo.flatMap(({ renglones }) => renglones.filter((l, i) => borraEnElCodigo(l, renglones[i + 1]))).at(0);
