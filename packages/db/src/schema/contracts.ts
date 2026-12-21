import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { employees } from './employees.js'

export const contractTypes = sqliteTable(
  'contract_types',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    isFixedTerm: integer('is_fixed_term', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [uniqueIndex('contract_types_name_uq').on(table.name)],
)

export const contracts = sqliteTable(
  'contracts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    employeeId: integer('employee_id')
      .notNull()
      .references(() => employees.id, { onDelete: 'restrict' }),
    contractTypeId: integer('contract_type_id')
      .notNull()
      .references(() => contractTypes.id, { onDelete: 'restrict' }),
    status: text('status', {
      enum: ['draft', 'scheduled', 'active', 'completed', 'terminated_early'],
    })
      .notNull()
      .default('active'),
    startsOn: integer('starts_on', { mode: 'timestamp_ms' }).notNull(),
    endsOn: integer('ends_on', { mode: 'timestamp_ms' }),
    terminatedOn: integer('terminated_on', { mode: 'timestamp_ms' }),
    contractReference: text('contract_reference'),
    notes: text('notes'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('contracts_employee_idx').on(table.employeeId),
    index('contracts_starts_on_idx').on(table.startsOn),
    index('contracts_ends_on_idx').on(table.endsOn),
  ],
)

export type ContractType = typeof contractTypes.$inferSelect
export type NewContractType = typeof contractTypes.$inferInsert
export type Contract = typeof contracts.$inferSelect
export type NewContract = typeof contracts.$inferInsert
