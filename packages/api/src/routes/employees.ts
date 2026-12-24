import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import { os } from '@orpc/server'
import {
  departments,
  employees,
  recordHistory,
  positions,
  workLocations,
  type AppDatabase,
} from '@electron-template/db'
import { z } from 'zod'

const employeeStatus = z.enum(['active', 'on_leave', 'suspended', 'departed'])

export function createEmployeesRoutes(db: AppDatabase) {
  const employeeQuery = () =>
    db
      .select({
        id: employees.id,
        employeeNumber: employees.employeeNumber,
        firstName: employees.firstName,
        lastName: employees.lastName,
        email: employees.email,
        phone: employees.phone,
        status: employees.status,
        positionId: employees.positionId,
        position: sql<string | null>`coalesce(${positions.name}, ${employees.position})`,
        departmentId: employees.departmentId,
        department: sql<string | null>`coalesce(${departments.name}, ${employees.department})`,
        workLocationId: employees.workLocationId,
        workLocation: sql<string | null>`coalesce(${workLocations.name}, ${employees.workLocation})`,
        hiredOn: employees.hiredOn,
        terminatedOn: employees.terminatedOn,
        archivedAt: employees.archivedAt,
      })
      .from(employees)
      .leftJoin(positions, eq(employees.positionId, positions.id))
      .leftJoin(departments, eq(employees.departmentId, departments.id))
      .leftJoin(workLocations, eq(employees.workLocationId, workLocations.id))

  const listEmployees = os.handler(() =>
    employeeQuery().where(isNull(employees.archivedAt))
      .orderBy(asc(employees.lastName), asc(employees.firstName))
      .all(),
  )
  const getEmployee = os
    .input(z.object({ id: z.number().int().positive() }))
    .handler(({ input }) => employeeQuery().where(eq(employees.id, input.id)).get() ?? null)

  const createEmployee = os
    .input(
      z.object({
        employeeNumber: z.string().trim().optional(),
        firstName: z.string().trim().min(1),
        lastName: z.string().trim().min(1),
        email: z.email().optional(),
        phone: z.string().trim().optional(),
        status: employeeStatus.default('active'),
        positionId: z.number().int().positive().nullable().optional(),
        departmentId: z.number().int().positive().nullable().optional(),
        workLocationId: z.number().int().positive().nullable().optional(),
        hiredOn: z.iso.date().optional(),
      }),
    )
    .handler(({ input }) => {
      const [employee] = db
        .insert(employees)
        .values({
          employeeNumber: input.employeeNumber || null,
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email || null,
          phone: input.phone || null,
          status: input.status,
          positionId: input.positionId ?? null,
          departmentId: input.departmentId ?? null,
          workLocationId: input.workLocationId ?? null,
          hiredOn: input.hiredOn ? new Date(`${input.hiredOn}T00:00:00.000Z`) : null,
        })
        .returning()
        .all()

      if (!employee) throw new Error('Failed to create employee')
      return employee
    })

  const changeEmployeeStatus = os
    .input(z.object({ id: z.number().int().positive(), status: employeeStatus }))
    .handler(({ input }) => db.transaction((tx) => {
      const current = tx
        .select({ status: employees.status })
        .from(employees)
        .where(eq(employees.id, input.id))
        .get()
      if (!current) throw new Error('Employee not found')
      if (current.status === input.status) {
        return tx.select().from(employees).where(eq(employees.id, input.id)).get()
      }
      const [updated] = tx
        .update(employees)
        .set({ status: input.status, updatedAt: new Date() })
        .where(eq(employees.id, input.id))
        .returning()
        .all()
      tx.insert(recordHistory).values({
        recordType: 'employee',
        recordId: input.id,
        previousStatus: current.status,
        newStatus: input.status,
        eventType: 'status_changed',
      }).run()
      return updated
    }))

  const updateEmployee = os.input(z.object({
    id: z.number().int().positive(),
    employeeNumber: z.string().trim().optional(),
    firstName: z.string().trim().min(1),
    lastName: z.string().trim().min(1),
    email: z.email().optional(),
    phone: z.string().trim().optional(),
    status: employeeStatus,
    positionId: z.number().int().positive().nullable(),
    departmentId: z.number().int().positive().nullable(),
    workLocationId: z.number().int().positive().nullable(),
    hiredOn: z.iso.date().optional(),
  })).handler(({ input }) => db.transaction((tx) => {
    const current = tx
      .select({ status: employees.status })
      .from(employees)
      .where(eq(employees.id, input.id))
      .get()
    if (!current) throw new Error('Employee not found')
    const [updated] = tx.update(employees).set({ employeeNumber: input.employeeNumber || null, firstName: input.firstName, lastName: input.lastName, email: input.email || null, phone: input.phone || null, status: input.status, position: null, department: null, workLocation: null, positionId: input.positionId, departmentId: input.departmentId, workLocationId: input.workLocationId, hiredOn: input.hiredOn ? new Date(`${input.hiredOn}T00:00:00.000Z`) : null, updatedAt: new Date() }).where(eq(employees.id, input.id)).returning().all()
    if (current.status !== input.status) tx.insert(recordHistory).values({ recordType: 'employee', recordId: input.id, previousStatus: current.status, newStatus: input.status, eventType: 'status_changed' }).run()
    return updated
  }))

  const listEmployeeStatusHistory = os.input(z.object({ id: z.number().int().positive() })).handler(({ input }) => db.select().from(recordHistory).where(and(eq(recordHistory.recordType, 'employee'), eq(recordHistory.recordId, input.id))).orderBy(asc(recordHistory.occurredAt)).all())

  return { listEmployees, getEmployee, createEmployee, updateEmployee, changeEmployeeStatus, listEmployeeStatusHistory }
}
