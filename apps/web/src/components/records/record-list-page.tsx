import type { FormEvent } from "react"
import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { Download, Pencil, Plus } from "lucide-react"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@electron-template/ui/components/dropdown-menu"
import {
  DataTable,
  DataTableCard,
  DataTableClearFilters,
  DataTableDateRangeFilter,
  DataTableDestructiveAction,
  DataTableMultiSelectFilter,
  DataTableRowActions,
  DataTableToolbar,
  isDateInRange,
} from "@/components/data-table"
import type {
  DataTableFeatures,
  DataTableFilterOption,
} from "@/components/data-table.types"
import type { ColumnDef } from "@tanstack/react-table"
import { getORPCClient, initORPC } from "@/lib/orpc"
import { EmployeeLink } from "@/components/employee-link"
import { CacesCategoryBadge } from "@/components/caces-category-badge"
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
  employeeId: number | null
  category: string
  categoryId?: number
  validUntil: Date | null
  reference: string
  eligibility?: string
  eligible?: boolean
  certificateNumber?: string | null
  obtainedOn?: Date | null
  visitedOn?: Date | null
  outcome?: string | null
  notes?: string | null
  issuedOn?: Date | null
  completedOn?: Date | null
  provider?: string | null
  fileType?: string
  uploadedAt?: Date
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
  }
> = {
  caces: {
    title: "ui.records.titles.caces",
    description: "ui.records.descriptions.caces",
    createTitle: "ui.records.add.caces",
  },
  "medical-visits": {
    title: "ui.records.titles.medical",
    description: "ui.records.descriptions.medical",
    createTitle: "ui.records.add.medical",
  },
  "driving-authorizations": {
    title: "ui.records.titles.authorizations",
    description: "ui.records.descriptions.authorizations",
    createTitle: "ui.records.add.authorizations",
  },
  "online-trainings": {
    title: "ui.records.titles.trainings",
    description: "ui.records.descriptions.trainings",
    createTitle: "ui.records.add.trainings",
  },
  documents: {
    title: "ui.records.titles.documents",
    description: "ui.records.descriptions.documents",
    createTitle: "ui.records.add.documents",
  },
}

export function RecordListPage({
  resource,
  employeeId,
  onClearEmployeeScope,
}: {
  resource: RecordResource
  employeeId?: number
  onClearEmployeeScope?: () => void
}) {
  const { t, i18n } = useTranslation()
  const [rows, setRows] = useState<Array<Row>>([])
  const [employees, setEmployees] = useState<
    Array<{ id: number; firstName: string; lastName: string }>
  >([])
  const [categories, setCategories] = useState<
    Array<{ id: number; code: string; label: string }>
  >([])
  const [query, setQuery] = useState("")
  const [employeeFilters, setEmployeeFilters] = useState<Array<string>>([])
  const [categoryFilters, setCategoryFilters] = useState<Array<string>>([])
  const [detailFilters, setDetailFilters] = useState<Array<string>>([])
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [open, setOpen] = useState(false)
  const [editingRow, setEditingRow] = useState<Row | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [restrictions, setRestrictions] = useState<Array<Restriction>>([])
  const page = config[resource]
  const scopedRestrictions = restrictions.filter(
    (item) => employeeId === undefined || item.employeeId === employeeId
  )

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
        code: category.code,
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
          employeeId: item.employeeId,
          categoryId: item.categoryId,
          employee: `${item.employeeFirstName} ${item.employeeLastName}`,
          category: item.category,
          validUntil: item.validUntil,
          certificateNumber: item.certificateNumber,
          obtainedOn: item.obtainedOn,
          notes: item.notes,
          eligible: eligibility.find(
            (entry) =>
              entry.employeeId === item.employeeId &&
              entry.categoryId === item.categoryId
          )?.eligible,
          reference: item.certificateNumber ?? "—",
          eligibility: eligibility.find(
            (entry) =>
              entry.employeeId === item.employeeId &&
              entry.categoryId === item.categoryId
          )?.eligible
            ? t("ui.records.eligible")
            : eligibility
                .find(
                  (entry) =>
                    entry.employeeId === item.employeeId &&
                    entry.categoryId === item.categoryId
                )
                ?.missing.join(", ") || t("ui.records.incomplete"),
        }))
      )
    } else if (resource === "medical-visits")
      setRows(
        (await client.listMedicalVisits()).map((item) => ({
          id: item.id,
          archiveType: "medicalVisit",
          employeeId: item.employeeId,
          employee: `${item.employeeFirstName} ${item.employeeLastName}`,
          category: item.visitType,
          validUntil: item.validUntil,
          visitedOn: item.visitedOn,
          outcome: item.outcome,
          notes: item.notes,
          reference: item.outcome ?? "—",
        }))
      )
    else if (resource === "driving-authorizations")
      setRows(
        (await client.listAuthorizations()).map((item) => ({
          id: item.id,
          archiveType: "authorization",
          employeeId: item.employeeId,
          categoryId: item.categoryId,
          employee: `${item.employeeFirstName} ${item.employeeLastName}`,
          category: item.category,
          validUntil: item.validUntil,
          issuedOn: item.issuedOn,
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
          employeeId: item.employeeId,
          categoryId: item.categoryId,
          employee: `${item.employeeFirstName} ${item.employeeLastName}`,
          category: item.category,
          validUntil: item.validUntil,
          completedOn: item.completedOn,
          provider: item.provider,
          reference: item.provider ?? "—",
        }))
      )
    else
      setRows(
        (await client.listDocuments()).map((item) => ({
          id: item.id,
          archiveType: "document",
          employeeId: item.employeeId,
          employee:
            [item.employeeFirstName, item.employeeLastName]
              .filter(Boolean)
              .join(" ") || "—",
          category: item.originalName,
          validUntil: null,
          reference: `${item.sizeBytes} bytes`,
          fileType: item.mimeType,
          uploadedAt: item.uploadedAt,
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

  const columns: Array<ColumnDef<DataTableFeatures, Row>> = [
    {
      accessorKey: "employee",
      header: t("ui.records.columns.employee"),
      cell: ({ row }) => (
        <EmployeeLink
          employeeId={row.original.employeeId}
          name={row.original.employee}
        />
      ),
    },
    {
      accessorKey: "category",
      header: t("ui.records.columns.category"),
      cell: ({ row }) => {
        const { category, categoryId } = row.original
        if (categoryId === undefined) return category
        return (
          <CacesCategoryBadge
            code={categories.find((item) => item.id === categoryId)?.code}
            label={category}
          />
        )
      },
    },
    {
      id: "validUntil",
      header:
        resource === "documents"
          ? t("ui.records.uploadedAt")
          : t("ui.records.columns.validUntil"),
      accessorFn: (row) => getRecordDate(row, resource)?.getTime() ?? 0,
      cell: ({ row }) => {
        const date = getRecordDate(row.original, resource)
        return date ? new Intl.DateTimeFormat(i18n.language).format(date) : "—"
      },
    },
    { accessorKey: "reference", header: t("ui.records.columns.reference") },
    ...(resource === "caces"
      ? [
          {
            accessorKey: "eligibility" as const,
            header: t("ui.records.columns.eligibility"),
          },
        ]
      : []),
    {
      id: "actions",
      header: t("ui.records.columns.actions"),
      enableSorting: false,
      cell: ({ row }) => (
        <DataTableRowActions
          label={t("common.actionsFor", {
            item: `${row.original.employee} ${row.original.category}`,
          })}
        >
          <DropdownMenuItem
            onSelect={() => {
              setEditingRow(row.original)
              setError("")
              setOpen(true)
            }}
          >
            <Pencil aria-hidden="true" />
            {t("common.edit")}
          </DropdownMenuItem>
          {resource === "documents" && (
            <DropdownMenuItem onSelect={() => void download(row.original.id)}>
              <Download aria-hidden="true" />
              {t("ui.records.download")}
            </DropdownMenuItem>
          )}
          <DataTableDestructiveAction
            label={t("common.delete")}
            title={t("common.moveToArchivesTitle", {
              item: `${row.original.category} — ${row.original.employee}`,
            })}
            description={t("common.moveToArchivesDescription")}
            cancelLabel={t("common.cancel")}
            confirmLabel={t("common.delete")}
            onConfirm={() => archive(row.original)}
          />
        </DataTableRowActions>
      ),
    },
  ]

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError("")
    setRefreshFailed(false)
    const data = new FormData(event.currentTarget)
    try {
      await initORPC()
      const client = getORPCClient()
      const selectedEmployeeId = Number(data.get("employeeId"))
      const categoryId = Number(data.get("categoryId"))
      const validUntil = String(data.get("validUntil"))
      const optional = (key: string) =>
        String(data.get(key) ?? "").trim() || undefined
      if (resource === "caces") {
        const input = {
          employeeId: selectedEmployeeId,
          categoryId,
          validUntil,
          certificateNumber: optional("certificateNumber"),
          obtainedOn: optional("obtainedOn"),
          notes: optional("notes"),
        }
        if (editingRow) {
          await client.updateCaces({
            ...input,
            id: editingRow.id,
          })
        } else await client.createCaces(input)
      } else if (resource === "medical-visits") {
        const input = {
          employeeId: selectedEmployeeId,
          visitType: String(data.get("category")),
          validUntil,
          visitedOn: optional("visitedOn"),
          outcome: optional("outcome"),
          notes: optional("notes"),
        }
        if (editingRow) {
          await client.updateMedicalVisit({
            ...input,
            id: editingRow.id,
          })
        } else await client.createMedicalVisit(input)
      } else if (resource === "driving-authorizations") {
        const input = {
          employeeId: selectedEmployeeId,
          categoryId,
          validUntil,
          issuedOn: optional("issuedOn"),
        }
        if (editingRow) {
          await client.updateAuthorization({
            ...input,
            id: editingRow.id,
          })
        } else await client.createAuthorization(input)
      } else if (resource === "online-trainings") {
        const input = {
          employeeId: selectedEmployeeId,
          categoryId,
          validUntil,
          completedOn: optional("completedOn"),
          provider: optional("provider"),
        }
        if (editingRow) {
          await client.updateTraining({
            ...input,
            id: editingRow.id,
          })
        } else await client.createTraining(input)
      } else if (editingRow) {
        await client.updateDocument({
          id: editingRow.id,
          employeeId: selectedEmployeeId,
          originalName: String(data.get("originalName") ?? "").trim(),
        })
      } else {
        const file = data.get("file")
        if (
          !(file instanceof File) ||
          file.size === 0 ||
          file.size > 25 * 1024 * 1024
        )
          throw new Error(t("ui.records.fileLimit"))
        await client.createDocument({
          employeeId: selectedEmployeeId,
          originalName: file.name,
          mimeType: file.type,
          contentBase64: await encodeFile(file),
        })
      }
      setEditingRow(null)
      setOpen(false)
      setError("")
      try {
        await reload()
        setRefreshFailed(false)
      } catch {
        setRefreshFailed(true)
        setError(t("common.refreshFailed"))
      }
    } catch {
      setError(t("common.saveFailed"))
    } finally {
      setSaving(false)
    }
  }

  const archive = async (row: Row) => {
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

  const employeeOptions: Array<DataTableFilterOption> = [
    ...new Map(
      rows.map((row) => [
        row.employeeId === null ? "__unassigned__" : String(row.employeeId),
        {
          value:
            row.employeeId === null ? "__unassigned__" : String(row.employeeId),
          label:
            row.employeeId === null ? t("common.unassigned") : row.employee,
        },
      ])
    ).values(),
  ].sort((left, right) => left.label.localeCompare(right.label, i18n.language))
  const categoryOptions: Array<DataTableFilterOption> = [
    ...new Map(
      rows.map((row) => [
        row.category,
        { value: row.category, label: row.category },
      ])
    ).values(),
  ].sort((left, right) => left.label.localeCompare(right.label, i18n.language))
  const detailOptions: Array<DataTableFilterOption> =
    resource === "documents"
      ? [...new Set(rows.map((row) => row.fileType).filter(Boolean))]
          .map((value) => ({
            value: value ?? "",
            label: fileTypeLabel(value ?? ""),
          }))
          .sort((left, right) =>
            left.label.localeCompare(right.label, i18n.language)
          )
      : resource === "medical-visits"
        ? [...new Set(rows.map((row) => row.outcome ?? "__unassigned__"))]
            .map((value) => ({
              value,
              label:
                value === "__unassigned__" ? t("common.unassigned") : value,
            }))
            .sort((left, right) =>
              left.label.localeCompare(right.label, i18n.language)
            )
        : resource === "online-trainings"
          ? [...new Set(rows.map((row) => row.provider ?? "__unassigned__"))]
              .map((value) => ({
                value,
                label:
                  value === "__unassigned__" ? t("common.unassigned") : value,
              }))
              .sort((left, right) =>
                left.label.localeCompare(right.label, i18n.language)
              )
          : resource === "caces"
            ? [
                { value: "eligible", label: t("ui.records.eligible") },
                { value: "incomplete", label: t("ui.records.incomplete") },
              ]
            : []
  const detailFilterLabel =
    resource === "documents"
      ? t("ui.records.fileType")
      : resource === "medical-visits"
        ? t("ui.records.outcome")
        : resource === "online-trainings"
          ? t("ui.records.provider")
          : t("ui.records.columns.eligibility")
  const filtered = rows.filter((row) => {
    if (employeeId !== undefined && row.employeeId !== employeeId) return false
    const employeeValue =
      row.employeeId === null ? "__unassigned__" : String(row.employeeId)
    const detailValue =
      resource === "documents"
        ? (row.fileType ?? "")
        : resource === "medical-visits"
          ? (row.outcome ?? "__unassigned__")
          : resource === "online-trainings"
            ? (row.provider ?? "__unassigned__")
            : resource === "caces"
              ? row.eligible
                ? "eligible"
                : "incomplete"
              : ""
    const date =
      resource === "documents" ? (row.uploadedAt ?? null) : row.validUntil
    const searchText = `${row.employee} ${row.category} ${row.reference} ${row.eligibility ?? ""}`
    return (
      (employeeFilters.length === 0 ||
        employeeFilters.includes(employeeValue)) &&
      (resource === "documents" ||
        categoryFilters.length === 0 ||
        categoryFilters.includes(row.category)) &&
      (detailFilters.length === 0 || detailFilters.includes(detailValue)) &&
      isDateInRange(date, dateFrom, dateTo) &&
      searchText
        .toLocaleLowerCase(i18n.language)
        .includes(query.trim().toLocaleLowerCase(i18n.language))
    )
  })
  const hasRecordFilters =
    Boolean(query.trim()) ||
    employeeId !== undefined ||
    employeeFilters.length > 0 ||
    categoryFilters.length > 0 ||
    detailFilters.length > 0 ||
    Boolean(dateFrom || dateTo)
  const dateFilterLabel =
    resource === "documents"
      ? t("ui.records.uploadedAt")
      : t("ui.records.columns.validUntil")

  const exportCsv = () => {
    const exportColumns = [
      t("ui.records.columns.employee"),
      t("ui.records.columns.category"),
      resource === "documents"
        ? t("ui.records.uploadedAt")
        : t("ui.records.columns.validUntil"),
      t("ui.records.columns.reference"),
    ]
    const values = [
      exportColumns,
      ...filtered.map((row) => [
        row.employee,
        row.category,
        getRecordDate(row, resource)?.toISOString().slice(0, 10) ?? "",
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
    const exportColumns = [
      t("ui.records.columns.employee"),
      t("ui.records.columns.category"),
      resource === "documents"
        ? t("ui.records.uploadedAt")
        : t("ui.records.columns.validUntil"),
      t("ui.records.columns.reference"),
    ]
    const headers =
      resource === "caces"
        ? [...exportColumns, t("ui.records.columns.eligibility")]
        : exportColumns
    const values = [
      headers,
      ...filtered.map((row) => [
        row.employee,
        row.category,
        getRecordDate(row, resource)?.toISOString().slice(0, 10) ?? "",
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
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEscape(t("ui.records.sheetName"))}" sheetId="1" r:id="rId1"/></sheets></workbook>`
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
        <p className="text-sm text-muted-foreground">
          {t("ui.records.eyebrow")}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t(page.title)}
        </h1>
        <p className="text-muted-foreground">{t(page.description)}</p>
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <DataTableToolbar
        search={
          <Input
            aria-label={t("ui.records.search")}
            placeholder={t("ui.records.search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        }
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  aria-label={t("ui.records.export")}
                  title={t("ui.records.export")}
                >
                  <Download aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={exportCsv}>
                  {t("ui.records.exportCsv")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={exportExcel}>
                  {t("ui.records.exportExcel")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              onClick={() => {
                setEditingRow(null)
                setError("")
                setOpen(true)
              }}
            >
              <Plus />{" "}
              {resource === "documents"
                ? t("ui.records.upload")
                : t("ui.records.addRecord")}
            </Button>
          </>
        }
      >
        {employeeId === undefined ? (
          <DataTableMultiSelectFilter
            label={t("ui.records.columns.employee")}
            searchPlaceholder={t("common.filterSearch")}
            emptyMessage={t("common.noFilterOptions")}
            clearLabel={t("common.clearFilters")}
            options={employeeOptions}
            value={employeeFilters}
            onChange={setEmployeeFilters}
          />
        ) : (
          <span className="self-center text-sm text-muted-foreground">
            {employeeOptions.find(
              (option) => option.value === String(employeeId)
            )?.label ?? t("ui.employee.scopedEmployee")}
          </span>
        )}
        {resource !== "documents" && (
          <DataTableMultiSelectFilter
            label={t("ui.records.columns.category")}
            searchPlaceholder={t("common.filterSearch")}
            emptyMessage={t("common.noFilterOptions")}
            clearLabel={t("common.clearFilters")}
            options={categoryOptions}
            value={categoryFilters}
            onChange={setCategoryFilters}
          />
        )}
        {detailOptions.length > 0 && (
          <DataTableMultiSelectFilter
            label={detailFilterLabel}
            searchPlaceholder={t("common.filterSearch")}
            emptyMessage={t("common.noFilterOptions")}
            clearLabel={t("common.clearFilters")}
            options={detailOptions}
            value={detailFilters}
            onChange={setDetailFilters}
          />
        )}
        <DataTableDateRangeFilter
          label={dateFilterLabel}
          fromLabel={t("common.from")}
          toLabel={t("common.to")}
          from={dateFrom}
          to={dateTo}
          onFromChange={setDateFrom}
          onToChange={setDateTo}
        />
        {hasRecordFilters && (
          <DataTableClearFilters
            label={t("common.clearFilters")}
            onClick={() => {
              setQuery("")
              onClearEmployeeScope?.()
              setEmployeeFilters([])
              setCategoryFilters([])
              setDetailFilters([])
              setDateFrom("")
              setDateTo("")
            }}
          />
        )}
      </DataTableToolbar>
      {refreshFailed && (
        <div
          className="flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm"
          role="alert"
        >
          <span>{t("common.refreshFailed")}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void reload()
                .then(() => {
                  setRefreshFailed(false)
                  setError("")
                })
                .catch(() => setError(t("common.refreshFailed")))
            }
          >
            {t("contracts.retryRefresh")}
          </Button>
        </div>
      )}
      {loading ? (
        <DataTableCard>
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            {t("common.loading")}
          </p>
        </DataTableCard>
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          emptyMessage={t("ui.records.empty")}
        />
      )}
      {resource === "driving-authorizations" && (
        <section className="grid gap-4 rounded-xl border bg-card p-5">
          <div>
            <h2 className="text-lg font-medium">
              {t("ui.records.suspensions")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t("ui.records.suspensionDescription")}
            </p>
          </div>
          <form
            onSubmit={(event) => void createRestriction(event)}
            className="grid gap-3 sm:grid-cols-4"
          >
            <select
              required
              name="employeeId"
              defaultValue={String(employeeId ?? "")}
              className="h-9 rounded-md border bg-background px-3 text-sm"
            >
              <option value="" disabled>
                {t("ui.records.selectEmployee")}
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
              <option value="">{t("ui.records.allCategories")}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
            <Input
              name="reason"
              required
              placeholder={t("ui.records.reason")}
            />
            <Button type="submit">{t("ui.records.suspend")}</Button>
          </form>
          <div className="divide-y">
            {scopedRestrictions.map((restriction) => (
              <div
                key={restriction.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <div>
                  <p className="font-medium">
                    <EmployeeLink
                      employeeId={restriction.employeeId}
                      name={`${restriction.employeeFirstName} ${restriction.employeeLastName}`}
                    />
                    {" · "}
                    {restriction.category ?? t("ui.records.allCategories")}
                  </p>
                  <p className="text-muted-foreground">{restriction.reason}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void reinstate(restriction.id)}
                >
                  {t("ui.records.reinstate")}
                </Button>
              </div>
            ))}
            {scopedRestrictions.length === 0 && (
              <p className="py-3 text-sm text-muted-foreground">
                {t("ui.records.noSuspensions")}
              </p>
            )}
          </div>
        </section>
      )}
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (nextOpen) setError("")
          else setEditingRow(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingRow ? t("common.edit") : t(page.createTitle)}
            </DialogTitle>
            <DialogDescription>
              {t("ui.records.dialogDescription")}
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <form
            key={
              editingRow ? `${resource}-${editingRow.id}` : `${resource}-new`
            }
            className="grid gap-4"
            onSubmit={(event) => void create(event)}
          >
            <label className="grid gap-1 text-sm font-medium">
              {t("ui.records.columns.employee")}
              <select
                required
                name="employeeId"
                defaultValue={String(
                  editingRow?.employeeId ?? employeeId ?? ""
                )}
                className="h-9 rounded-md border bg-background px-3 font-normal"
              >
                <option value="" disabled>
                  {t("ui.records.selectEmployee")}
                </option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.firstName} {employee.lastName}
                  </option>
                ))}
                {editingRow &&
                  editingRow.employeeId !== null &&
                  !employees.some(
                    (employee) => employee.id === editingRow.employeeId
                  ) && (
                    <option value={editingRow.employeeId}>
                      {editingRow.employee}
                    </option>
                  )}
              </select>
            </label>
            {resource === "medical-visits" ? (
              <label className="grid gap-1 text-sm font-medium">
                {t("ui.records.visitType")}
                <Input
                  name="category"
                  defaultValue={editingRow?.category ?? ""}
                  required
                />
              </label>
            ) : (
              resource !== "documents" && (
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.r489Category")}
                  <select
                    required
                    name="categoryId"
                    defaultValue={String(editingRow?.categoryId ?? "")}
                    className="h-9 rounded-md border bg-background px-3 font-normal"
                  >
                    <option value="" disabled>
                      {t("ui.records.r489Category")}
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
            {resource === "documents" &&
              (editingRow ? (
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.documentName")}
                  <Input
                    name="originalName"
                    defaultValue={editingRow.category}
                    required
                  />
                </label>
              ) : (
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.fileTypes")}
                  <Input
                    name="file"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"
                    required
                  />
                </label>
              ))}
            {resource === "caces" && (
              <>
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.certificate")}
                  <Input
                    name="certificateNumber"
                    defaultValue={editingRow?.certificateNumber ?? ""}
                  />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.obtainedOn")}
                  <Input
                    name="obtainedOn"
                    type="date"
                    defaultValue={toDateInputValue(editingRow?.obtainedOn)}
                  />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.notes")}
                  <Input name="notes" defaultValue={editingRow?.notes ?? ""} />
                </label>
              </>
            )}
            {resource === "medical-visits" && (
              <>
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.visitedOn")}
                  <Input
                    name="visitedOn"
                    type="date"
                    defaultValue={toDateInputValue(editingRow?.visitedOn)}
                  />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.outcome")}
                  <Input
                    name="outcome"
                    defaultValue={editingRow?.outcome ?? ""}
                  />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.notes")}
                  <Input name="notes" defaultValue={editingRow?.notes ?? ""} />
                </label>
              </>
            )}
            {resource === "driving-authorizations" && (
              <label className="grid gap-1 text-sm font-medium">
                {t("ui.records.issuedOn")}
                <Input
                  name="issuedOn"
                  type="date"
                  defaultValue={toDateInputValue(editingRow?.issuedOn)}
                />
              </label>
            )}
            {resource === "online-trainings" && (
              <>
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.completedOn")}
                  <Input
                    name="completedOn"
                    type="date"
                    defaultValue={toDateInputValue(editingRow?.completedOn)}
                  />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  {t("ui.records.provider")}
                  <Input
                    name="provider"
                    defaultValue={editingRow?.provider ?? ""}
                  />
                </label>
              </>
            )}
            {resource !== "documents" && (
              <label className="grid gap-1 text-sm font-medium">
                {t("ui.records.validUntilLabel")}
                <Input
                  name="validUntil"
                  type="date"
                  defaultValue={
                    editingRow?.validUntil
                      ? dateInputValue(editingRow.validUntil)
                      : ""
                  }
                  required
                />
              </label>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? t("common.saving") : t("ui.records.save")}
              </Button>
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

function dateInputValue(date: Date) {
  return date.toISOString().slice(0, 10)
}

function getRecordDate(row: Row, resource: RecordResource) {
  return resource === "documents" ? (row.uploadedAt ?? null) : row.validUntil
}

function fileTypeLabel(mimeType: string) {
  const labels: Record<string, string> = {
    "application/pdf": "PDF",
    "image/jpeg": "JPEG",
    "image/png": "PNG",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      "DOCX",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
  }
  return labels[mimeType] ?? mimeType
}

function toDateInputValue(date: Date | null | undefined) {
  return date ? dateInputValue(date) : ""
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
