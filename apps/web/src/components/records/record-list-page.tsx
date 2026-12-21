import type { FormEvent } from "react"
import { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { Download, Plus } from "lucide-react"
import { Button } from "@electron-template/ui/components/button"
import { Input } from "@electron-template/ui/components/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@electron-template/ui/components/dialog"
import { DataTable } from "@/components/data-table"
import type { DataTableFeatures } from "@/components/data-table"
import type { ColumnDef } from "@tanstack/react-table"
import { getORPCClient, initORPC } from "@/lib/orpc"
import { strToU8, zipSync } from "fflate"

export type RecordResource =
  | "caces"
  | "medical-visits"
  | "driving-authorizations"
  | "online-trainings"
  | "documents"
type Row = {
  id: number
  archiveType:
    | "caces"
    | "medicalVisit"
    | "authorization"
    | "training"
    | "document"
  employee: string
  category: string
  validUntil: Date | null
  reference: string
  eligibility?: string
}
type Restriction = {
  id: number
  employeeId: number
  categoryId: number | null
  employeeFirstName: string
  employeeLastName: string
  category: string | null
  reason: string
  suspendedAt: Date
}
const config: Record<
  RecordResource,
  {
    title: string
    description: string
    createTitle: string
    columns: Array<string>
  }
> = {
  caces: {
    title: "CACES qualifications",
    description: "Track each employee’s R489 certificate and validity.",
    createTitle: "Add CACES qualification",
    columns: ["Employee", "Category", "Valid until", "Certificate"],
  },
  "medical-visits": {
    title: "Medical visits",
    description: "Track employee medical fitness and next validity dates.",
    createTitle: "Add medical visit",
    columns: ["Employee", "Visit type", "Valid until", "Outcome"],
  },
  "driving-authorizations": {
    title: "Driving authorizations",
    description: "Track employer authorizations for each vehicle category.",
    createTitle: "Add driving authorization",
    columns: ["Employee", "Category", "Valid until", "Issued on"],
  },
  "online-trainings": {
    title: "Online trainings",
    description: "Track internal training completion for each CACES category.",
    createTitle: "Add online training",
    columns: ["Employee", "Category", "Valid until", "Provider"],
  },
  documents: {
    title: "Documents",
    description: "Review the uploaded files attached to employee records.",
    createTitle: "Upload document",
    columns: ["Employee", "Document", "Valid until", "File"],
  },
}

export function RecordListPage({ resource }: { resource: RecordResource }) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Array<Row>>([])
  const [employees, setEmployees] = useState<
    Array<{ id: number; firstName: string; lastName: string }>
  >([])
  const [categories, setCategories] = useState<
    Array<{ id: number; label: string }>
  >([])
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [restrictions, setRestrictions] = useState<Array<Restriction>>([])
  const page = config[resource]

  const reload = async () => {
    await initORPC()
    const client = getORPCClient()
    const [employeeRows, references] = await Promise.all([
      client.listEmployees(),
      client.listReferenceData(),
    ])
    setEmployees(
      employeeRows.map((employee) => ({
        id: employee.id,
        firstName: employee.firstName,
        lastName: employee.lastName,
      }))
    )
    setCategories(
      references.categories.map((category) => ({
        id: category.id,
        label: category.label,
      }))
    )
    if (resource === "driving-authorizations")
      setRestrictions(await client.listRestrictions())
    if (resource === "caces") {
      const [qualifications, eligibility] = await Promise.all([
        client.listCaces(),
        client.listDrivingEligibility(),
      ])
      setRows(
        qualifications.map((item) => ({
          id: item.id,
          archiveType: "caces",
          employee: `${item.employeeFirstName} ${item.employeeLastName}`,
          category: item.category,
          validUntil: item.validUntil,
          reference: item.certificateNumber ?? "—",
          eligibility: eligibility.find(
            (entry) =>
              entry.employeeId === item.employeeId &&
              entry.categoryId === item.categoryId
          )?.eligible
            ? "Eligible"
            : eligibility
                .find(
                  (entry) =>
                    entry.employeeId === item.employeeId &&
                    entry.categoryId === item.categoryId
                )
                ?.missing.join(", ") || "Incomplete",
        }))
      )
    } else if (resource === "medical-visits")
      setRows(
        (await client.listMedicalVisits()).map((item) => ({
          id: item.id,
          archiveType: "medicalVisit",
          employee: `${item.employeeFirstName} ${item.employeeLastName}`,
          category: item.visitType,
          validUntil: item.validUntil,
          reference: item.outcome ?? "—",
        }))
      )
    else if (resource === "driving-authorizations")
      setRows(
        (await client.listAuthorizations()).map((item) => ({
          id: item.id,
          archiveType: "authorization",
          employee: `${item.employeeFirstName} ${item.employeeLastName}`,
          category: item.category,
          validUntil: item.validUntil,
          reference: item.issuedOn
            ? new Date(item.issuedOn).toLocaleDateString()
            : "—",
        }))
      )
    else if (resource === "online-trainings")
      setRows(
        (await client.listTrainings()).map((item) => ({
          id: item.id,
          archiveType: "training",
          employee: `${item.employeeFirstName} ${item.employeeLastName}`,
          category: item.category,
          validUntil: item.validUntil,
          reference: item.provider ?? "—",
        }))
      )
    else
      setRows(
        (await client.listDocuments()).map((item) => ({
          id: item.id,
          archiveType: "document",
          employee:
            [item.employeeFirstName, item.employeeLastName]
              .filter(Boolean)
              .join(" ") || "—",
          category: item.originalName,
          validUntil: null,
          reference: `${item.sizeBytes} bytes`,
        }))
      )
    setLoading(false)
  }
  useEffect(() => {
    void reload().catch(() => {
      setError(t("common.loadFailed"))
      setLoading(false)
    })
  }, [resource])

  const filtered = useMemo(
    () =>
      rows.filter((row) =>
        `${row.employee} ${row.category} ${row.reference}`
          .toLocaleLowerCase()
          .includes(query.toLocaleLowerCase())
      ),
    [rows, query]
  )
  const columns: Array<ColumnDef<DataTableFeatures, Row>> = [
    { accessorKey: "employee", header: page.columns[0] },
    { accessorKey: "category", header: page.columns[1] },
    {
      id: "validUntil",
      header: page.columns[2],
      accessorFn: (row) => row.validUntil?.getTime() ?? 0,
      cell: ({ row }) =>
        row.original.validUntil
          ? new Intl.DateTimeFormat().format(row.original.validUntil)
          : "—",
    },
    { accessorKey: "reference", header: page.columns[3] },
    ...(resource === "caces"
      ? [{ accessorKey: "eligibility" as const, header: "Driving eligibility" }]
      : []),
    {
      id: "actions",
      header: "Actions",
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex gap-2">
          {resource === "documents" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void download(row.original.id)}
            >
              Download
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void archive(row.original)}
          >
            Archive
          </Button>
        </div>
      ),
    },
  ]

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    try {
      await initORPC()
      const client = getORPCClient()
      const employeeId = Number(data.get("employeeId"))
      const categoryId = Number(data.get("categoryId"))
      const validUntil = String(data.get("validUntil"))
      const optional = (key: string) =>
        String(data.get(key) ?? "").trim() || undefined
      if (resource === "caces")
        await client.createCaces({
          employeeId,
          categoryId,
          validUntil,
          certificateNumber: optional("certificateNumber"),
          obtainedOn: optional("obtainedOn"),
          notes: optional("notes"),
        })
      else if (resource === "medical-visits")
        await client.createMedicalVisit({
          employeeId,
          visitType: String(data.get("category")),
          validUntil,
          visitedOn: optional("visitedOn"),
          outcome: optional("outcome"),
          notes: optional("notes"),
        })
      else if (resource === "driving-authorizations")
        await client.createAuthorization({
          employeeId,
          categoryId,
          validUntil,
          issuedOn: optional("issuedOn"),
        })
      else if (resource === "online-trainings")
        await client.createTraining({
          employeeId,
          categoryId,
          validUntil,
          completedOn: optional("completedOn"),
          provider: optional("provider"),
        })
      else {
        const file = data.get("file")
        if (
          !(file instanceof File) ||
          file.size === 0 ||
          file.size > 25 * 1024 * 1024
        )
          throw new Error("Choose a document no larger than 25 MB")
        await client.createDocument({
          employeeId,
          originalName: file.name,
          mimeType: file.type,
          contentBase64: await encodeFile(file),
        })
      }
      await reload()
      setOpen(false)
      setError("")
    } catch {
      setError(t("common.saveFailed"))
    }
  }

  const archive = async (row: Row) => {
    if (!window.confirm(`Archive ${row.category} for ${row.employee}?`)) return
    try {
      await initORPC()
      await getORPCClient().archiveRecord({ type: row.archiveType, id: row.id })
      await reload()
    } catch {
      setError(t("common.error"))
    }
  }
  const download = async (id: number) => {
    try {
      await initORPC()
      const file = await getORPCClient().downloadDocument({ id })
      const bytes = Uint8Array.from(atob(file.contentBase64), (character) =>
        character.charCodeAt(0)
      )
      const url = URL.createObjectURL(
        new Blob([bytes], { type: file.mimeType })
      )
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = file.originalName
      anchor.click()
      URL.revokeObjectURL(url)
    } catch {
      setError(t("common.error"))
    }
  }
  const createRestriction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    try {
      await initORPC()
      await getORPCClient().suspendDriving({
        employeeId: Number(data.get("employeeId")),
        categoryId: data.get("categoryId")
          ? Number(data.get("categoryId"))
          : null,
        reason: String(data.get("reason") ?? "").trim(),
      })
      await reload()
    } catch {
      setError(t("common.error"))
    }
  }
  const reinstate = async (id: number) => {
    try {
      await initORPC()
      await getORPCClient().reinstateDriving({ id })
      await reload()
    } catch {
      setError(t("common.error"))
    }
  }

  const exportCsv = () => {
    const values = [
      page.columns,
      ...filtered.map((row) => [
        row.employee,
        row.category,
        row.validUntil?.toISOString().slice(0, 10) ?? "",
        row.reference,
      ]),
    ]
    const csv = values
      .map((line) =>
        line
          .map((value) => `"${String(value).replaceAll('"', '""')}"`)
          .join(",")
      )
      .join("\r\n")
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" })
    )
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = `${resource}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }
  const exportExcel = () => {
    const headers =
      resource === "caces"
        ? [...page.columns, "Driving eligibility"]
        : page.columns
    const values = [
      headers,
      ...filtered.map((row) => [
        row.employee,
        row.category,
        row.validUntil?.toISOString().slice(0, 10) ?? "",
        row.reference,
        row.eligibility ?? "",
      ]),
    ]
    const sheetRows = values
      .map(
        (row, rowIndex) =>
          `<row r="${rowIndex + 1}">${row
            .map(
              (value, columnIndex) =>
                `<c r="${columnName(columnIndex)}${rowIndex + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`
            )
            .join("")}</row>`
      )
      .join("")
    const workbookZip = zipSync({
      "[Content_Types].xml": strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
      ),
      "_rels/.rels": strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
      ),
      "xl/workbook.xml": strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Records" sheetId="1" r:id="rId1"/></sheets></workbook>'
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
      ),
      "xl/worksheets/sheet1.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`
      ),
    })
    const url = URL.createObjectURL(
      new Blob([workbookZip], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
    )
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = `${resource}.xlsx`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">WEMS · Records</p>
        <h1 className="text-3xl font-semibold tracking-tight">{page.title}</h1>
        <p className="text-muted-foreground">{page.description}</p>
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
          <Input
            aria-label="Search records"
            className="max-w-xs"
            placeholder="Search records"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportCsv}>
              <Download /> Export CSV
            </Button>
            <Button variant="outline" onClick={exportExcel}>
              <Download /> Export Excel
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Plus />{" "}
              {resource === "documents" ? "Upload document" : "Add record"}
            </Button>
          </div>
        </div>
        {loading ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            {t("common.loading")}
          </p>
        ) : (
          <DataTable
            columns={columns}
            data={filtered}
            emptyMessage="No records found."
          />
        )}
      </section>
      {resource === "driving-authorizations" && (
        <section className="grid gap-4 rounded-xl border bg-card p-5">
          <div>
            <h2 className="text-lg font-medium">Driving suspensions</h2>
            <p className="text-sm text-muted-foreground">
              Suspend all categories or one category until manually reinstated.
              A reason is required.
            </p>
          </div>
          <form
            onSubmit={(event) => void createRestriction(event)}
            className="grid gap-3 sm:grid-cols-4"
          >
            <select
              required
              name="employeeId"
              defaultValue=""
              className="h-9 rounded-md border bg-background px-3 text-sm"
            >
              <option value="" disabled>
                Select employee
              </option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.firstName} {employee.lastName}
                </option>
              ))}
            </select>
            <select
              name="categoryId"
              defaultValue=""
              className="h-9 rounded-md border bg-background px-3 text-sm"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
            <Input name="reason" required placeholder="Reason for suspension" />
            <Button type="submit">Suspend driving</Button>
          </form>
          <div className="divide-y">
            {restrictions.map((restriction) => (
              <div
                key={restriction.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <div>
                  <p className="font-medium">
                    {restriction.employeeFirstName}{" "}
                    {restriction.employeeLastName} ·{" "}
                    {restriction.category ?? "All categories"}
                  </p>
                  <p className="text-muted-foreground">{restriction.reason}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void reinstate(restriction.id)}
                >
                  Reinstate
                </Button>
              </div>
            ))}
            {restrictions.length === 0 && (
              <p className="py-3 text-sm text-muted-foreground">
                No active suspensions.
              </p>
            )}
          </div>
        </section>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{page.createTitle}</DialogTitle>
            <DialogDescription>
              Enter the record details and its validity dates.
            </DialogDescription>
          </DialogHeader>
          <form className="grid gap-4" onSubmit={(event) => void create(event)}>
            <label className="grid gap-1 text-sm font-medium">
              Employee
              <select
                required
                name="employeeId"
                defaultValue=""
                className="h-9 rounded-md border bg-background px-3 font-normal"
              >
                <option value="" disabled>
                  Select employee
                </option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.firstName} {employee.lastName}
                  </option>
                ))}
              </select>
            </label>
            {resource === "medical-visits" ? (
              <label className="grid gap-1 text-sm font-medium">
                Visit type
                <Input name="category" required />
              </label>
            ) : (
              resource !== "documents" && (
                <label className="grid gap-1 text-sm font-medium">
                  R489 category
                  <select
                    required
                    name="categoryId"
                    defaultValue=""
                    className="h-9 rounded-md border bg-background px-3 font-normal"
                  >
                    <option value="" disabled>
                      Select category
                    </option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </label>
              )
            )}
            {resource === "documents" && (
              <label className="grid gap-1 text-sm font-medium">
                File (PDF, JPG, PNG, DOCX, XLSX; max 25 MB)
                <Input
                  name="file"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"
                  required
                />
              </label>
            )}
            {resource === "caces" && (
              <label className="grid gap-1 text-sm font-medium">
                Certificate number
                <Input name="certificateNumber" />
              </label>
            )}
            {resource === "medical-visits" && (
              <label className="grid gap-1 text-sm font-medium">
                Outcome
                <Input name="outcome" />
              </label>
            )}
            {resource === "online-trainings" && (
              <label className="grid gap-1 text-sm font-medium">
                Provider
                <Input name="provider" />
              </label>
            )}
            {resource !== "documents" && (
              <label className="grid gap-1 text-sm font-medium">
                Valid until
                <Input name="validUntil" type="date" required />
              </label>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Save record</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  )
}

async function encodeFile(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ""
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
  }
  return btoa(binary)
}

function columnName(index: number) {
  let column = index + 1
  let name = ""
  while (column > 0) {
    const remainder = (column - 1) % 26
    name = String.fromCharCode(65 + remainder) + name
    column = Math.floor((column - 1) / 26)
  }
  return name
}

function xmlEscape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
}
