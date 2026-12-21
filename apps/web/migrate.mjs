import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { closeDatabase, getPool } from './db.mjs'

const migrationsDir = fileURLToPath(new URL('./migrations/', import.meta.url))
const lockKey = [1_094_815_972, 1_128_687_940]

async function migrate() {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before running migrations')
  const client = await getPool().connect()
  let lockHeld = false
  try {
    await client.query('SELECT pg_advisory_lock($1, $2)', lockKey)
    lockHeld = true
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.apex_schema_migrations (
        name text PRIMARY KEY,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `)

    const files = (await readdir(migrationsDir))
      .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name))
      .sort()

    for (const name of files) {
      const sql = await readFile(join(migrationsDir, name), 'utf8')
      const checksum = createHash('sha256').update(sql).digest('hex')
      const existing = await client.query(
        'SELECT checksum FROM public.apex_schema_migrations WHERE name = $1',
        [name],
      )
      if (existing.rowCount) {
        if (existing.rows[0].checksum !== checksum) {
          throw new Error(`Applied migration checksum changed: ${name}`)
        }
        continue
      }

      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query(
          'INSERT INTO public.apex_schema_migrations (name, checksum) VALUES ($1, $2)',
          [name, checksum],
        )
        await client.query('COMMIT')
        console.log(`Applied ${name}`)
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      }
    }
  } finally {
    if (lockHeld) await client.query('SELECT pg_advisory_unlock($1, $2)', lockKey)
    client.release()
    await closeDatabase()
  }
}

migrate().catch((error) => {
  console.error('Database migration failed:', error.message)
  process.exitCode = 1
})
