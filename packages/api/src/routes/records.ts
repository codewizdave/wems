import { randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { and, asc, eq, isNotNull, isNull, or } from 'drizzle-orm'
import { os } from '@orpc/server'
import {
  cacesQualifications,
  agencies,
  contracts,
  contractTypes,
  alertSettings,
  documents,
  documentLinks,
  drivingAuthorizations,
  drivingRestrictions,
  departments,
  employees,
  medicalVisits,
  positions,
  r489Categories,
  recordHistory,
  trainingRecords,
  workLocations,
  type AppDatabase,
} from '@electron-template/db'
import { z } from 'zod'

const id = z.number().int().positive()
const date = z.iso.date()
const nullableText = z.string().trim().optional()

function day(value: string) {
  return new Date(`${value}T00:00:00.000Z`)
}

function requireUpdated<T>(rows: Array<T>) {
  const updated = rows.at(0)
  if (!updated) throw new Error('Record not found or archived')
  return updated
}

const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024
const ALLOWED_DOCUMENT_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
const archiveType = z.enum(['employee', 'contract', 'caces', 'medicalVisit', 'training', 'authorization', 'document', 'contractType', 'position', 'department', 'workLocation', 'agency'])
type ArchiveType = z.infer<typeof archiveType>

function historyType(type: ArchiveType) {
  switch (type) {
    case 'caces': return 'caces_qualification'
    case 'medicalVisit': return 'medical_visit'
    case 'training': return 'training_record'
    case 'authorization': return 'driving_authorization'
    case 'contractType': return 'contractType'
    case 'position': return 'position'
    case 'department': return 'department'
    case 'workLocation': return 'workLocation'
    case 'agency': return 'agency'
    default: return type
  }
}

export function createRecordsRoutes(db: AppDatabase, documentDirectory?: string, manualBackup?: () => Promise<{ created: boolean; location: string }>) {
  const createManualBackup = os.handler(async () => {
    if (!manualBackup) throw new Error('Local backups are not configured')
    const result = await manualBackup()
    return { ...result, createdAt: new Date() }
  })
  const getAlertSettings = os.handler(() => db.select().from(alertSettings).where(eq(alertSettings.id, 1)).get() ?? db.insert(alertSettings).values({ id: 1 }).returning().get())
  const updateAlertSettings = os.input(z.object({ yellowDays: z.number().int().min(1).max(365), orangeDays: z.number().int().min(1).max(365), redDays: z.number().int().min(1).max(365) }).refine((value) => value.yellowDays > value.orangeDays && value.orangeDays > value.redDays, 'Alert thresholds must be ordered from yellow to red')).handler(({ input }) => {
    const now = new Date()
    return db.insert(alertSettings).values({ id: 1, ...input, updatedAt: now }).onConflictDoUpdate({ target: alertSettings.id, set: { ...input, updatedAt: now } }).returning().get()
  })
  const listCaces = os.handler(() => db.select({ id: cacesQualifications.id, employeeId: cacesQualifications.employeeId, categoryId: cacesQualifications.categoryId, certificateNumber: cacesQualifications.certificateNumber, obtainedOn: cacesQualifications.obtainedOn, validUntil: cacesQualifications.validUntil, notes: cacesQualifications.notes, createdAt: cacesQualifications.createdAt, updatedAt: cacesQualifications.updatedAt, archivedAt: cacesQualifications.archivedAt, employeeFirstName: employees.firstName, employeeLastName: employees.lastName, category: r489Categories.label }).from(cacesQualifications).innerJoin(employees, eq(cacesQualifications.employeeId, employees.id)).innerJoin(r489Categories, eq(cacesQualifications.categoryId, r489Categories.id)).where(isNull(cacesQualifications.archivedAt)).orderBy(asc(employees.lastName), asc(r489Categories.code)).all())
  const createCaces = os.input(z.object({ employeeId: id, categoryId: id, certificateNumber: nullableText, obtainedOn: date.optional(), validUntil: date, notes: nullableText })).handler(({ input }) => db.insert(cacesQualifications).values({ ...input, certificateNumber: input.certificateNumber || null, notes: input.notes || null, obtainedOn: input.obtainedOn ? day(input.obtainedOn) : null, validUntil: day(input.validUntil) }).returning().get())
  const updateCaces = os.input(z.object({ id, employeeId: id, categoryId: id, certificateNumber: nullableText, obtainedOn: date.optional(), validUntil: date, notes: nullableText })).handler(({ input }) => requireUpdated(db.update(cacesQualifications).set({ employeeId: input.employeeId, categoryId: input.categoryId, certificateNumber: input.certificateNumber || null, obtainedOn: input.obtainedOn ? day(input.obtainedOn) : null, validUntil: day(input.validUntil), notes: input.notes || null, updatedAt: new Date() }).where(and(eq(cacesQualifications.id, input.id), isNull(cacesQualifications.archivedAt))).returning().all()))

  const listMedicalVisits = os.handler(() => db.select({ id: medicalVisits.id, employeeId: medicalVisits.employeeId, visitType: medicalVisits.visitType, status: medicalVisits.status, visitedOn: medicalVisits.visitedOn, validUntil: medicalVisits.validUntil, outcome: medicalVisits.outcome, notes: medicalVisits.notes, createdAt: medicalVisits.createdAt, updatedAt: medicalVisits.updatedAt, archivedAt: medicalVisits.archivedAt, employeeFirstName: employees.firstName, employeeLastName: employees.lastName }).from(medicalVisits).innerJoin(employees, eq(medicalVisits.employeeId, employees.id)).where(isNull(medicalVisits.archivedAt)).orderBy(asc(employees.lastName), asc(medicalVisits.validUntil)).all())
  const createMedicalVisit = os.input(z.object({ employeeId: id, visitType: z.string().trim().min(1), status: z.enum(['scheduled', 'completed', 'cancelled']).default('completed'), visitedOn: date.optional(), validUntil: date, outcome: nullableText, notes: nullableText })).handler(({ input }) => db.insert(medicalVisits).values({ ...input, visitedOn: input.visitedOn ? day(input.visitedOn) : null, validUntil: day(input.validUntil), outcome: input.outcome || null, notes: input.notes || null }).returning().get())
  const updateMedicalVisit = os.input(z.object({ id, employeeId: id, visitType: z.string().trim().min(1), visitedOn: date.optional(), validUntil: date, outcome: nullableText, notes: nullableText })).handler(({ input }) => requireUpdated(db.update(medicalVisits).set({ employeeId: input.employeeId, visitType: input.visitType, visitedOn: input.visitedOn ? day(input.visitedOn) : null, validUntil: day(input.validUntil), outcome: input.outcome || null, notes: input.notes || null, updatedAt: new Date() }).where(and(eq(medicalVisits.id, input.id), isNull(medicalVisits.archivedAt))).returning().all()))

  const listTrainings = os.handler(() => db.select({ id: trainingRecords.id, employeeId: trainingRecords.employeeId, categoryId: trainingRecords.categoryId, completedOn: trainingRecords.completedOn, validUntil: trainingRecords.validUntil, provider: trainingRecords.provider, createdAt: trainingRecords.createdAt, updatedAt: trainingRecords.updatedAt, archivedAt: trainingRecords.archivedAt, employeeFirstName: employees.firstName, employeeLastName: employees.lastName, category: r489Categories.label }).from(trainingRecords).innerJoin(employees, eq(trainingRecords.employeeId, employees.id)).innerJoin(r489Categories, eq(trainingRecords.categoryId, r489Categories.id)).where(isNull(trainingRecords.archivedAt)).orderBy(asc(employees.lastName), asc(r489Categories.code)).all())
  const createTraining = os.input(z.object({ employeeId: id, categoryId: id, completedOn: date.optional(), validUntil: date, provider: nullableText })).handler(({ input }) => db.insert(trainingRecords).values({ ...input, completedOn: input.completedOn ? day(input.completedOn) : null, validUntil: day(input.validUntil), provider: input.provider || null }).returning().get())
  const updateTraining = os.input(z.object({ id, employeeId: id, categoryId: id, completedOn: date.optional(), validUntil: date, provider: nullableText })).handler(({ input }) => requireUpdated(db.update(trainingRecords).set({ employeeId: input.employeeId, categoryId: input.categoryId, completedOn: input.completedOn ? day(input.completedOn) : null, validUntil: day(input.validUntil), provider: input.provider || null, updatedAt: new Date() }).where(and(eq(trainingRecords.id, input.id), isNull(trainingRecords.archivedAt))).returning().all()))

  const listAuthorizations = os.handler(() => db.select({ id: drivingAuthorizations.id, employeeId: drivingAuthorizations.employeeId, categoryId: drivingAuthorizations.categoryId, issuedOn: drivingAuthorizations.issuedOn, validUntil: drivingAuthorizations.validUntil, createdAt: drivingAuthorizations.createdAt, updatedAt: drivingAuthorizations.updatedAt, archivedAt: drivingAuthorizations.archivedAt, employeeFirstName: employees.firstName, employeeLastName: employees.lastName, category: r489Categories.label }).from(drivingAuthorizations).innerJoin(employees, eq(drivingAuthorizations.employeeId, employees.id)).innerJoin(r489Categories, eq(drivingAuthorizations.categoryId, r489Categories.id)).where(isNull(drivingAuthorizations.archivedAt)).orderBy(asc(employees.lastName), asc(r489Categories.code)).all())
  const updateAuthorization = os.input(z.object({ id, employeeId: id, categoryId: id, issuedOn: date.optional(), validUntil: date })).handler(({ input }) => requireUpdated(db.update(drivingAuthorizations).set({ employeeId: input.employeeId, categoryId: input.categoryId, issuedOn: input.issuedOn ? day(input.issuedOn) : null, validUntil: day(input.validUntil), updatedAt: new Date() }).where(and(eq(drivingAuthorizations.id, input.id), isNull(drivingAuthorizations.archivedAt))).returning().all()))
  const listDocuments = os.handler(() => db.select({ id: documents.id, originalName: documents.originalName, storageKey: documents.storageKey, mimeType: documents.mimeType, sizeBytes: documents.sizeBytes, uploadedAt: documents.uploadedAt, archivedAt: documents.archivedAt, employeeId: employees.id, employeeFirstName: employees.firstName, employeeLastName: employees.lastName }).from(documents).leftJoin(documentLinks, and(eq(documents.id, documentLinks.documentId), eq(documentLinks.entityType, 'employee'))).leftJoin(employees, eq(documentLinks.entityId, employees.id)).where(isNull(documents.archivedAt)).orderBy(asc(documents.originalName)).all())
  const createDocument = os.input(z.object({ employeeId: id, originalName: z.string().trim().min(1).max(255), mimeType: z.string(), contentBase64: z.string().min(1).max(Math.ceil(MAX_DOCUMENT_BYTES / 3) * 4) })).handler(async ({ input }) => {
    if (!documentDirectory) throw new Error('Document storage is not configured')
    if (!ALLOWED_DOCUMENT_TYPES.has(input.mimeType)) throw new Error('Unsupported document type')
    if (!db.select({ id: employees.id }).from(employees).where(and(eq(employees.id, input.employeeId), isNull(employees.archivedAt))).get()) throw new Error('Employee not found')
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(input.contentBase64) || input.contentBase64.length > Math.ceil(MAX_DOCUMENT_BYTES / 3) * 4) throw new Error('Invalid document payload')
    const bytes = Buffer.from(input.contentBase64, 'base64')
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_DOCUMENT_BYTES) throw new Error('Document must be 25 MB or smaller')
    const storageKey = randomUUID()
    await mkdir(documentDirectory, { recursive: true })
    await writeFile(join(documentDirectory, storageKey), bytes, { flag: 'wx' })
    try {
      return db.transaction((tx) => {
        const doc = tx.insert(documents).values({ originalName: basename(input.originalName), storageKey, mimeType: input.mimeType, sizeBytes: bytes.byteLength }).returning().get()
        tx.insert(documentLinks).values({ documentId: doc.id, entityType: 'employee', entityId: input.employeeId }).run()
        return doc
      })
    } catch (error) {
      await unlink(join(documentDirectory, storageKey)).catch(() => undefined)
      throw error
    }
  })
  const updateDocument = os.input(z.object({ id, employeeId: id, originalName: z.string().trim().min(1).max(255) })).handler(({ input }) => db.transaction((tx) => {
    const employee = tx.select({ id: employees.id }).from(employees).where(and(eq(employees.id, input.employeeId), isNull(employees.archivedAt))).get()
    if (!employee) throw new Error('Employee not found')
    const updated = requireUpdated(tx.update(documents).set({ originalName: basename(input.originalName) }).where(and(eq(documents.id, input.id), isNull(documents.archivedAt))).returning().all())
    tx.delete(documentLinks).where(and(eq(documentLinks.documentId, input.id), eq(documentLinks.entityType, 'employee'))).run()
    tx.insert(documentLinks).values({ documentId: input.id, entityType: 'employee', entityId: input.employeeId }).run()
    return updated
  }))
  const downloadDocument = os.input(z.object({ id })).handler(async ({ input }) => {
    if (!documentDirectory) throw new Error('Document storage is not configured')
    const document = db.select().from(documents).where(eq(documents.id, input.id)).get()
    if (!document || document.archivedAt) throw new Error('Document not found')
    const content = await readFile(join(documentDirectory, document.storageKey))
    return { originalName: document.originalName, mimeType: document.mimeType, contentBase64: content.toString('base64') }
  })
  const exportAllData = os.handler(async () => {
    const records = {
      employees: db.select().from(employees).all(),
      contracts: db.select().from(contracts).all(),
      contractTypes: db.select().from(contractTypes).all(),
      positions: db.select().from(positions).all(),
      departments: db.select().from(departments).all(),
      workLocations: db.select().from(workLocations).all(),
      agencies: db.select().from(agencies).all(),
      r489Categories: db.select().from(r489Categories).all(),
      cacesQualifications: db.select().from(cacesQualifications).all(),
      medicalVisits: db.select().from(medicalVisits).all(),
      trainingRecords: db.select().from(trainingRecords).all(),
      drivingAuthorizations: db.select().from(drivingAuthorizations).all(),
      drivingRestrictions: db.select().from(drivingRestrictions).all(),
      documents: db.select().from(documents).all(),
      documentLinks: db.select().from(documentLinks).all(),
      recordHistory: db.select().from(recordHistory).all(),
      alertSettings: db.select().from(alertSettings).all(),
    }
    const files = documentDirectory ? await Promise.all(records.documents.map(async (document) => ({ originalName: document.originalName, mimeType: document.mimeType, contentBase64: (await readFile(join(documentDirectory, document.storageKey))).toString('base64') }))) : []
    return { exportedAt: new Date().toISOString(), records, files }
  })
  const createAuthorization = os.input(z.object({ employeeId: id, categoryId: id, issuedOn: date.optional(), validUntil: date })).handler(({ input }) => db.insert(drivingAuthorizations).values({ ...input, issuedOn: input.issuedOn ? day(input.issuedOn) : null, validUntil: day(input.validUntil) }).returning().get())

  const suspendDriving = os.input(z.object({ employeeId: id, categoryId: id.nullable().optional(), reason: z.string().trim().min(1) })).handler(({ input }) => db.insert(drivingRestrictions).values({ employeeId: input.employeeId, categoryId: input.categoryId ?? null, reason: input.reason }).returning().get())
  const listRestrictions = os.handler(() => db.select({ id: drivingRestrictions.id, employeeId: drivingRestrictions.employeeId, categoryId: drivingRestrictions.categoryId, status: drivingRestrictions.status, reason: drivingRestrictions.reason, suspendedAt: drivingRestrictions.suspendedAt, reinstatedAt: drivingRestrictions.reinstatedAt, createdAt: drivingRestrictions.createdAt, updatedAt: drivingRestrictions.updatedAt, archivedAt: drivingRestrictions.archivedAt, employeeFirstName: employees.firstName, employeeLastName: employees.lastName, category: r489Categories.label }).from(drivingRestrictions).innerJoin(employees, eq(drivingRestrictions.employeeId, employees.id)).leftJoin(r489Categories, eq(drivingRestrictions.categoryId, r489Categories.id)).where(eq(drivingRestrictions.status, 'suspended')).orderBy(asc(employees.lastName)).all())
  const listDrivingEligibility = os.handler(() => {
    const employeeRows = db.select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName, status: employees.status }).from(employees).where(isNull(employees.archivedAt)).all()
    const categoryRows = db.select().from(r489Categories).where(and(isNull(r489Categories.archivedAt), eq(r489Categories.isActive, true))).orderBy(asc(r489Categories.code)).all()
    const today = new Date()
    today.setUTCHours(0, 0, 0, 0)
    return employeeRows.flatMap((employee) => categoryRows.map((category) => {
      const qualification = db.select().from(cacesQualifications).where(and(eq(cacesQualifications.employeeId, employee.id), eq(cacesQualifications.categoryId, category.id), isNull(cacesQualifications.archivedAt))).orderBy(asc(cacesQualifications.validUntil)).all().at(-1)
      const training = db.select().from(trainingRecords).where(and(eq(trainingRecords.employeeId, employee.id), eq(trainingRecords.categoryId, category.id), isNull(trainingRecords.archivedAt))).orderBy(asc(trainingRecords.validUntil)).all().at(-1)
      const medical = db.select().from(medicalVisits).where(and(eq(medicalVisits.employeeId, employee.id), eq(medicalVisits.status, 'completed'), isNull(medicalVisits.archivedAt))).orderBy(asc(medicalVisits.validUntil)).all().at(-1)
      const authorization = db.select().from(drivingAuthorizations).where(and(eq(drivingAuthorizations.employeeId, employee.id), eq(drivingAuthorizations.categoryId, category.id), isNull(drivingAuthorizations.archivedAt))).orderBy(asc(drivingAuthorizations.validUntil)).all().at(-1)
      const restrictions = db.select({ id: drivingRestrictions.id }).from(drivingRestrictions).where(and(eq(drivingRestrictions.employeeId, employee.id), eq(drivingRestrictions.status, 'suspended'), isNull(drivingRestrictions.archivedAt), or(eq(drivingRestrictions.categoryId, category.id), isNull(drivingRestrictions.categoryId)))).all()
      const requirements = [
        { name: 'CACES certificate', validUntil: qualification?.validUntil },
        { name: 'Online training', validUntil: training?.validUntil },
        { name: 'Medical fitness', validUntil: medical?.validUntil },
        { name: 'Employer authorization', validUntil: authorization?.validUntil },
      ]
      const missing = requirements.filter((requirement) => !requirement.validUntil || requirement.validUntil < today).map((requirement) => requirement.name)
      if (employee.status !== 'active') missing.push(`Employee status: ${employee.status}`)
      if (restrictions.length) missing.push('Driving suspended')
      return { employeeId: employee.id, employee: `${employee.firstName} ${employee.lastName}`, categoryId: category.id, category: category.label, eligible: missing.length === 0, missing }
    }))
  })
  const reinstateDriving = os.input(z.object({ id })).handler(({ input }) => {
    const [updated] = db.update(drivingRestrictions).set({ status: 'reinstated', reinstatedAt: new Date(), updatedAt: new Date() }).where(and(eq(drivingRestrictions.id, input.id), eq(drivingRestrictions.status, 'suspended'))).returning().all()
    if (updated) db.insert(recordHistory).values({ recordType: 'driving_restriction', recordId: updated.id, previousStatus: 'suspended', newStatus: 'reinstated', eventType: 'status_changed', details: 'Driving suspension manually lifted' }).run()
    return updated ?? null
  })

  const archiveRecord = os.input(z.object({ type: archiveType, id })).handler(({ input }) => {
    const now = new Date()
    let updated = false
    if (input.type === 'employee') updated = db.update(employees).set({ archivedAt: now, updatedAt: now }).where(eq(employees.id, input.id)).run().changes > 0
    else if (input.type === 'contract') updated = db.update(contracts).set({ archivedAt: now, updatedAt: now }).where(eq(contracts.id, input.id)).run().changes > 0
    else if (input.type === 'caces') updated = db.update(cacesQualifications).set({ archivedAt: now, updatedAt: now }).where(eq(cacesQualifications.id, input.id)).run().changes > 0
    else if (input.type === 'medicalVisit') updated = db.update(medicalVisits).set({ archivedAt: now, updatedAt: now }).where(eq(medicalVisits.id, input.id)).run().changes > 0
    else if (input.type === 'training') updated = db.update(trainingRecords).set({ archivedAt: now, updatedAt: now }).where(eq(trainingRecords.id, input.id)).run().changes > 0
    else if (input.type === 'authorization') updated = db.update(drivingAuthorizations).set({ archivedAt: now, updatedAt: now }).where(eq(drivingAuthorizations.id, input.id)).run().changes > 0
    else if (input.type === 'contractType') updated = db.update(contractTypes).set({ isActive: false, archivedAt: now, updatedAt: now }).where(eq(contractTypes.id, input.id)).run().changes > 0
    else if (input.type === 'position') updated = db.update(positions).set({ isActive: false, archivedAt: now, updatedAt: now }).where(eq(positions.id, input.id)).run().changes > 0
    else if (input.type === 'department') updated = db.update(departments).set({ isActive: false, archivedAt: now, updatedAt: now }).where(eq(departments.id, input.id)).run().changes > 0
    else if (input.type === 'workLocation') updated = db.update(workLocations).set({ isActive: false, archivedAt: now, updatedAt: now }).where(eq(workLocations.id, input.id)).run().changes > 0
    else if (input.type === 'agency') updated = db.update(agencies).set({ isActive: false, archivedAt: now, updatedAt: now }).where(eq(agencies.id, input.id)).run().changes > 0
    else updated = db.update(documents).set({ archivedAt: now }).where(eq(documents.id, input.id)).run().changes > 0
    if (updated) db.insert(recordHistory).values({ recordType: historyType(input.type), recordId: input.id, eventType: 'archived', details: 'Archived from the application' }).run()
    return updated ? { type: input.type, id: input.id, archivedAt: now } : null
  })

  const listArchives = os.handler(() => ({
    employees: db.select({ id: employees.id, label: employees.firstName, detail: employees.lastName, archivedAt: employees.archivedAt }).from(employees).where(isNotNull(employees.archivedAt)).all(),
    contracts: db.select({ id: contracts.id, employeeId: employees.id, employeeLastName: employees.lastName, label: employees.firstName, detail: contractTypes.name, archivedAt: contracts.archivedAt }).from(contracts).innerJoin(employees, eq(contracts.employeeId, employees.id)).innerJoin(contractTypes, eq(contracts.contractTypeId, contractTypes.id)).where(isNotNull(contracts.archivedAt)).all(),
    caces: db.select({ id: cacesQualifications.id, employeeId: employees.id, employeeLastName: employees.lastName, label: employees.firstName, detail: r489Categories.label, archivedAt: cacesQualifications.archivedAt }).from(cacesQualifications).innerJoin(employees, eq(cacesQualifications.employeeId, employees.id)).innerJoin(r489Categories, eq(cacesQualifications.categoryId, r489Categories.id)).where(isNotNull(cacesQualifications.archivedAt)).all(),
    medicalVisits: db.select({ id: medicalVisits.id, employeeId: employees.id, employeeLastName: employees.lastName, label: employees.firstName, detail: medicalVisits.visitType, archivedAt: medicalVisits.archivedAt }).from(medicalVisits).innerJoin(employees, eq(medicalVisits.employeeId, employees.id)).where(isNotNull(medicalVisits.archivedAt)).all(),
    trainings: db.select({ id: trainingRecords.id, employeeId: employees.id, employeeLastName: employees.lastName, label: employees.firstName, detail: r489Categories.label, archivedAt: trainingRecords.archivedAt }).from(trainingRecords).innerJoin(employees, eq(trainingRecords.employeeId, employees.id)).innerJoin(r489Categories, eq(trainingRecords.categoryId, r489Categories.id)).where(isNotNull(trainingRecords.archivedAt)).all(),
    authorizations: db.select({ id: drivingAuthorizations.id, employeeId: employees.id, employeeLastName: employees.lastName, label: employees.firstName, detail: r489Categories.label, archivedAt: drivingAuthorizations.archivedAt }).from(drivingAuthorizations).innerJoin(employees, eq(drivingAuthorizations.employeeId, employees.id)).innerJoin(r489Categories, eq(drivingAuthorizations.categoryId, r489Categories.id)).where(isNotNull(drivingAuthorizations.archivedAt)).all(),
    documents: db.select({ id: documents.id, label: documents.originalName, detail: documents.mimeType, archivedAt: documents.archivedAt }).from(documents).where(isNotNull(documents.archivedAt)).all(),
    contractTypes: db.select({ id: contractTypes.id, label: contractTypes.name, detail: contractTypes.code, archivedAt: contractTypes.archivedAt }).from(contractTypes).where(isNotNull(contractTypes.archivedAt)).all(),
    positions: db.select({ id: positions.id, label: positions.name, detail: positions.code, archivedAt: positions.archivedAt }).from(positions).where(isNotNull(positions.archivedAt)).all(),
    departments: db.select({ id: departments.id, label: departments.name, detail: departments.code, archivedAt: departments.archivedAt }).from(departments).where(isNotNull(departments.archivedAt)).all(),
    workLocations: db.select({ id: workLocations.id, label: workLocations.name, detail: workLocations.code, archivedAt: workLocations.archivedAt }).from(workLocations).where(isNotNull(workLocations.archivedAt)).all(),
    agencies: db.select({ id: agencies.id, label: agencies.name, detail: agencies.code, archivedAt: agencies.archivedAt }).from(agencies).where(isNotNull(agencies.archivedAt)).all(),
  }))

  const restoreRecord = os.input(z.object({ type: archiveType, id })).handler(({ input }) => {
    const now = new Date()
    let restored = false
    if (input.type === 'employee') restored = db.update(employees).set({ archivedAt: null, updatedAt: now }).where(eq(employees.id, input.id)).run().changes > 0
    else if (input.type === 'contract') restored = db.update(contracts).set({ archivedAt: null, updatedAt: now }).where(eq(contracts.id, input.id)).run().changes > 0
    else if (input.type === 'caces') restored = db.update(cacesQualifications).set({ archivedAt: null, updatedAt: now }).where(eq(cacesQualifications.id, input.id)).run().changes > 0
    else if (input.type === 'medicalVisit') restored = db.update(medicalVisits).set({ archivedAt: null, updatedAt: now }).where(eq(medicalVisits.id, input.id)).run().changes > 0
    else if (input.type === 'training') restored = db.update(trainingRecords).set({ archivedAt: null, updatedAt: now }).where(eq(trainingRecords.id, input.id)).run().changes > 0
    else if (input.type === 'authorization') restored = db.update(drivingAuthorizations).set({ archivedAt: null, updatedAt: now }).where(eq(drivingAuthorizations.id, input.id)).run().changes > 0
    else if (input.type === 'contractType') restored = db.update(contractTypes).set({ isActive: true, archivedAt: null, updatedAt: now }).where(eq(contractTypes.id, input.id)).run().changes > 0
    else if (input.type === 'position') restored = db.update(positions).set({ isActive: true, archivedAt: null, updatedAt: now }).where(eq(positions.id, input.id)).run().changes > 0
    else if (input.type === 'department') restored = db.update(departments).set({ isActive: true, archivedAt: null, updatedAt: now }).where(eq(departments.id, input.id)).run().changes > 0
    else if (input.type === 'workLocation') restored = db.update(workLocations).set({ isActive: true, archivedAt: null, updatedAt: now }).where(eq(workLocations.id, input.id)).run().changes > 0
    else if (input.type === 'agency') restored = db.update(agencies).set({ isActive: true, archivedAt: null, updatedAt: now }).where(eq(agencies.id, input.id)).run().changes > 0
    else restored = db.update(documents).set({ archivedAt: null }).where(eq(documents.id, input.id)).run().changes > 0
    if (restored) db.insert(recordHistory).values({ recordType: historyType(input.type), recordId: input.id, eventType: 'restored', details: 'Restored from archives' }).run()
    return restored ? { type: input.type, id: input.id, archivedAt: null } : null
  })

  const permanentlyDeleteRecord = os.input(z.object({ type: archiveType, id })).handler(async ({ input }) => {
    if (input.type === 'employee') {
      const linkedDocument = db.select({ id: documentLinks.id }).from(documentLinks).where(and(eq(documentLinks.entityType, 'employee'), eq(documentLinks.entityId, input.id))).get()
      if (linkedDocument) throw new Error('Delete or reassign this employee’s documents before permanently deleting the employee')
      return db.transaction((tx) => {
        tx.delete(drivingRestrictions).where(eq(drivingRestrictions.employeeId, input.id)).run()
        const deleted = tx.delete(employees).where(eq(employees.id, input.id)).run()
        if (deleted.changes) tx.insert(recordHistory).values({ recordType: 'employee', recordId: input.id, eventType: 'permanently_deleted', details: 'Permanently deleted after explicit confirmation' }).run()
        return deleted.changes > 0
      })
    }
    const tables = { employee: employees, contract: contracts, caces: cacesQualifications, medicalVisit: medicalVisits, training: trainingRecords, authorization: drivingAuthorizations, document: documents, contractType: contractTypes, position: positions, department: departments, workLocation: workLocations, agency: agencies }
    const file = input.type === 'document' ? db.select({ storageKey: documents.storageKey }).from(documents).where(eq(documents.id, input.id)).get() : undefined
    let fileContents: Buffer | undefined
    let fileWasRemoved = false
    if (file && documentDirectory) {
      try {
        fileContents = await readFile(join(documentDirectory, file.storageKey))
      } catch (error) {
        if (!(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')) throw error
      }
      if (fileContents) {
        try {
          await unlink(join(documentDirectory, file.storageKey))
          fileWasRemoved = true
        } catch (error) {
          if (!(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')) throw error
        }
      }
    }
    try {
      return db.transaction((tx) => {
        const deleted = tx.delete(tables[input.type]).where(eq(tables[input.type].id, input.id)).run()
        if (deleted.changes) tx.insert(recordHistory).values({ recordType: historyType(input.type), recordId: input.id, eventType: 'permanently_deleted', details: 'Permanently deleted after explicit confirmation' }).run()
        return deleted.changes > 0
      })
    } catch (error) {
      if (fileWasRemoved && file && documentDirectory && fileContents) {
        try {
          await writeFile(join(documentDirectory, file.storageKey), fileContents, { flag: 'wx' })
        } catch (restoreError) {
          throw new AggregateError([error, restoreError], 'Document deletion failed and its file could not be restored')
        }
      }
      throw error
    }
  })

  return { createManualBackup, getAlertSettings, updateAlertSettings, listCaces, createCaces, updateCaces, listMedicalVisits, createMedicalVisit, updateMedicalVisit, listTrainings, createTraining, updateTraining, listAuthorizations, createAuthorization, updateAuthorization, listDocuments, createDocument, updateDocument, downloadDocument, exportAllData, listRestrictions, listDrivingEligibility, suspendDriving, reinstateDriving, archiveRecord, listArchives, restoreRecord, permanentlyDeleteRecord }
}
