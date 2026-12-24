import pg from 'pg';

let pool;

export function getDatabase() {
  // decreto.ao usa exclusivamente a instância PostgreSQL do Nhost.
  // Não aceitar DATABASE_URL genérica para evitar ligação acidental a outro projecto.
  const connectionString = process.env.NHOST_DATABASE_URL;
  if (!connectionString) {
    const error = new Error('A ligação à base de dados ainda não está configurada.');
    error.statusCode = 503;
    throw error;
  }
  if (!pool) {
    pool = new pg.Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000
    });
  }
  return pool;
}

// Só aceitar um estado documental quando estiver explicitamente configurado.
// Sem configuração, a pesquisa não pode considerar fontes validadas.
export function getSourceValidationStatus() {
  const status = process.env.LEGAL_SOURCE_VALIDATION_STATUS?.trim();
  return status || null;
}
