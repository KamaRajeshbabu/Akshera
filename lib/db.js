import pg from "pg";

const { Pool } = pg;
let pool;

function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured.");
  }
  const sslMode = new URL(process.env.DATABASE_URL).searchParams.get("sslmode");
  if (!["require","verify-ca","verify-full"].includes(sslMode)) {
    throw new Error("DATABASE_URL must require TLS.");
  }
  pool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 2,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000
  });
  return pool;
}

export const db = {
  query(text, params) {
    return getPool().query(text, params);
  },

  async transaction(statements) {
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      for (const statement of statements) {
        await client.query(statement.sql, statement.params);
      }
      await client.query("COMMIT");
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        console.error("database_rollback_failed");
      }
      throw error;
    } finally {
      client.release();
    }
  }
};
