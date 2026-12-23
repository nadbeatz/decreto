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

// Estado documental adoptado pelo projecto: só fontes explicitamente validadas.
// Pode ser substituído por configuração de ambiente, mas nunca fica vazio.
export function getSourceValidationStatus() {
  return process.env.LEGAL_SOURCE_VALIDATION_STATUS?.trim() || 'validated';
}
