/** Aplica o SQL versionado no SQLite local. O D1 usa `wrangler d1 migrations apply`. */
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");

// O app Next roda na raiz do repositório; resolver daqui mantém o mesmo arquivo
// aberto pelo servidor e por este script, independentemente do cwd.
const ROOT = path.resolve(__dirname, "..");
const FILE = process.env.DATABASE_FILE || ".data/haru.db";

function migrate() {
  const file = path.resolve(ROOT, FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  try {
    // Fora da transação: o SQLite recusa alterar este pragma com transação aberta.
    db.exec("PRAGMA foreign_keys = ON");
    // O SQLite admite um único escritor por banco e já serializa.
    db.exec("BEGIN");
    db.exec(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at text NOT NULL DEFAULT (datetime('now')))",
    );
    const dir = path.join(ROOT, "db/migrations");
    for (const name of fs.readdirSync(dir).filter((n) => n.endsWith(".sql")).sort()) {
      if (db.prepare("SELECT 1 FROM schema_migrations WHERE name=?").get(name)) continue;
      db.exec(fs.readFileSync(path.join(dir, name), "utf8"));
      db.prepare("INSERT INTO schema_migrations(name) VALUES(?)").run(name);
      console.log("Aplicada:", name);
    }
    db.exec("COMMIT");
  } catch (error) {
    // Se a falha ocorreu antes de a transação abrir, o ROLLBACK também falha:
    // não deixar essa mensagem substituir a causa real.
    try {
      db.exec("ROLLBACK");
    } catch {
      /* nada a reverter */
    }
    throw error;
  } finally {
    db.close();
  }
}

try {
  migrate();
} catch (error) {
  console.error("Falha na migração. Confira DATABASE_FILE e o SQL; transação revertida.");
  console.error(error.message);
  process.exitCode = 1;
}
