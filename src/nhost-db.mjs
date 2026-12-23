import pg from 'pg';

let pool;

export function getDatabase() {
  const connectionString = process.env.NHOST_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    const error = new Error('NHOST_DATABASE_URL não está configurada.');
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

export function getSourceValidationStatus() {
  const status = process.env.LEGAL_SOURCE_VALIDATION_STATUS?.trim();
  if (!status) {
    const error = new Error('LEGAL_SOURCE_VALIDATION_STATUS ainda não foi configurado.');
    error.statusCode = 503;
    throw error;
  }
  return status;
}
