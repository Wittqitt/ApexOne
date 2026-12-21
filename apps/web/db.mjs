import pg from 'pg'

const { Pool } = pg
const production = process.env.NODE_ENV === 'production'
const databaseUrl = process.env.DATABASE_URL

let poolInstance

const urlWantsSsl = /[?&]sslmode=(require|verify-ca|verify-full)/.test(databaseUrl ?? '')

export function getPool() {
  if (!poolInstance) {
    if (production && !databaseUrl) {
      throw new Error('DATABASE_URL is required in production')
    }
    if (production && process.env.DB_SSL !== 'true' && !urlWantsSsl) {
      throw new Error('DB_SSL=true is required in production')
    }
    poolInstance = new Pool({
      connectionString: databaseUrl,
      max: Number(process.env.DB_POOL_MAX || 10),
      connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS || 10_000),
      idleTimeoutMillis: 30_000,
      application_name: 'apex-one-web',
      ...(process.env.DB_SSL === 'true' || urlWantsSsl
        ? { ssl: { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } }
        : {}),
    })
    poolInstance.on('error', (error) => {
      console.error('Unexpected idle database client error', error.message)
    })
  }
  return poolInstance
}

export async function closeDatabase() {
  if (poolInstance) await poolInstance.end()
}
