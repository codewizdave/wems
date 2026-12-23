import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

const timestamps = () => ({
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
})

function referenceColumns() {
  return {
    id: integer('id').primaryKey({ autoIncrement: true }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    color: text('color').notNull().default('#ef4444'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    ...timestamps(),
  }
}

function referenceTable(name: string) {
  return sqliteTable(
    name,
    referenceColumns(),
    (table) => [
      uniqueIndex(`${name}_code_uq`).on(table.code),
      uniqueIndex(`${name}_name_uq`).on(table.name),
    ],
  )
}

export const contractTypes = sqliteTable(
  'contract_types',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    code: text('code'),
    name: text('name').notNull(),
    color: text('color').notNull().default('#ef4444'),
    isFixedTerm: integer('is_fixed_term', { mode: 'boolean' }).notNull().default(false),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex('contract_types_name_uq').on(table.name),
  ],
)
export const positions = referenceTable('positions')
export const departments = referenceTable('departments')
export const workLocations = sqliteTable('work_locations', {
  ...referenceColumns(),
  city: text('city'),
}, (table) => [
  uniqueIndex('work_locations_code_uq').on(table.code),
  uniqueIndex('work_locations_name_uq').on(table.name),
])
export const agencies = sqliteTable('agencies', {
  ...referenceColumns(),
  contactName: text('contact_name'),
  contactEmail: text('contact_email'),
  contactPhone: text('contact_phone'),
}, (table) => [
  uniqueIndex('agencies_code_uq').on(table.code),
  uniqueIndex('agencies_name_uq').on(table.name),
])

export const r489Categories = sqliteTable('r489_categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  code: text('code').notNull().unique(),
  label: text('label').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  ...timestamps(),
})

export type ReferenceItem = typeof positions.$inferSelect
export type NewReferenceItem = typeof positions.$inferInsert
export type ContractType = typeof contractTypes.$inferSelect
export type NewContractType = typeof contractTypes.$inferInsert
export type R489Category = typeof r489Categories.$inferSelect
