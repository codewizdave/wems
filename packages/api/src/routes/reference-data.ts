import { randomUUID } from 'node:crypto'
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm'
import { os } from '@orpc/server'
import {
  agencies,
  contractTypes,
  departments,
  employees,
  positions,
  r489Categories,
  workLocations,
  type AppDatabase,
} from '@electron-template/db'
import { z } from 'zod'

const R489_CODES = ['1A', '1B', '2A', '2B', '3', '4', '5', '6', '7'] as const
const agencyFields = {
  contactName: z.string().trim().max(100).nullable().optional(),
  contactEmail: z.email().max(254).nullable().optional(),
  contactPhone: z.string().trim().max(40).nullable().optional(),
}
const cityInput = z.string().trim().max(100).nullable().optional()

export function createReferenceDataRoutes(db: AppDatabase) {
  const listReferenceData = os.handler(() => {
    for (const employee of db.select({ id: employees.id, value: employees.position }).from(employees).where(and(isNotNull(employees.position), isNull(employees.positionId))).all()) {
      const name = employee.value
      if (!name) continue
      const existing = db.select({ id: positions.id }).from(positions).where(eq(positions.name, name)).get()
      const [reference] = existing ? [existing] : db.insert(positions).values({ code: `LEGACY-POS-${employee.id}`, name }).returning().all()
      if (reference) db.update(employees).set({ positionId: reference.id }).where(eq(employees.id, employee.id)).run()
    }
    for (const employee of db.select({ id: employees.id, value: employees.department }).from(employees).where(and(isNotNull(employees.department), isNull(employees.departmentId))).all()) {
      const name = employee.value
      if (!name) continue
      const existing = db.select({ id: departments.id }).from(departments).where(eq(departments.name, name)).get()
      const [reference] = existing ? [existing] : db.insert(departments).values({ code: `LEGACY-DEP-${employee.id}`, name }).returning().all()
      if (reference) db.update(employees).set({ departmentId: reference.id }).where(eq(employees.id, employee.id)).run()
    }
    for (const employee of db.select({ id: employees.id, value: employees.workLocation }).from(employees).where(and(isNotNull(employees.workLocation), isNull(employees.workLocationId))).all()) {
      const name = employee.value
      if (!name) continue
      const existing = db.select({ id: workLocations.id }).from(workLocations).where(eq(workLocations.name, name)).get()
      const [reference] = existing ? [existing] : db.insert(workLocations).values({ code: `LEGACY-LOC-${employee.id}`, name }).returning().all()
      if (reference) db.update(employees).set({ workLocationId: reference.id }).where(eq(employees.id, employee.id)).run()
    }
    const categories = db.select().from(r489Categories).orderBy(asc(r489Categories.code)).all()
    for (const code of R489_CODES) {
      if (!categories.some((category) => category.code === code)) {
        db.insert(r489Categories).values({ code, label: `R489 ${code}` }).run()
      }
    }
    return {
      contractTypes: db.select().from(contractTypes).where(isNull(contractTypes.archivedAt)).orderBy(asc(contractTypes.name)).all(),
      positions: db.select().from(positions).where(isNull(positions.archivedAt)).orderBy(asc(positions.name)).all(),
      departments: db.select().from(departments).where(isNull(departments.archivedAt)).orderBy(asc(departments.name)).all(),
      workLocations: db.select().from(workLocations).where(isNull(workLocations.archivedAt)).orderBy(asc(workLocations.name)).all(),
      agencies: db.select().from(agencies).where(isNull(agencies.archivedAt)).orderBy(asc(agencies.name)).all(),
      categories: db.select().from(r489Categories).where(isNull(r489Categories.archivedAt)).orderBy(asc(r489Categories.code)).all(),
    }
  })

  const createReferenceItem = os.input(z.object({ kind: z.enum(['contractType', 'position', 'department', 'workLocation', 'agency']), name: z.string().trim().min(1).max(100), code: z.string().trim().min(1).max(32).optional(), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#ef4444'), isFixedTerm: z.boolean().optional(), city: cityInput, ...agencyFields })).handler(({ input }) => {
    if (input.kind === 'contractType') return db.insert(contractTypes).values({ name: input.name, code: input.code ?? null, color: input.color, isFixedTerm: input.isFixedTerm ?? false }).returning().get()
    const table = input.kind === 'position' ? positions : input.kind === 'department' ? departments : input.kind === 'workLocation' ? workLocations : agencies
    const slug = input.name.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'REF'
    const code = input.code ?? `${slug.slice(0, 20)}-${randomUUID().slice(0, 8).toUpperCase()}`
    if (input.kind === 'agency') {
      return db.insert(agencies).values({ name: input.name, code, color: input.color, contactName: input.contactName, contactEmail: input.contactEmail, contactPhone: input.contactPhone }).returning().get()
    }
    if (input.kind === 'workLocation') {
      return db.insert(workLocations).values({ name: input.name, code, color: input.color, city: input.city }).returning().get()
    }
    return db.insert(table).values({ name: input.name, code, color: input.color }).returning().get()
  })

  const updateReferenceItem = os.input(z.object({ kind: z.enum(['contractType', 'position', 'department', 'workLocation', 'agency']), id: z.number().int().positive(), name: z.string().trim().min(1).max(100), code: z.string().trim().min(1).max(32).optional(), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/), isFixedTerm: z.boolean().optional(), city: cityInput, ...agencyFields })).handler(({ input }) => {
    const now = new Date()
    if (input.kind === 'contractType') return db.update(contractTypes).set({ name: input.name, code: input.code, color: input.color, isFixedTerm: input.isFixedTerm ?? false, updatedAt: now }).where(eq(contractTypes.id, input.id)).returning().get() ?? null
    if (input.kind === 'agency') {
      return db.update(agencies).set({ name: input.name, code: input.code, color: input.color, contactName: input.contactName, contactEmail: input.contactEmail, contactPhone: input.contactPhone, updatedAt: now }).where(eq(agencies.id, input.id)).returning().get() ?? null
    }
    if (input.kind === 'workLocation') {
      return db.update(workLocations).set({ name: input.name, code: input.code, color: input.color, city: input.city, updatedAt: now }).where(eq(workLocations.id, input.id)).returning().get() ?? null
    }
    const table = input.kind === 'position' ? positions : input.kind === 'department' ? departments : input.kind === 'workLocation' ? workLocations : agencies
    return db.update(table).set({ name: input.name, code: input.code, color: input.color, updatedAt: now }).where(eq(table.id, input.id)).returning().get() ?? null
  })

  const archiveReferenceItem = os.input(z.object({ kind: z.enum(['contractType', 'position', 'department', 'workLocation', 'agency']), id: z.number().int().positive() })).handler(({ input }) => {
    const now = new Date()
    if (input.kind === 'contractType') return db.update(contractTypes).set({ isActive: false, archivedAt: now, updatedAt: now }).where(eq(contractTypes.id, input.id)).returning().get() ?? null
    const table = input.kind === 'position' ? positions : input.kind === 'department' ? departments : input.kind === 'workLocation' ? workLocations : agencies
    return db.update(table).set({ isActive: false, archivedAt: now, updatedAt: now }).where(eq(table.id, input.id)).returning().get() ?? null
  })

  return { listReferenceData, createReferenceItem, updateReferenceItem, archiveReferenceItem }
}
