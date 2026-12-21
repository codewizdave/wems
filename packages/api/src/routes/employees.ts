import { asc } from 'drizzle-orm'
import { os } from '@orpc/server'
import { employees, type AppDatabase } from '@electron-template/db'
import { z } from 'zod'

const employeeStatus = z.enum(['active', 'on_leave', 'suspended', 'departed'])

export function createEmployeesRoutes(db: AppDatabase) {
  const listEmployees = os.handler(() =>
    db.select().from(employees).orderBy(asc(employees.lastName), asc(employees.firstName)).all(),
  )

  const createEmployee = os
    .input(
      z.object({
        employeeNumber: z.string().trim().optional(),
        firstName: z.string().trim().min(1),
        lastName: z.string().trim().min(1),
        email: z.email().optional(),
        phone: z.string().trim().optional(),
        status: employeeStatus.default('active'),
        position: z.string().trim().optional(),
        department: z.string().trim().optional(),
        workLocation: z.string().trim().optional(),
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
          position: input.position || null,
          department: input.department || null,
          workLocation: input.workLocation || null,
          hiredOn: input.hiredOn ? new Date(`${input.hiredOn}T00:00:00.000Z`) : null,
        })
        .returning()
        .all()

      if (!employee) throw new Error('Failed to create employee')
      return employee
    })

  return { listEmployees, createEmployee }
}
