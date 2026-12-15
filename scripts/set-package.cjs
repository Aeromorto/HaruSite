/**
 * Grava peso (g) e medidas (cm) da embalagem usados na cotação do Melhor Envio.
 *   npm run package:set -- escova 120 5 4 25            SQLite local
 *   npm run package:set -- escova 120 5 4 25 --remote   D1 de produção
 *   npm run package:set -- escova 120 5 4 25 --local    D1 do wrangler dev
 */
const { DatabaseSync } = require("node:sqlite");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const FILE = process.env.DATABASE_FILE || ".data/haru.db";
const args = process.argv.slice(2);
const d1 = args.find((a) => a === "--remote" || a === "--local");
const provisional = args.includes("--provisional");
const [slug, ...raw] = args.filter((a) => a !== d1 && a !== "--provisional");
const n = raw.map(Number);
if (!slug || !/^[a-z0-9-]{1,60}$/.test(slug) || n.length !== 4 || n.some((v) => !Number.isSafeInteger(v) || v <= 0)) {
  console.error(
    "Uso: npm run package:set -- <slug> <peso_g> <largura_cm> <altura_cm> <comprimento_cm> [--local|--remote] [--provisional]",
  );
  process.exit(1);
}

const SQL = `UPDATE variants SET weight_g=?,width_cm=?,height_cm=?,length_cm=?,package_verified=?
  WHERE product_id=(SELECT id FROM products WHERE slug=?)`;
const dimensions = [...n, Number(!provisional)];
let changes;

if (d1) {
  // O wrangler não aceita parâmetros no --command: os valores já foram validados.
  let i = 0;
  const values = [...dimensions, `'${slug}'`];
  // RETURNING porque o D1 local não informa quantas linhas mudaram.
  const command = SQL.replace(/\?/g, () => values[i++]).replace(/\s+/g, " ") + " RETURNING sku";
  const r = spawnSync(
    "npx",
    ["wrangler", "d1", "execute", "haru", d1, "--json", "--command", command],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    process.exit(1);
  }
  changes = JSON.parse(r.stdout)[0].results.length;
} else {
  const file = path.resolve(ROOT, FILE);
  const db = new DatabaseSync(file);
  ({ changes } = db.prepare(SQL).run(...dimensions, slug));
  db.close();
}

console.log(changes ? "Medidas gravadas." : "Produto não encontrado.");
process.exitCode = changes ? 0 : 1;
