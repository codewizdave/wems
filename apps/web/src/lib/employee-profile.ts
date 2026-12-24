import { initORPC } from "@/lib/orpc"

export async function loadEmployeeProfile(id: number, signal: AbortSignal) {
  const client = await initORPC()
  const references = await client.listReferenceData(undefined, { signal })
  const employee = await client.getEmployee({ id }, { signal })
  if (!employee) return null

  const [
    contracts,
    caces,
    medical,
    training,
    authorizations,
    documents,
    eligibility,
    restrictions,
    history,
  ] = await Promise.all([
    client.listContracts(undefined, { signal }),
    client.listCaces(undefined, { signal }),
    client.listMedicalVisits(undefined, { signal }),
    client.listTrainings(undefined, { signal }),
    client.listAuthorizations(undefined, { signal }),
    client.listDocuments(undefined, { signal }),
    client.listDrivingEligibility(undefined, { signal }),
    client.listRestrictions(undefined, { signal }),
    client.listEmployeeStatusHistory({ id }, { signal }),
  ])

  const forEmployee = <T extends { employeeId: number | null }>(
    rows: Array<T>
  ) => rows.filter((row) => row.employeeId === id)

  return {
    employee,
    references,
    contracts: forEmployee(contracts),
    caces: forEmployee(caces),
    medical: forEmployee(medical),
    training: forEmployee(training),
    authorizations: forEmployee(authorizations),
    documents: forEmployee(documents),
    eligibility: forEmployee(eligibility),
    restrictions: forEmployee(restrictions).filter(
      (record) => !record.archivedAt
    ),
    history,
  }
}

export type EmployeeProfile = NonNullable<
  Awaited<ReturnType<typeof loadEmployeeProfile>>
>

const latestExpiry = (records: Array<{ validUntil: Date }>) =>
  records.reduce<Date | null>(
    (latest, record) =>
      !latest || record.validUntil > latest ? record.validUntil : latest,
    null
  )

export function getEmployeeQualifications(profile: EmployeeProfile) {
  const {
    caces,
    training,
    medical,
    authorizations,
    restrictions,
    eligibility,
    references,
  } = profile
  const medicalExpiry = latestExpiry(
    medical.filter((record) => record.status === "completed")
  )
  const categoryIds = new Set([
    ...caces.map((item) => item.categoryId),
    ...training.map((item) => item.categoryId),
    ...authorizations.map((item) => item.categoryId),
    ...restrictions.flatMap((item) =>
      item.categoryId === null ? [] : [item.categoryId]
    ),
  ])

  const categories = references.categories
    .filter((category) => categoryIds.has(category.id))
    .map((category) => {
      const result = eligibility.find((item) => item.categoryId === category.id)
      return {
        ...category,
        eligible: result?.eligible ?? false,
        assessed: result !== undefined,
        suspensionReasons: restrictions
          .filter(
            (record) =>
              record.categoryId === category.id || record.categoryId === null
          )
          .map((record) => record.reason),
        cacesExpiry: latestExpiry(
          caces.filter((item) => item.categoryId === category.id)
        ),
        trainingExpiry: latestExpiry(
          training.filter((item) => item.categoryId === category.id)
        ),
        authorizationExpiry: latestExpiry(
          authorizations.filter((item) => item.categoryId === category.id)
        ),
      }
    })

  return { categories, medicalExpiry }
}

export type EmployeeQualification = ReturnType<
  typeof getEmployeeQualifications
>["categories"][number]

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  // Allow the renderer to begin reading the blob before releasing it.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function downloadEmployeeDocument(id: number) {
  const client = await initORPC()
  const file = await client.downloadDocument({ id })
  const bytes = Uint8Array.from(atob(file.contentBase64), (character) =>
    character.charCodeAt(0)
  )
  saveFile(new Blob([bytes]), file.originalName)
}

export async function exportEmployeeProfile(
  profile: EmployeeProfile,
  lines: Array<string>
) {
  const [{ jsPDF }, { zipSync }, client] = await Promise.all([
    import("jspdf"),
    import("fflate"),
    initORPC(),
  ])
  const { employee, documents } = profile
  const pdf = new jsPDF()
  pdf.setFontSize(18)
  pdf.text(`${employee.firstName} ${employee.lastName}`, 18, 20)
  pdf.setFontSize(11)
  let y = 32
  for (const line of lines) {
    for (const wrapped of pdf.splitTextToSize(line, 174)) {
      if (y > 278) {
        pdf.addPage()
        y = 20
      }
      pdf.text(String(wrapped), 18, y)
      y += 6
    }
  }

  const files: Record<string, Uint8Array> = {
    "employee-record.pdf": new Uint8Array(pdf.output("arraybuffer")),
  }
  for (const [index, document] of documents.entries()) {
    const file = await client.downloadDocument({ id: document.id })
    const name = document.originalName.replace(/[<>:"/\\|?*]/g, "_")
    files[`documents/${String(index + 1).padStart(3, "0")}-${name}`] =
      Uint8Array.from(atob(file.contentBase64), (character) =>
        character.charCodeAt(0)
      )
  }
  const archive = Uint8Array.from(zipSync(files, { level: 6 }))
  saveFile(
    new Blob([archive], { type: "application/zip" }),
    `${employee.lastName}-${employee.firstName}-employee-folder.zip`
  )
}
