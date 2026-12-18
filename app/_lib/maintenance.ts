import { db } from "./db";

/** Eventos de navegação ficam no máximo 90 dias; depois são eliminados. */
export const VISIT_RETENTION_DAYS = 90;
const TOKEN_RETENTION_DAYS = 7;
const PURGE_INTERVAL_MS = 60 * 60_000;

export interface PurgeResult {
  loginTokens: number;
  customerSessions: number;
  adminSessions: number;
  oauthStates: number;
  rateLimits: number;
  newsletterTokens: number;
  visits: number;
}

/**
 * Expurgo dos dados que já cumpriram a finalidade (LGPD): tokens e sessões
 * expirados, limitadores antigos, tokens pendentes de newsletter vencidos e
 * eventos de navegação além do período de retenção. Pedidos não são apagados
 * (guarda fiscal/consumerista).
 */
export async function purgeExpiredData(now = new Date()): Promise<PurgeResult> {
  const iso = now.toISOString();
  const tokenCutoff = new Date(
    now.getTime() - TOKEN_RETENTION_DAYS * 86_400_000,
  ).toISOString();
  const visitCutoff = new Date(
    now.getTime() - VISIT_RETENTION_DAYS * 86_400_000,
  ).toISOString();
  const ms = now.getTime();

  const loginTokens = await db.run(
    "DELETE FROM customer_login_tokens WHERE expires_at<? OR (used_at IS NOT NULL AND used_at<?)",
    [iso, tokenCutoff],
  );
  const customerSessions = await db.run(
    "DELETE FROM customer_sessions WHERE expires_at<?",
    [iso],
  );
  const adminSessions = await db.run(
    "DELETE FROM admin_sessions WHERE expires_at<?",
    [iso],
  );
  const oauthStates = await db.run(
    "DELETE FROM oauth_states WHERE expires_at<?",
    [ms],
  );
  const rateLimits = await db.run(
    "DELETE FROM rate_limits WHERE reset_at<?",
    [ms - 86_400_000],
  );
  const newsletterTokens = await db.run(
    "UPDATE newsletter_signups SET token_hash=NULL,expires_at=NULL WHERE status='pending' AND expires_at IS NOT NULL AND expires_at<?",
    [iso],
  );
  const visits = await db.run(
    "DELETE FROM visits WHERE created_at<?",
    [visitCutoff],
  );

  return {
    loginTokens: loginTokens.changes,
    customerSessions: customerSessions.changes,
    adminSessions: adminSessions.changes,
    oauthStates: oauthStates.changes,
    rateLimits: rateLimits.changes,
    newsletterTokens: newsletterTokens.changes,
    visits: visits.changes,
  };
}

const state = globalThis as typeof globalThis & {
  __haruLastPurge?: number;
};

/**
 * Executa o expurgo no máximo uma vez por hora por processo. Best-effort:
 * falha de manutenção nunca impede o carregamento do painel.
 */
export async function maybePurgeExpiredData(): Promise<void> {
  const now = Date.now();
  if (state.__haruLastPurge && now - state.__haruLastPurge < PURGE_INTERVAL_MS) {
    return;
  }
  state.__haruLastPurge = now;
  try {
    await purgeExpiredData();
  } catch (error) {
    state.__haruLastPurge = 0;
    console.error(
      "Falha no expurgo de dados expirados:",
      error instanceof Error ? error.message : "erro",
    );
  }
}
