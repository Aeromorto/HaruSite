import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type SqlParam = string | number | null;

export interface Database {
  all<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
}

export class DatabaseError extends Error {}

const DEFAULT_LOCAL_FILE = ".data/haru.db";

function env(name: string) {
  return (process.env[name] || "").trim();
}

function localFile(): string {
  return path.resolve(
    /* turbopackIgnore: true */ process.cwd(),
    env("DATABASE_FILE") || DEFAULT_LOCAL_FILE,
  );
}

function globalStore() {
  const state = globalThis as typeof globalThis & {
    __haruSqlite?: Map<string, DatabaseSync>;
  };
  state.__haruSqlite ??= new Map();
  return state.__haruSqlite;
}

function sqlite(file: string): DatabaseSync {
  const stores = globalStore();
  let db = stores.get(file);
  if (db) return db;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  // O SQLite ignora chave estrangeira por padrão; o D1 já valida.
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA busy_timeout = 5000");
  stores.set(file, db);
  return db;
}

class LocalDatabase implements Database {
  constructor(private readonly file: string) {}

  async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    return sqlite(this.file).prepare(sql).all(...params) as T[];
  }

  async first<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    return sqlite(this.file).prepare(sql).get(...params) as T | undefined;
  }

  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const result = sqlite(this.file).prepare(sql).run(...params);
    return { changes: Number(result.changes) };
  }
}

interface D1Response {
  success?: boolean;
  errors?: { message?: string }[];
  result?: D1Result | D1Result[];
}

interface D1Result {
  success?: boolean;
  results?: unknown[];
  meta?: { changes?: number };
}

class RestDatabase implements Database {
  constructor(
    private readonly accountId: string,
    private readonly databaseId: string,
    private readonly token: string,
  ) {}

  private async query(sql: string, params: SqlParam[]): Promise<D1Result> {
    const base = (env("CLOUDFLARE_API_BASE") || "https://api.cloudflare.com/client/v4").replace(
      /\/+$/,
      "",
    );
    let response: Response;
    try {
      response = await fetch(
        `${base}/accounts/${this.accountId}/d1/database/${this.databaseId}/query`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ sql, params }),
          cache: "no-store",
          signal: AbortSignal.timeout(8_000),
        },
      );
    } catch {
      throw new DatabaseError("Cloudflare D1 não respondeu");
    }
    const payload = (await response.json().catch(() => null)) as D1Response | null;
    if (!response.ok || !payload?.success) {
      const detail = payload?.errors?.[0]?.message || `HTTP ${response.status}`;
      throw new DatabaseError(`Cloudflare D1: ${detail}`);
    }
    const result = Array.isArray(payload.result) ? payload.result[0] : payload.result;
    if (!result || result.success === false) {
      throw new DatabaseError("Resposta inválida do Cloudflare D1");
    }
    return result;
  }

  async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const result = await this.query(sql, params);
    return (result.results ?? []) as T[];
  }

  async first<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    const rows = await this.all<T>(sql, params);
    return rows[0];
  }

  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const result = await this.query(sql, params);
    return { changes: Number(result.meta?.changes ?? 0) };
  }
}

let cached: Database | undefined;

/**
 * Produção: D1 pela API HTTP (CLOUDFLARE_*). Desenvolvimento/testes: SQLite
 * local (DATABASE_FILE ou .data/haru.db). As consultas são as mesmas nos dois.
 */
export function getDb(): Database {
  if (cached) return cached;

  const file = env("DATABASE_FILE");
  if (file) {
    cached = new LocalDatabase(path.resolve(/* turbopackIgnore: true */ process.cwd(), file));
    return cached;
  }

  const accountId = env("CLOUDFLARE_ACCOUNT_ID");
  const databaseId = env("CLOUDFLARE_D1_DATABASE_ID");
  const token = env("CLOUDFLARE_API_TOKEN");
  if (accountId || databaseId || token) {
    if (!accountId || !databaseId || !token) {
      throw new DatabaseError(
        "Configure CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID e CLOUDFLARE_API_TOKEN juntos",
      );
    }
    cached = new RestDatabase(accountId, databaseId, token);
    return cached;
  }

  if (process.env.NODE_ENV === "production") {
    throw new DatabaseError("Banco não configurado: defina as variáveis CLOUDFLARE_* do D1");
  }

  cached = new LocalDatabase(localFile());
  return cached;
}

export const db = {
  all<T>(sql: string, params: SqlParam[] = []) {
    return getDb().all<T>(sql, params);
  },
  first<T>(sql: string, params: SqlParam[] = []) {
    return getDb().first<T>(sql, params);
  },
  run(sql: string, params: SqlParam[] = []) {
    return getDb().run(sql, params);
  },
};
