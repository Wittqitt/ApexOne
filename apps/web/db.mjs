import pg from 'pg'

const { Pool } = pg
const production = process.env.NODE_ENV === 'production'
const databaseUrl = process.env.DATABASE_URL

if (production && !databaseUrl) {
  throw new Error('DATABASE_URL is required in production')
}
if (production && process.env.DB_SSL !== 'true') {
  throw new Error('DB_SSL=true is required in production')
}

export const pool = new Pool({
  connectionString: databaseUrl,
  max: Number(process.env.DB_POOL_MAX || 10),
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 30_000,
  application_name: 'apex-one-web',
  ...(process.env.DB_SSL === 'true'
    ? { ssl: { rejectUnauthorized: true } }
    : {}),
})

pool.on('error', (error) => {
  console.error('Unexpected idle database client error', error.message)
})

export async function closeDatabase() {
  await pool.end()
}
