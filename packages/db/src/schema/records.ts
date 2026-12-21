import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { employees } from './employees.js'
import { r489Categories } from './reference-data.js'

const timestamps = () => ({
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
})

export const cacesQualifications = sqliteTable(
  'caces_qualifications',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    employeeId: integer('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
    categoryId: integer('category_id').notNull().references(() => r489Categories.id, { onDelete: 'restrict' }),
    certificateNumber: text('certificate_number'),
    obtainedOn: integer('obtained_on', { mode: 'timestamp_ms' }),
    validUntil: integer('valid_until', { mode: 'timestamp_ms' }).notNull(),
    notes: text('notes'),
    ...timestamps(),
  },
  (table) => [
    index('caces_employee_category_idx').on(table.employeeId, table.categoryId),
    index('caces_valid_until_idx').on(table.validUntil),
  ],
)

export const medicalVisits = sqliteTable(
  'medical_visits',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    employeeId: integer('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
    visitType: text('visit_type').notNull(),
    status: text('status', { enum: ['scheduled', 'completed', 'cancelled'] }).notNull().default('scheduled'),
    visitedOn: integer('visited_on', { mode: 'timestamp_ms' }),
    validUntil: integer('valid_until', { mode: 'timestamp_ms' }).notNull(),
    outcome: text('outcome'),
    notes: text('notes'),
    ...timestamps(),
  },
  (table) => [index('medical_visits_employee_idx').on(table.employeeId), index('medical_visits_valid_until_idx').on(table.validUntil)],
)

export const trainingRecords = sqliteTable(
  'training_records',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    employeeId: integer('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
    categoryId: integer('category_id').notNull().references(() => r489Categories.id, { onDelete: 'restrict' }),
    completedOn: integer('completed_on', { mode: 'timestamp_ms' }),
    validUntil: integer('valid_until', { mode: 'timestamp_ms' }).notNull(),
    provider: text('provider'),
    ...timestamps(),
  },
  (table) => [index('training_records_employee_category_idx').on(table.employeeId, table.categoryId), index('training_records_valid_until_idx').on(table.validUntil)],
)

export const drivingAuthorizations = sqliteTable(
  'driving_authorizations',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    employeeId: integer('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
    categoryId: integer('category_id').notNull().references(() => r489Categories.id, { onDelete: 'restrict' }),
    issuedOn: integer('issued_on', { mode: 'timestamp_ms' }),
    validUntil: integer('valid_until', { mode: 'timestamp_ms' }).notNull(),
    ...timestamps(),
  },
  (table) => [index('driving_authorizations_employee_category_idx').on(table.employeeId, table.categoryId), index('driving_authorizations_valid_until_idx').on(table.validUntil)],
)

export const drivingRestrictions = sqliteTable(
  'driving_restrictions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    employeeId: integer('employee_id').notNull().references(() => employees.id, { onDelete: 'restrict' }),
    categoryId: integer('category_id').references(() => r489Categories.id, { onDelete: 'restrict' }),
    status: text('status', { enum: ['suspended', 'reinstated'] }).notNull().default('suspended'),
    reason: text('reason').notNull(),
    suspendedAt: integer('suspended_at', { mode: 'timestamp_ms' }).notNull().default(sql`(unixepoch() * 1000)`),
    reinstatedAt: integer('reinstated_at', { mode: 'timestamp_ms' }),
    ...timestamps(),
  },
  (table) => [index('driving_restrictions_employee_status_idx').on(table.employeeId, table.status), index('driving_restrictions_category_status_idx').on(table.categoryId, table.status)],
)

export const documents = sqliteTable(
  'documents',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    originalName: text('original_name').notNull(),
    storageKey: text('storage_key').notNull().unique(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    uploadedAt: integer('uploaded_at', { mode: 'timestamp_ms' }).notNull().default(sql`(unixepoch() * 1000)`),
    archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
  },
)

export const documentLinks = sqliteTable(
  'document_links',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    documentId: integer('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
    entityType: text('entity_type', { enum: ['employee', 'contract', 'caces', 'medical_visit', 'training', 'authorization'] }).notNull(),
    entityId: integer('entity_id').notNull(),
    linkedAt: integer('linked_at', { mode: 'timestamp_ms' }).notNull().default(sql`(unixepoch() * 1000)`),
  },
  (table) => [uniqueIndex('document_links_entity_uq').on(table.documentId, table.entityType, table.entityId)],
)

export const alertSettings = sqliteTable('alert_settings', {
  id: integer('id').primaryKey().default(1),
  yellowDays: integer('yellow_days').notNull().default(90),
  orangeDays: integer('orange_days').notNull().default(60),
  redDays: integer('red_days').notNull().default(30),
  ...timestamps(),
})

export type CacesQualification = typeof cacesQualifications.$inferSelect
export type MedicalVisit = typeof medicalVisits.$inferSelect
export type TrainingRecord = typeof trainingRecords.$inferSelect
export type DrivingAuthorization = typeof drivingAuthorizations.$inferSelect
export type DrivingRestriction = typeof drivingRestrictions.$inferSelect
export type DocumentRecord = typeof documents.$inferSelect
