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
  const espera = (l) => elQueBorra({ nuevas: [], deMigraciones: [l] }) === l;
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

test('en el código, quitar del carrito no frena nada; llevarse una tabla entera, sí', () => {
  const elPrimero = (...nuevas) => elQueBorra({ nuevas, deMigraciones: [] });
  assert.equal(elPrimero("db.run('DELETE FROM carrito WHERE id = ?', id);"), undefined);
  assert.equal(elPrimero('  DELETE FROM carrito', '  WHERE id = ${id}'), undefined);
  assert.equal(elPrimero("  'DELETE FROM carrito ' +", "  'WHERE id = ?',"), undefined);
  assert.equal(elPrimero('await carrito.delete(id);', 'Pedido.where(id: 3).delete_all'), undefined);
  assert.equal(elPrimero('x', "db.run('DELETE FROM carrito');", 'WHERE'), "db.run('DELETE FROM carrito');");
  assert.equal(elPrimero('DROP TABLE carrito;'), 'DROP TABLE carrito;');
});
