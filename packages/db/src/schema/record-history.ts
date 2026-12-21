import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const recordHistory = sqliteTable(
  'record_history',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    recordType: text('record_type', { enum: ['employee', 'contract'] }).notNull(),
    recordId: integer('record_id').notNull(),
    previousStatus: text('previous_status'),
    newStatus: text('new_status').notNull(),
    occurredAt: integer('occurred_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('record_history_target_idx').on(table.recordType, table.recordId),
    index('record_history_occurred_at_idx').on(table.occurredAt),
  ],
)

export type RecordHistoryEntry = typeof recordHistory.$inferSelect
