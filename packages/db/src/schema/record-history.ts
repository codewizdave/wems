import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const recordHistory = sqliteTable(
  'record_history',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    recordType: text('record_type', {
      enum: ['employee', 'contract', 'caces_qualification', 'medical_visit', 'training_record', 'driving_authorization', 'driving_restriction', 'document', 'contractType', 'position', 'department', 'workLocation', 'agency'],
    }).notNull(),
    recordId: integer('record_id').notNull(),
    eventType: text('event_type', {
      enum: ['status_changed', 'archived', 'restored', 'permanently_deleted'],
    }).notNull().default('status_changed'),
    previousStatus: text('previous_status'),
    newStatus: text('new_status'),
    details: text('details'),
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
