type Assignment = {
  status: string
  employeeArchivedAt: Date | null
  endsOn: Date | null
}

export function readReferenceId(value: unknown) {
  if (typeof value !== "number" && typeof value !== "string") return undefined
  const id = Number(value)
  return Number.isSafeInteger(id) && id > 0 ? id : undefined
}

export function isCurrentAssignment(contract: Assignment) {
  return contract.status === "active" && !contract.employeeArchivedAt
}

export function endsWithin30Days(contract: Assignment, today = new Date()) {
  if (!isCurrentAssignment(contract) || !contract.endsOn) return false

  const threshold = new Date(today)
  threshold.setUTCDate(threshold.getUTCDate() + 30)
  const end = contract.endsOn.toISOString().slice(0, 10)
  return (
    end >= today.toISOString().slice(0, 10) &&
    end <= threshold.toISOString().slice(0, 10)
  )
}
