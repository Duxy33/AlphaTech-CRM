/**
 * Prints row counts and schema fingerprints for one staging database.
 * Usage: node scripts/staging/db-counts.mjs <databaseName>
 */
import { Client } from "pg";

const database = process.argv[2];
if (!database) {
  console.error("usage: db-counts.mjs <databaseName>");
  process.exit(1);
}

const client = new Client({
  host: process.env.PGHOST ?? "127.0.0.1",
  port: Number(process.env.PGPORT ?? 55432),
  user: process.env.PGUSER ?? "alphatech",
  database,
});
await client.connect();

const tables = ["Business", "User", "Membership", "Customer", "Lead", "Quotation", "Job", "Invoice", "Payment", "Expense", "PurchaseOrder", "InventoryItem", "AuditLog", "Invitation"];
const counts = {};
for (const table of tables) {
  const res = await client.query(`SELECT count(*)::int AS n FROM "${table}"`);
  counts[table] = res.rows[0].n;
}
const migration = await client.query("SELECT migration_name FROM _prisma_migrations ORDER BY finished_at DESC LIMIT 1");
const uniqueIndex = await client.query("SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND indexname='Invoice_quotationId_key'");
const markers = await client.query("SELECT count(*)::int AS n FROM \"Customer\" WHERE name = 'Restore marker (post-dump)'");

console.log(JSON.stringify({
  database,
  counts,
  migration: migration.rows[0]?.migration_name ?? null,
  invoiceQuotationUnique: uniqueIndex.rows.length === 1,
  restoreMarkerPresent: markers.rows[0].n > 0,
}, null, 2));

await client.end();
