import { sql } from 'drizzle-orm'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const employees = sqliteTable(
  'employees',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    employeeNumber: text('employee_number'),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    email: text('email'),
    phone: text('phone'),
    status: text('status', {
      enum: ['active', 'on_leave', 'suspended', 'departed'],
    })
      .notNull()
      .default('active'),
    position: text('position'),
    department: text('department'),
    workLocation: text('work_location'),
    hiredOn: integer('hired_on', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    uniqueIndex('employees_employee_number_uq').on(table.employeeNumber),
    index('employees_last_name_idx').on(table.lastName),
  ],
)

export type Employee = typeof employees.$inferSelect
export type NewEmployee = typeof employees.$inferInsert
