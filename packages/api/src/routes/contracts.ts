import { and, asc, desc, eq, isNull } from "drizzle-orm"
import { os } from "@orpc/server"
import {
  agencies,
  contractTypes,
  contracts,
  employees,
  recordHistory,
  type AppDatabase,
} from "@electron-template/db"
import { z } from "zod"

const dateOnly = z.iso.date()
const agencyIdInput = z.number().int().positive().nullable().optional()

function parseDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`)
}

function addUtcDay(date: Date) {
  return new Date(date.getTime() + 24 * 60 * 60 * 1000)
}

function statusFromDates(
  storedStatus:
    | "draft"
    | "scheduled"
    | "active"
    | "completed"
    | "terminated_early",
  startsOn: Date,
  endsOn: Date | null
): "draft" | "scheduled" | "active" | "completed" | "terminated_early" {
  if (storedStatus === "draft" || storedStatus === "terminated_early") {
    return storedStatus
  }

  const today = new Date().toISOString().slice(0, 10)
  if (endsOn && endsOn.toISOString().slice(0, 10) < today) return "completed"
  if (startsOn.toISOString().slice(0, 10) > today) return "scheduled"
  return "active"
}

export function createContractsRoutes(db: AppDatabase) {
  function validateAgency(agencyId: number | null, endsOn: string | undefined, previousAgencyId?: number | null) {
    if (agencyId === null) return
    if (!endsOn) throw new Error("An end date is required for agency assignments")
    const agency = db.select({ archivedAt: agencies.archivedAt })
      .from(agencies).where(eq(agencies.id, agencyId)).get()
    if (!agency || (agency.archivedAt && agencyId !== previousAgencyId)) {
      throw new Error("Select an active staffing agency")
    }
  }
  const listContractTypes = os.handler(() =>
    db.select().from(contractTypes).where(isNull(contractTypes.archivedAt)).orderBy(asc(contractTypes.name)).all()
  )

  const createContractType = os
    .input(
      z.object({
        name: z.string().trim().min(1).max(100),
        code: z.string().trim().min(1).max(32).optional(),
        isFixedTerm: z.boolean().default(false),
      })
    )
    .handler(({ input }) => {
      const [contractType] = db
        .insert(contractTypes)
        .values({
          name: input.name,
          code: input.code ?? input.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toUpperCase(),
          isFixedTerm: input.isFixedTerm,
        })
        .returning()
        .all()
      if (!contractType) throw new Error("Failed to create contract type")
      return contractType
    })

  const listContracts = os.handler(() =>
    db.transaction((tx) => {
      const rows = tx
        .select({
          id: contracts.id,
          employeeId: contracts.employeeId,
          employeeFirstName: employees.firstName,
          employeeLastName: employees.lastName,
          employeeArchivedAt: employees.archivedAt,
          contractTypeId: contracts.contractTypeId,
          contractTypeName: contractTypes.name,
          agencyId: contracts.agencyId,
          agencyName: agencies.name,
          agencyArchivedAt: agencies.archivedAt,
          status: contracts.status,
          startsOn: contracts.startsOn,
          endsOn: contracts.endsOn,
          terminatedOn: contracts.terminatedOn,
          contractReference: contracts.contractReference,
          notes: contracts.notes,
          createdAt: contracts.createdAt,
        })
        .from(contracts)
        .innerJoin(employees, eq(contracts.employeeId, employees.id))
        .innerJoin(
          contractTypes,
          eq(contracts.contractTypeId, contractTypes.id)
        )
        .leftJoin(agencies, eq(contracts.agencyId, agencies.id))
        .where(isNull(contracts.archivedAt))
        .orderBy(
          desc(contracts.startsOn),
          asc(employees.lastName),
          asc(employees.firstName)
        )
        .all()

      const today = new Date().toISOString().slice(0, 10)
      return rows.map((row) => {
        let currentStatus = row.status
        const transitions: Array<{
          previousStatus: "scheduled" | "active"
          newStatus: "active" | "completed"
          occurredAt: Date
        }> = []

        if (
          currentStatus === "scheduled" &&
          row.startsOn.toISOString().slice(0, 10) <= today
        ) {
          transitions.push({
            previousStatus: "scheduled",
            newStatus: "active",
            occurredAt: row.startsOn,
          })
          currentStatus = "active"
        }

        if (
          currentStatus === "active" &&
          row.endsOn &&
          row.endsOn.toISOString().slice(0, 10) < today
        ) {
          transitions.push({
            previousStatus: "active",
            newStatus: "completed",
            occurredAt: addUtcDay(row.endsOn),
          })
          currentStatus = "completed"
        }

        if (transitions.length > 0) {
          tx.update(contracts)
            .set({ status: currentStatus })
            .where(eq(contracts.id, row.id))
            .run()
          tx.insert(recordHistory)
            .values(
              transitions.map((transition) => ({
                recordType: "contract" as const,
                recordId: row.id,
                previousStatus: transition.previousStatus,
                newStatus: transition.newStatus,
                occurredAt: transition.occurredAt,
              }))
            )
            .run()
        }

        return { ...row, status: currentStatus }
      })
    })
  )

  const listContractStatusHistory = os
    .input(z.object({ id: z.number().int().positive() }))
    .handler(({ input }) =>
      db
        .select({
          id: recordHistory.id,
          eventType: recordHistory.eventType,
          previousStatus: recordHistory.previousStatus,
          newStatus: recordHistory.newStatus,
          occurredAt: recordHistory.occurredAt,
        })
        .from(recordHistory)
        .where(
          and(
            eq(recordHistory.recordType, "contract"),
            eq(recordHistory.recordId, input.id)
          )
        )
        .orderBy(desc(recordHistory.occurredAt))
        .all()
    )

  const createContract = os
    .input(
      z
        .object({
          employeeId: z.number().int().positive(),
          contractTypeId: z.number().int().positive(),
          agencyId: agencyIdInput,
          startsOn: dateOnly,
          endsOn: dateOnly.optional(),
          contractReference: z.string().trim().max(100).optional(),
          notes: z.string().trim().max(2000).optional(),
          saveAsDraft: z.boolean().default(false),
        })
        .superRefine((input, ctx) => {
          if (input.endsOn && input.endsOn < input.startsOn) {
            ctx.addIssue({
              code: "custom",
              path: ["endsOn"],
              message: "End date must be on or after the start date",
            })
          }
        })
    )
    .handler(({ input }) => {
      const agencyId = input.agencyId ?? null
      validateAgency(agencyId, input.endsOn)
      const contractType = db
        .select({ isFixedTerm: contractTypes.isFixedTerm })
        .from(contractTypes)
        .where(eq(contractTypes.id, input.contractTypeId))
        .get()
      if (!contractType) throw new Error("Contract type not found")
      if (contractType.isFixedTerm && !input.endsOn) {
        throw new Error("An end date is required for fixed-term contracts")
      }

      const startsOn = parseDate(input.startsOn)
      const endsOn = input.endsOn ? parseDate(input.endsOn) : null
      const status = input.saveAsDraft
        ? "draft"
        : statusFromDates("active", startsOn, endsOn)
      const [contract] = db
        .insert(contracts)
        .values({
          employeeId: input.employeeId,
          contractTypeId: input.contractTypeId,
          agencyId,
          status,
          startsOn,
          endsOn,
          contractReference: input.contractReference || null,
          notes: input.notes || null,
        })
        .returning()
        .all()
      if (!contract) throw new Error("Failed to create contract")
      return contract
    })

  const updateContract = os
    .input(
      z
        .object({
          id: z.number().int().positive(),
          employeeId: z.number().int().positive(),
          contractTypeId: z.number().int().positive(),
          agencyId: agencyIdInput,
          startsOn: dateOnly,
          endsOn: dateOnly.optional(),
          contractReference: z.string().trim().max(100).optional(),
          notes: z.string().trim().max(2000).optional(),
        })
        .superRefine((input, ctx) => {
          if (input.endsOn && input.endsOn < input.startsOn) {
            ctx.addIssue({
              code: "custom",
              path: ["endsOn"],
              message: "End date must be on or after the start date",
            })
          }
        })
    )
    .handler(({ input }) => {
      const current = db
        .select({ status: contracts.status, terminatedOn: contracts.terminatedOn, agencyId: contracts.agencyId })
        .from(contracts)
        .where(and(eq(contracts.id, input.id), isNull(contracts.archivedAt)))
        .get()
      if (!current) throw new Error("Contract not found")
      const agencyId = input.agencyId === undefined ? current.agencyId : input.agencyId
      validateAgency(agencyId, input.endsOn, current.agencyId)
      const contractType = db
        .select({ isFixedTerm: contractTypes.isFixedTerm })
        .from(contractTypes)
        .where(eq(contractTypes.id, input.contractTypeId))
        .get()
      if (!contractType) throw new Error("Contract type not found")
      if (contractType.isFixedTerm && !input.endsOn) {
        throw new Error("An end date is required for fixed-term contracts")
      }

      const startsOn = parseDate(input.startsOn)
      const endsOn = input.endsOn ? parseDate(input.endsOn) : null
      if (current.terminatedOn) {
        const terminatedOn = current.terminatedOn.toISOString().slice(0, 10)
        if (input.startsOn > terminatedOn) {
          throw new Error("Contract start date cannot be after termination")
        }
        if (input.endsOn && input.endsOn <= terminatedOn) {
          throw new Error("Contract end date must be after termination")
        }
      }
      const status =
        current.status === "draft" || current.status === "terminated_early"
          ? current.status
          : statusFromDates("active", startsOn, endsOn)
      return db.transaction((tx) => {
        const [updated] = tx
          .update(contracts)
          .set({
            employeeId: input.employeeId,
            contractTypeId: input.contractTypeId,
            agencyId,
            startsOn,
            endsOn,
            contractReference: input.contractReference || null,
            notes: input.notes || null,
            status,
            updatedAt: new Date(),
          })
          .where(eq(contracts.id, input.id))
          .returning()
          .all()
        if (!updated) throw new Error("Failed to update contract")
        if (status !== current.status) {
          tx.insert(recordHistory)
            .values({
              recordType: "contract",
              recordId: input.id,
              previousStatus: current.status,
              newStatus: status,
              details: "Contract details were edited",
            })
            .run()
        }
        return updated
      })
    })

  const terminateContractEarly = os
    .input(
      z.object({ id: z.number().int().positive(), terminatedOn: dateOnly })
    )
    .handler(({ input }) => {
      const terminatedOn = parseDate(input.terminatedOn)
      return db.transaction((tx) => {
        const current = tx
          .select({
            status: contracts.status,
            startsOn: contracts.startsOn,
            endsOn: contracts.endsOn,
          })
          .from(contracts)
          .where(eq(contracts.id, input.id))
          .get()
        if (!current) throw new Error("Contract not found")

        const currentStatus = statusFromDates(
          current.status,
          current.startsOn,
          current.endsOn
        )
        if (currentStatus !== "active") {
          throw new Error("Only active contracts can be terminated early")
        }
        if (terminatedOn < current.startsOn) {
          throw new Error(
            "Termination date cannot be before the contract start date"
          )
        }
        if (input.terminatedOn > new Date().toISOString().slice(0, 10)) {
          throw new Error("Termination date cannot be in the future")
        }
        if (current.endsOn && terminatedOn >= current.endsOn) {
          throw new Error(
            "Termination date must be before the planned end date"
          )
        }

        const [updated] = tx
          .update(contracts)
          .set({ status: "terminated_early", terminatedOn })
          .where(
            and(
              eq(contracts.id, input.id),
              eq(contracts.status, current.status)
            )
          )
          .returning()
          .all()
        if (!updated)
          throw new Error("Contract status changed before termination")

        const transitions: Array<{
          previousStatus: "scheduled" | "active"
          newStatus: "active" | "terminated_early"
          occurredAt: Date
        }> = []
        if (current.status === "scheduled") {
          transitions.push({
            previousStatus: "scheduled",
            newStatus: "active",
            occurredAt: current.startsOn,
          })
        }
        transitions.push({
          previousStatus: "active",
          newStatus: "terminated_early",
          occurredAt: terminatedOn,
        })

        tx.insert(recordHistory)
          .values(
            transitions.map((transition) => ({
              recordType: "contract" as const,
              recordId: input.id,
              previousStatus: transition.previousStatus,
              newStatus: transition.newStatus,
              occurredAt: transition.occurredAt,
            }))
          )
          .run()
        return updated
      })
    })

  const activateDraftContract = os
    .input(z.object({ id: z.number().int().positive() }))
    .handler(({ input }) => {
      const current = db
        .select({
          status: contracts.status,
          startsOn: contracts.startsOn,
          endsOn: contracts.endsOn,
          isFixedTerm: contractTypes.isFixedTerm,
        })
        .from(contracts)
        .innerJoin(
          contractTypes,
          eq(contracts.contractTypeId, contractTypes.id)
        )
        .where(eq(contracts.id, input.id))
        .get()
      if (!current) throw new Error("Contract not found")
      if (current.status !== "draft")
        throw new Error("Only draft contracts can be activated")
      if (current.isFixedTerm && !current.endsOn) {
        throw new Error("An end date is required for fixed-term contracts")
      }
      if (
        current.endsOn &&
        current.endsOn.toISOString().slice(0, 10) <
          new Date().toISOString().slice(0, 10)
      ) {
        throw new Error("A contract that has already ended cannot be activated")
      }

      const newStatus = statusFromDates(
        "active",
        current.startsOn,
        current.endsOn
      )
      return db.transaction((tx) => {
        const [updated] = tx
          .update(contracts)
          .set({ status: newStatus })
          .where(eq(contracts.id, input.id))
          .returning()
          .all()
        if (!updated) throw new Error("Failed to activate contract")
        tx.insert(recordHistory)
          .values({
            recordType: "contract",
            recordId: input.id,
            previousStatus: "draft",
            newStatus,
          })
          .run()
        return updated
      })
    })

  return {
    listContractTypes,
    createContractType,
    listContracts,
    listContractStatusHistory,
    createContract,
    updateContract,
    activateDraftContract,
    terminateContractEarly,
  }
}
