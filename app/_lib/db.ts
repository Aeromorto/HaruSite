import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export type SqlParam = string | number | null;

export interface SqlStatement {
  sql: string;
  params?: SqlParam[];
}

export interface Database {
  all<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  /** Executa várias escritas em uma única transação (atômica). */
  batch(statements: SqlStatement[]): Promise<{ changes: number }[]>;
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

  async batch(statements: SqlStatement[]): Promise<{ changes: number }[]> {
    if (!statements.length) return [];
    const database = sqlite(this.file);
    // BEGIN IMMEDIATE reserva a escrita antes de qualquer comando do lote; os
    // comandos rodam de forma síncrona, então nenhuma outra chamada se intercala.
    database.exec("BEGIN IMMEDIATE");
    try {
      const results = statements.map(({ sql, params = [] }) => {
        const result = database.prepare(sql).run(...params);
        return { changes: Number(result.changes) };
      });
      database.exec("COMMIT");
      return results;
    } catch (error) {
      try {
        database.exec("ROLLBACK");
      } catch {
        // a transação já pode ter sido desfeita pelo SQLite
      }
      throw error;
    }
  }
}

interface D1Response {
  success?: boolean;
  errors?: { message?: string }[];
  result?: D1Result | D1Result[] | null;
}

interface D1Result {
  success?: boolean;
  results?: unknown[];
  meta?: { changes?: number };
}

interface D1StatementLike {
  bind(...values: SqlParam[]): D1StatementLike;
  all<T = unknown>(): Promise<D1Result & { results?: T[] }>;
  run(): Promise<D1Result>;
}

interface D1BindingLike {
  prepare(sql: string): D1StatementLike;
  batch(statements: D1StatementLike[]): Promise<D1Result[]>;
}

class RestDatabase implements Database {
  constructor(
    private readonly accountId: string,
    private readonly databaseId: string,
    private readonly token: string,
  ) {}

  private async request(body: Record<string, unknown>): Promise<D1Result[]> {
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
          body: JSON.stringify(body),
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
    const raw = payload.result;
    const results = Array.isArray(raw) ? raw : raw ? [raw] : [];
    if (!results.length) {
      throw new DatabaseError("Resposta inválida do Cloudflare D1");
    }
    for (const result of results) {
      if (!result || result.success === false) {
        throw new DatabaseError("Resposta inválida do Cloudflare D1");
      }
    }
    return results;
  }

  private async query(sql: string, params: SqlParam[]): Promise<D1Result> {
    const [result] = await this.request({ sql, params });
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

  async batch(statements: SqlStatement[]): Promise<{ changes: number }[]> {
    if (!statements.length) return [];
    // O endpoint /query aceita `batch` e executa tudo em uma transação só.
    const results = await this.request({
      batch: statements.map(({ sql, params = [] }) => ({ sql, params })),
    });
    return results.map((result) => ({ changes: Number(result.meta?.changes ?? 0) }));
  }
}

class D1BindingDatabase implements Database {
  constructor(private readonly binding: D1BindingLike) {}

  private async allResult(sql: string, params: SqlParam[]) {
    try {
      return await this.binding.prepare(sql).bind(...params).all();
    } catch (error) {
      throw new DatabaseError(
        `Cloudflare D1: ${error instanceof Error ? error.message : "falha na consulta"}`,
      );
    }
  }

  async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const result = await this.allResult(sql, params);
    if (result.success === false) throw new DatabaseError("Resposta inválida do Cloudflare D1");
    return (result.results ?? []) as T[];
  }

  async first<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    const rows = await this.all<T>(sql, params);
    return rows[0];
  }

  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    try {
      const result = await this.binding.prepare(sql).bind(...params).run();
      if (result.success === false) throw new DatabaseError("Resposta inválida do Cloudflare D1");
      return { changes: Number(result.meta?.changes ?? 0) };
    } catch (error) {
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(
        `Cloudflare D1: ${error instanceof Error ? error.message : "falha na escrita"}`,
      );
    }
  }

  async batch(statements: SqlStatement[]): Promise<{ changes: number }[]> {
    if (!statements.length) return [];
    try {
      const prepared = statements.map(({ sql, params = [] }) =>
        this.binding.prepare(sql).bind(...params),
      );
      const results = await this.binding.batch(prepared);
      if (!Array.isArray(results) || results.length !== statements.length) {
        throw new DatabaseError("Resposta inválida do Cloudflare D1");
      }
      return results.map((result) => {
        if (!result || result.success === false) {
          throw new DatabaseError("Resposta inválida do Cloudflare D1");
        }
        return { changes: Number(result.meta?.changes ?? 0) };
      });
    } catch (error) {
      if (error instanceof DatabaseError) throw error;
      throw new DatabaseError(
        `Cloudflare D1: ${error instanceof Error ? error.message : "falha no lote"}`,
      );
    }
  }
}

function cloudflareBinding(): D1BindingLike | undefined {
  if (process.env.NODE_ENV !== "production") return undefined;
  try {
    const context = getCloudflareContext();
    const candidate = (context.env as { DB?: unknown }).DB;
    if (
      candidate &&
      typeof candidate === "object" &&
      typeof (candidate as D1BindingLike).prepare === "function" &&
      typeof (candidate as D1BindingLike).batch === "function"
    ) {
      return candidate as D1BindingLike;
    }
  } catch {
    // Fora do Worker (ex.: `next start` local) não há binding do Cloudflare.
  }
  return undefined;
}

let cached: Database | undefined;

/**
 * Produção no Cloudflare Worker: binding D1 (uma chamada por lote, sem HTTP
 * por consulta). Produção fora do Worker / desenvolvimento com CLOUDFLARE_*:
 * D1 pela API HTTP (CLOUDFLARE_*). Desenvolvimento/testes: SQLite local.
 */
export function getDb(): Database {
  if (cached) return cached;

  const file = env("DATABASE_FILE");
  if (file) {
    cached = new LocalDatabase(path.resolve(/* turbopackIgnore: true */ process.cwd(), file));
    return cached;
  }

  if (process.env.NODE_ENV === "production") {
    const binding = cloudflareBinding();
    if (binding) {
      cached = new D1BindingDatabase(binding);
      return cached;
    }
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
  batch(statements: SqlStatement[]) {
    return getDb().batch(statements);
  },
};
