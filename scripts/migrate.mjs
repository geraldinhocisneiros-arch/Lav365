// Aplica um arquivo .sql no banco indicado por DATABASE_URL (Neon).
//   DATABASE_URL="postgresql://..." node scripts/migrate.mjs db/0010_login_proprio.sql
// ou, com a variável em .env.local:   npm run db:migrate -- db/0010_login_proprio.sql
import { readFile } from "node:fs/promises";
import pg from "pg";

const arquivo = process.argv[2];
if (!arquivo) {
  console.error("Uso: node scripts/migrate.mjs <arquivo.sql>");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL (connection string do Neon) no ambiente ou em .env.local.");
  process.exit(1);
}

const sql = await readFile(arquivo, "utf8");
const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
await cliente.connect();
try {
  cliente.on("notice", (n) => console.log("aviso:", n.message));
  await cliente.query(sql); // o arquivo já traz begin/commit: ou aplica tudo, ou nada
  console.log(`OK: ${arquivo} aplicado.`);
} catch (e) {
  console.error(`FALHOU: ${e.message}\nNada foi alterado (a migração roda numa transação).`);
  process.exitCode = 1;
} finally {
  await cliente.end();
}
