// Pruebas de scripts/lib/produccion/borra-datos.mjs: qué espera el sí de la persona y qué es la aplicación trabajando.
// Correr con: node --test "scripts/pruebas/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elQueBorra, esMigracion } from '../lib/produccion/borra-datos.mjs';

test('qué archivo es una migración', () => {
  for (const a of [
    'migrations/3.sql',
    'limpiar.sql',
    'db/migrate/20261225_quita_pedidos.rb',
    'tienda/migrations/0007_limpia.py',
    'src/migrations/20261225-limpia.ts',
    'src/migration/1766620800-Limpia.ts',
    'database/migrations/2026_12_25_limpia.php',
    'prisma/migrations/20261225_limpia/migration.sql',
    'drizzle/0003_limpia.sql',
    'alembic/versions/ab12_limpia.py',
    'migrations/queries/3.sql',
  ])
    assert.ok(esMigracion(a), a);
  for (const a of [
    'src/carrito.js',
    'app/models/pedido.rb',
    'db/queries/carrito.sql',
    'query.sql',
    'docs/migrations.md',
    'src/migrations.ts',
    'drizzle/meta/_journal.json',
  ])
    assert.ok(!esMigracion(a), a);
});

test('en una migración espera cualquier borrado, como lo escriba cada programa', () => {
  const espera = (l) =>
    elQueBorra({ delCodigo: [], deMigraciones: [{ ruta: 'migrations/3.sql', nuevo: true, renglones: [l] }] }) === l;
  for (const l of [
    'DELETE FROM pedidos WHERE id = 3;',
    'delete p from pedidos p join clientes c on c.id = p.cliente;',
    'DELETE',
    'WITH viejos AS (DELETE FROM pedidos WHERE id < 9 RETURNING *)',
    'WHEN MATCHED THEN DELETE;',
    'DELETE pedidos WHERE id = 3',
    'TRUNCATE pedidos;',
    'ALTER TABLE pedidos DROP COLUMN nota;',
    `    execute "DELETE FROM pedidos WHERE id = 3"`,
    '    Pedido.where(prueba: true).delete_all',
    '    remove_column :pedidos, :nota, :text',
    '    drop_table :pedidos',
    '    Pedido.objects.filter(prueba=True).delete()',
    "        migrations.RemoveField(model_name='pedido', name='nota'),",
    "  await knex('pedidos').where({ id: 3 }).del();",
    "    .deleteFrom('pedidos')",
    "    DB::table('pedidos')->where('id', 3)->delete();",
    "    await queryInterface.bulkDelete('pedidos', { id: 3 });",
  ])
    assert.ok(espera(l), l);
  for (const l of [
    'cliente integer REFERENCES clientes(id) ON DELETE CASCADE,',
    '  ON UPDATE CASCADE ON DELETE SET NULL;',
    'CREATE POLICY "borrar lo suyo" ON pedidos FOR DELETE USING (cliente = auth.uid());',
    'CREATE TRIGGER t AFTER INSERT OR DELETE ON pedidos',
    'GRANT SELECT, DELETE ON pedidos TO tienda;',
    'UPDATE pedidos SET deleted_at = now() WHERE id = 3;',
    "      table.timestamp('deleted_at');",
    "      $table->foreignId('cliente')->constrained()->onDelete('cascade');",
    '    Pedido.where(prueba: true).update_all(deleted_at: Time.now)',
    '    scope = Pedido.where.not(deleted_at: nil).deleted_at',
    "    cliente = models.ForeignKey('Cliente', on_delete=models.CASCADE)",
  ])
    assert.ok(!espera(l), l);
});

test('lo que trae una migración para deshacerse no corre al salir: no frena', () => {
  const primero = (ruta, texto, nuevo = true) =>
    elQueBorra({ delCodigo: [], deMigraciones: [{ ruta, nuevo, renglones: texto.split('\n') }] })?.trim();
  const alembic = `def upgrade() -> None:
    op.add_column('pedidos', sa.Column('nota', sa.Text()))


def downgrade() -> None:
    op.drop_column('pedidos', 'nota')
`;
  const knex = `exports.up = async (knex) => {
  await knex.schema.createTable('notas', (t) => t.increments());
};

exports.down = async (knex) => {
  await knex.schema.dropTable('notas');
};
`;
  const deshacen = {
    'alembic/versions/ab12_nota.py': alembic,
    'migrations/20261225_notas.js': knex,
    'migrations/20261225-notas.ts':
      'export async function up(knex: Knex) {\n  await sube(knex);\n}\n' +
      "export async function down(knex: Knex) {\n  await knex.schema.dropTable('notas');\n}",
    'src/migrations/1766620800-Notas.ts':
      'export class Notas implements MigrationInterface {\n  public async up(q: QueryRunner) {\n    await q.query(`CREATE TABLE notas (id int)`);\n  }\n\n' +
      '  public async down(q: QueryRunner): Promise<void> {\n    await q.query(`DROP TABLE notas;`);\n  }\n}',
    'src/migrations/20261225-notas.cjs':
      "module.exports = {\n  up: (q) => q.createTable('notas', {}),\n  down: (q) => q.dropTable('notas'),\n};",
    'database/migrations/2026_12_25_notas.php':
      "    public function up(): void\n    {\n        Schema::create('notas', fn ($t) => $t->id());\n    }\n\n" +
      "    public function down(): void\n    {\n        DB::table('notas')->delete();\n    }\n};",
    'db/migrate/20261225_notas.rb':
      '  def up\n    create_table :notas\n  end\n\n  def down\n    drop_table :notas\n  end\nend',
    'migrations/3_notas.sql': '-- +goose Up\nCREATE TABLE notas (id int);\n-- +goose Down\nDROP TABLE notas;',
    'db/migrations/3_notas.sql': '-- migrate:up\nCREATE TABLE notas (id int);\n\n-- migrate:down\nDROP TABLE notas;',
    'migrations/000003_notas.down.sql': 'DROP TABLE notas;',
    'migrations/2026-12-25_notas/down.sql': 'DROP TABLE notas;',
  };
  for (const [ruta, texto] of Object.entries(deshacen)) assert.equal(primero(ruta, texto), undefined, ruta);

  const limpia = "op.execute('DELETE FROM pedidos WHERE prueba')";
  assert.equal(primero('alembic/versions/ab12.py', alembic.replace('upgrade() -> None:', `$&\n    ${limpia}`)), limpia);
  assert.equal(primero('alembic/versions/ab12.py', `${alembic}\n\ndef limpiar():\n    ${limpia}`), limpia, 'después');
  assert.match(
    primero('migrations/1.js', knex, false),
    /dropTable/,
    'de un archivo que ya existía no se sabe la parte',
  );
  assert.match(primero('migrations/1.js', knex.replace('.down =', '.down = exports.up =')), /dropTable/);
  assert.equal(primero('supabase/migrations/3.sql', '-- Down\nDROP TABLE notas;'), 'DROP TABLE notas;');
  assert.match(
    primero('migrations/3.sql', '-- migrate:down\nDROP TABLE a;\n-- migrate:up\nDROP TABLE pedidos;'),
    /pedidos/,
  );
});

test('en el código, quitar del carrito no frena nada; llevarse una tabla entera, sí', () => {
  const elPrimero = (...renglones) =>
    elQueBorra({ delCodigo: [{ ruta: 'carrito.js', nuevo: false, renglones }], deMigraciones: [] });
  assert.equal(elPrimero("db.run('DELETE FROM carrito WHERE id = ?', id);"), undefined);
  assert.equal(elPrimero('  DELETE FROM carrito', '  WHERE id = ${id}'), undefined);
  assert.equal(elPrimero("  'DELETE FROM carrito ' +", "  'WHERE id = ?',"), undefined);
  assert.equal(elPrimero('await carrito.delete(id);', 'Pedido.where(id: 3).delete_all'), undefined);
  assert.equal(elPrimero('x', "db.run('DELETE FROM carrito');", 'WHERE'), "db.run('DELETE FROM carrito');");
  assert.equal(elPrimero('DROP TABLE carrito;'), 'DROP TABLE carrito;');
});
