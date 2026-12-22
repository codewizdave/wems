import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import * as schema from './schema/index.js'

export type AppDatabase = ReturnType<typeof drizzle<typeof schema>>

export interface DatabaseConfig {
  dataPath: string
}

export interface DatabaseHandle {
  sqlite: Database.Database
  db: AppDatabase
}

export function initDatabase(config: DatabaseConfig): DatabaseHandle {
  mkdirSync(config.dataPath, { recursive: true })
  const dbPath = join(config.dataPath, 'database.sqlite')

  const sqlite = new Database(dbPath)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  sqlite.pragma('synchronous = NORMAL')
  sqlite.pragma('busy_timeout = 5000')

  const db = drizzle({ client: sqlite, schema })
  return { sqlite, db }
}

/** Create a SQLite-consistent snapshot before applying schema migrations. */
export async function backupDatabase(handle: DatabaseHandle, dataPath: string, version: string): Promise<void> {
  const backupPath = join(dataPath, `database.sqlite.pre-migration-${version}.backup`)
  if (!existsSync(join(dataPath, 'database.sqlite'))) return
  if (existsSync(backupPath)) return
  const temporaryPath = `${backupPath}.tmp`
  if (existsSync(temporaryPath)) unlinkSync(temporaryPath)
  await handle.sqlite.backup(temporaryPath)
  const snapshot = new Database(temporaryPath, { readonly: true, fileMustExist: true })
  try {
    const integrity = snapshot.pragma('integrity_check', { simple: true }) as string
    if (integrity !== 'ok') throw new Error(`SQLite migration backup failed integrity check: ${integrity}`)
  } finally {
    snapshot.close()
  }
  renameSync(temporaryPath, backupPath)
}

export async function createLocalBackup(handle: DatabaseHandle, dataPath: string, reason: 'weekly' | 'manual') {
  const backupRoot = join(dataPath, 'backups')
  mkdirSync(backupRoot, { recursive: true })
  if (reason === 'weekly') {
    const recent = readdirSync(backupRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name.startsWith('weekly-'))
      .map((entry) => join(backupRoot, entry.name))
      .sort((left, right) => statSync(right).mtimeMs - statSync(left).mtimeMs)[0]
    if (recent && Date.now() - statSync(recent).mtimeMs < 7 * 24 * 60 * 60 * 1000) return { created: false, location: recent }
  }
  const timestamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')
  const location = join(backupRoot, `${reason}-${timestamp}`)
  const pending = join(backupRoot, `.pending-${reason}-${timestamp}`)
  mkdirSync(pending, { recursive: false })
  try {
    await handle.sqlite.backup(join(pending, 'database.sqlite'))
    const documentPath = join(dataPath, 'documents')
    if (existsSync(documentPath)) cpSync(documentPath, join(pending, 'documents'), { recursive: true, errorOnExist: true })
    renameSync(pending, location)
    return { created: true, location }
  } catch (error) {
    rmSync(pending, { recursive: true, force: true })
    throw error
  }
}

export function closeSqlite(handle: DatabaseHandle): void {
  try {
    handle.sqlite.pragma('wal_checkpoint(TRUNCATE)')
  } catch {
    // WAL checkpoint can fail on already-closed or read-only connections; safe to ignore.
  }
  handle.sqlite.close()
}
