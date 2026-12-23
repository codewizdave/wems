import { existsSync } from 'node:fs'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { and, eq, inArray } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { seed } from 'drizzle-seed'
import type { AppDatabase } from './client.js'
import {
  agencies,
  alertSettings,
  cacesQualifications,
  contractTypes,
  contracts,
  departments,
  documentLinks,
  documents,
  drivingAuthorizations,
  drivingRestrictions,
  employees,
  medicalVisits,
  positions,
  recordHistory,
  r489Categories,
  trainingRecords,
  workLocations,
} from './schema/index.js'

const DEMO_EMPLOYEES = [
  { employeeNumber: 'DEV-001', firstName: 'Camille', lastName: 'Rousseau', email: 'camille.rousseau@example.test' },
  { employeeNumber: 'DEV-002', firstName: 'Nina', lastName: 'Moreau', email: 'nina.moreau@example.test' },
  { employeeNumber: 'DEV-003', firstName: 'Hugo', lastName: 'Bernard', email: 'hugo.bernard@example.test' },
  { employeeNumber: 'DEV-004', firstName: 'Leila', lastName: 'Dubois', email: 'leila.dubois@example.test' },
  { employeeNumber: 'DEV-005', firstName: 'Adam', lastName: 'Petit', email: 'adam.petit@example.test' },
] as const

const R489_CODES = ['1A', '1B', '2A', '2B', '3', '4', '5', '6', '7'] as const
const seedMarker = '.development-seed-v1'

function dateOffset(days: number): Date {
  const date = new Date()
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCDate(date.getUTCDate() + days)
  return date
}

function requireId(id: number | undefined, reference: string): number {
  if (id === undefined) throw new Error(`Missing development reference ${reference}`)
  return id
}

function samplePdf(label: string): Buffer {
  const safeLabel = label.replace(/[()\\]/g, '\\$&')
  const stream = `BT /F1 16 Tf 48 744 Td (WEMS DEVELOPMENT SAMPLE) Tj 0 -28 Td /F1 11 Tf (${safeLabel}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`,
  ]

  let content = '%PDF-1.4\n'
  const offsets = [0]
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(content, 'ascii'))
    content += `${index + 1} 0 obj\n${object}\nendobj\n`
  }
  const xrefOffset = Buffer.byteLength(content, 'ascii')
  content += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  content += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  content += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  return Buffer.from(content, 'ascii')
}

/**
 * Populate the development database with a repeatable workforce scenario.
 * The caller must only invoke this in an unpackaged Electron application.
 */
export async function seedDevelopmentData(db: AppDatabase, dataPath: string): Promise<void> {
  const markerPath = join(dataPath, seedMarker)
  if (existsSync(markerPath)) return

  const existingEmployeeNumbers = new Set(db
    .select({ employeeNumber: employees.employeeNumber })
    .from(employees)
    .all()
    .map((employee) => employee.employeeNumber))
  const missingDemoEmployees = DEMO_EMPLOYEES.filter(
    (employee) => !existingEmployeeNumbers.has(employee.employeeNumber),
  )

  db.insert(contractTypes)
    .values([
      { code: 'DEV-CDI', name: 'CDI (démo)', color: '#22c55e', isFixedTerm: false },
      { code: 'DEV-CDD', name: 'CDD (démo)', color: '#3b82f6', isFixedTerm: true },
    ])
    .onConflictDoNothing()
    .run()
  db.insert(positions)
    .values([
      { code: 'DEV-CARISTE', name: 'Cariste (démo)', color: '#f97316' },
      { code: 'DEV-AGENT', name: 'Agent logistique (démo)', color: '#0ea5e9' },
      { code: 'DEV-RESP', name: 'Responsable d’entrepôt (démo)', color: '#8b5cf6' },
    ])
    .onConflictDoNothing()
    .run()
  db.insert(departments)
    .values([
      { code: 'DEV-RECEPTION', name: 'Réception (démo)', color: '#14b8a6' },
      { code: 'DEV-STOCK', name: 'Stock (démo)', color: '#eab308' },
      { code: 'DEV-EXPEDITION', name: 'Expédition (démo)', color: '#ec4899' },
    ])
    .onConflictDoNothing()
    .run()
  db.insert(workLocations)
    .values([
      { code: 'DEV-NORD', name: 'Entrepôt Nord (démo)', color: '#6366f1' },
      { code: 'DEV-SUD', name: 'Entrepôt Sud (démo)', color: '#10b981' },
    ])
    .onConflictDoNothing()
    .run()
  db.insert(agencies)
    .values([
      { code: 'DEV-LYON', name: 'Agence de Lyon (démo)', color: '#f59e0b' },
      { code: 'DEV-LILLE', name: 'Agence de Lille (démo)', color: '#06b6d4' },
    ])
    .onConflictDoNothing()
    .run()
  db.insert(r489Categories)
    .values(R489_CODES.map((code) => ({ code, label: `R489 ${code}` })))
    .onConflictDoNothing()
    .run()
  db.insert(alertSettings).values({ id: 1 }).onConflictDoNothing().run()

  if (missingDemoEmployees.length > 0) {
    const seedDatabase = drizzle({ client: db.$client })
    await seed(seedDatabase, { employees }, { seed: 4892026 }).refine((functions) => ({
      employees: {
        count: missingDemoEmployees.length,
        columns: {
          employeeNumber: functions.valuesFromArray({
            values: missingDemoEmployees.map((employee) => employee.employeeNumber),
            isUnique: true,
          }),
          firstName: functions.valuesFromArray({
            values: missingDemoEmployees.map((employee) => employee.firstName),
            isUnique: true,
          }),
          lastName: functions.valuesFromArray({
            values: missingDemoEmployees.map((employee) => employee.lastName),
            isUnique: true,
          }),
          email: functions.valuesFromArray({
            values: missingDemoEmployees.map((employee) => employee.email),
            isUnique: true,
          }),
        status: functions.valuesFromArray({
          values: ['active', 'on_leave', 'suspended', 'departed'],
        }),
          phone: functions.default({ defaultValue: null }),
          position: functions.default({ defaultValue: null }),
          department: functions.default({ defaultValue: null }),
          workLocation: functions.default({ defaultValue: null }),
          positionId: functions.default({ defaultValue: null }),
          departmentId: functions.default({ defaultValue: null }),
          workLocationId: functions.default({ defaultValue: null }),
          hiredOn: functions.default({ defaultValue: null }),
          terminatedOn: functions.default({ defaultValue: null }),
          archivedAt: functions.default({ defaultValue: null }),
        },
      },
    }))
  }

  const demoEmployees = db
    .select()
    .from(employees)
    .all()
    .filter((employee) => DEMO_EMPLOYEES.some((demo) => demo.employeeNumber === employee.employeeNumber))
  if (demoEmployees.length !== DEMO_EMPLOYEES.length) {
    throw new Error('Drizzle Seed did not create the expected development employees')
  }

  const employeeByNumber = new Map(
    demoEmployees.map((employee) => [employee.employeeNumber, employee] as const),
  )
  const positionByCode = new Map(db.select().from(positions).all().map((row) => [row.code, row.id]))
  const departmentByCode = new Map(db.select().from(departments).all().map((row) => [row.code, row.id]))
  const locationByCode = new Map(db.select().from(workLocations).all().map((row) => [row.code, row.id]))
  const agencyByCode = new Map(db.select().from(agencies).all().map((row) => [row.code, row.id]))
  const contractTypeByCode = new Map(db.select().from(contractTypes).all().map((row) => [row.code, row.id]))
  const categoryByCode = new Map(db.select().from(r489Categories).all().map((row) => [row.code, row.id]))

  const employeesFixture = [
    { number: 'DEV-001', status: 'active' as const, position: 'DEV-CARISTE', department: 'DEV-STOCK', location: 'DEV-NORD', agency: 'DEV-LYON', contract: 'DEV-CDI', medicalDays: 180 },
    { number: 'DEV-002', status: 'active' as const, position: 'DEV-CARISTE', department: 'DEV-RECEPTION', location: 'DEV-NORD', agency: 'DEV-LILLE', contract: 'DEV-CDI', medicalDays: 180 },
    { number: 'DEV-003', status: 'departed' as const, position: 'DEV-AGENT', department: 'DEV-EXPEDITION', location: 'DEV-SUD', agency: 'DEV-LILLE', contract: 'DEV-CDD', medicalDays: -5 },
    { number: 'DEV-004', status: 'on_leave' as const, position: 'DEV-AGENT', department: 'DEV-STOCK', location: 'DEV-SUD', agency: 'DEV-LYON', contract: 'DEV-CDD', medicalDays: 120 },
    { number: 'DEV-005', status: 'active' as const, position: 'DEV-RESP', department: 'DEV-EXPEDITION', location: 'DEV-NORD', agency: 'DEV-LYON', contract: 'DEV-CDI', medicalDays: 240 },
  ]
  const categoryIds = new Map(
    R489_CODES.map((code) => {
      const id = categoryByCode.get(code)
      if (id === undefined) throw new Error(`Missing development R489 category ${code}`)
      return [code, id] as const
    }),
  )

  const demoDocumentKeys = employeesFixture.map(({ number }) => `development-${number.toLowerCase()}-record.pdf`)
  const documentDirectory = join(dataPath, 'documents')
  await mkdir(documentDirectory, { recursive: true })
  const writtenFiles: Array<string> = []

  try {
    for (const fixture of employeesFixture) {
      const storageKey = `development-${fixture.number.toLowerCase()}-record.pdf`
      const path = join(documentDirectory, storageKey)
      await writeFile(path, samplePdf(`Demo employee record for ${fixture.number}`))
      writtenFiles.push(path)
    }

    db.transaction((tx) => {
      const employeeIds = demoEmployees.map((employee) => employee.id)
      const demoDocuments = tx
        .select({ id: documents.id })
        .from(documents)
        .where(inArray(documents.storageKey, demoDocumentKeys))
        .all()
      if (demoDocuments.length > 0) {
        tx.delete(documentLinks)
          .where(inArray(documentLinks.documentId, demoDocuments.map((document) => document.id)))
          .run()
      }
      tx.delete(documents).where(inArray(documents.storageKey, demoDocumentKeys)).run()
      tx.delete(cacesQualifications).where(inArray(cacesQualifications.employeeId, employeeIds)).run()
      tx.delete(medicalVisits).where(inArray(medicalVisits.employeeId, employeeIds)).run()
      tx.delete(trainingRecords).where(inArray(trainingRecords.employeeId, employeeIds)).run()
      tx.delete(drivingAuthorizations).where(inArray(drivingAuthorizations.employeeId, employeeIds)).run()
      tx.delete(drivingRestrictions).where(inArray(drivingRestrictions.employeeId, employeeIds)).run()
      tx.delete(contracts).where(inArray(contracts.employeeId, employeeIds)).run()
      tx.delete(recordHistory)
        .where(and(eq(recordHistory.recordType, 'employee'), inArray(recordHistory.recordId, employeeIds)))
        .run()

      for (const fixture of employeesFixture) {
        const employee = employeeByNumber.get(fixture.number)
        if (!employee) throw new Error(`Missing development employee ${fixture.number}`)
        const positionId = requireId(positionByCode.get(fixture.position), fixture.position)
        const departmentId = requireId(departmentByCode.get(fixture.department), fixture.department)
        const workLocationId = requireId(locationByCode.get(fixture.location), fixture.location)
        const contractTypeId = requireId(contractTypeByCode.get(fixture.contract), fixture.contract)
        requireId(agencyByCode.get(fixture.agency), fixture.agency)

        const hiredOn = dateOffset(-900)
        const terminatedOn = fixture.status === 'departed' ? dateOffset(-10) : null
        tx.update(employees)
          .set({
            status: fixture.status,
            positionId,
            departmentId,
            workLocationId,
            hiredOn,
            terminatedOn,
            updatedAt: new Date(),
          })
          .where(eq(employees.id, employee.id))
          .run()

        const startsOn = dateOffset(-300)
        tx.insert(contracts)
          .values({
            employeeId: employee.id,
            contractTypeId,
            status: fixture.status === 'departed' ? 'completed' : 'active',
            startsOn,
            endsOn: fixture.status === 'departed' ? dateOffset(-10) : fixture.contract === 'DEV-CDD' ? dateOffset(60) : null,
            contractReference: `DEV-CON-${fixture.number.slice(-3)}`,
          })
          .run()

        tx.insert(medicalVisits)
          .values({
            employeeId: employee.id,
            visitType: 'Periodic visit',
            status: 'completed',
            visitedOn: dateOffset(-180),
            validUntil: dateOffset(fixture.medicalDays),
            outcome: 'fit',
          })
          .run()
      }

      const cacesByEmployee: Record<string, Array<{ code: (typeof R489_CODES)[number]; days: number }>> = {
        'DEV-001': R489_CODES.map((code) => ({ code, days: 180 })),
        'DEV-002': [{ code: '1A', days: 20 }, { code: '1B', days: 70 }],
        'DEV-003': [{ code: '1B', days: -5 }],
        'DEV-004': [{ code: '1A', days: 120 }],
        'DEV-005': [{ code: '1A', days: 240 }],
      }

      for (const fixture of employeesFixture) {
        const employee = employeeByNumber.get(fixture.number)
        if (!employee) throw new Error(`Missing development employee ${fixture.number}`)
        for (const qualification of cacesByEmployee[fixture.number] ?? []) {
          const categoryId = categoryIds.get(qualification.code)
          if (categoryId === undefined) throw new Error(`Missing R489 category ${qualification.code}`)
          const validUntil = dateOffset(qualification.days)
          tx.insert(cacesQualifications)
            .values({
              employeeId: employee.id,
              categoryId,
              certificateNumber: `DEV-CACES-${fixture.number}-${qualification.code}`,
              obtainedOn: dateOffset(-365),
              validUntil,
            })
            .run()
          if (fixture.number !== 'DEV-004') {
            tx.insert(trainingRecords)
              .values({
                employeeId: employee.id,
                categoryId,
                completedOn: dateOffset(-60),
                validUntil,
                provider: 'WEMS internal development sample',
              })
              .run()
          }
          tx.insert(drivingAuthorizations)
            .values({ employeeId: employee.id, categoryId, issuedOn: dateOffset(-60), validUntil })
            .run()
        }
      }

      const suspendedEmployee = employeeByNumber.get('DEV-005')
      const expiredEmployee = employeeByNumber.get('DEV-003')
      if (!suspendedEmployee || !expiredEmployee) throw new Error('Missing employees for restriction fixtures')
      tx.insert(drivingRestrictions)
        .values([
          {
            employeeId: suspendedEmployee.id,
            categoryId: null,
            status: 'suspended',
            reason: 'Development sample: temporary all-category suspension',
          },
          {
            employeeId: expiredEmployee.id,
            categoryId: categoryIds.get('1B')!,
            status: 'suspended',
            reason: 'Development sample: category-specific suspension',
          },
        ])
        .run()

      const departedEmployee = employeeByNumber.get('DEV-003')
      if (!departedEmployee) throw new Error('Missing departed development employee')
      tx.insert(recordHistory)
        .values({
          recordType: 'employee',
          recordId: departedEmployee.id,
          eventType: 'status_changed',
          previousStatus: 'active',
          newStatus: 'departed',
          details: 'Development sample status history',
          occurredAt: dateOffset(-10),
        })
        .run()

      for (const fixture of employeesFixture) {
        const employee = employeeByNumber.get(fixture.number)
        if (!employee) throw new Error(`Missing development employee ${fixture.number}`)
        const storageKey = `development-${fixture.number.toLowerCase()}-record.pdf`
        const file = samplePdf(`Demo employee record for ${fixture.number}`)
        const document = tx
          .insert(documents)
          .values({
            originalName: `Sample employee record ${fixture.number}.pdf`,
            storageKey,
            mimeType: 'application/pdf',
            sizeBytes: file.byteLength,
          })
          .returning({ id: documents.id })
          .get()
        tx.insert(documentLinks)
          .values({ documentId: document.id, entityType: 'employee', entityId: employee.id })
          .run()
      }
    })
  } catch (error) {
    await Promise.all(writtenFiles.map((path) => unlink(path).catch(() => undefined)))
    throw error
  }

  await writeFile(markerPath, 'seeded development scenario v1\n', { flag: 'wx' })
}
