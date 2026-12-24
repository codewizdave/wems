import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { createFileRoute, useRouterState } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { RotateCcw } from "lucide-react"
import { DropdownMenuItem } from "@electron-template/ui/components/dropdown-menu"
import { Input } from "@electron-template/ui/components/input"
import {
  DataTable,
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
import { getORPCClient, initORPC } from "@/lib/orpc"
import { EmployeeLink } from "@/components/employee-link"

type ArchiveType =
  | "employee"
  | "contract"
  | "caces"
  | "medicalVisit"
  | "training"
  | "authorization"
  | "document"
  | "contractType"
  | "position"
  | "department"
  | "workLocation"
  | "agency"
type ArchiveRow = {
  id: number
  type: ArchiveType
  label: string
  detail: string
  employeeId?: number
  archivedAt: Date
}
export const Route = createFileRoute("/_app/archives")({
  component: ArchivesPage,
})

function ArchivesPage() {
  const { t, i18n } = useTranslation()
  const locationPath = useRouterState({
    select: (state) => state.location.pathname,
  })
  const [rows, setRows] = useState<Array<ArchiveRow>>([])
  const [query, setQuery] = useState("")
  const [typeFilters, setTypeFilters] = useState<Array<string>>([])
  const [archivedFrom, setArchivedFrom] = useState("")
  const [archivedTo, setArchivedTo] = useState("")
  const [error, setError] = useState("")
  const load = async () => {
    await initORPC()
    const archives = await getORPCClient().listArchives()
    setRows(
      [
        ...archives.employees.map((row) => ({
          ...row,
          label: `${row.label} ${row.detail}`,
          detail: "",
          employeeId: row.id,
          type: "employee" as const,
        })),
        ...archives.contracts.map((row) => ({
          ...row,
          type: "contract" as const,
        })),
        ...archives.caces.map((row) => ({ ...row, type: "caces" as const })),
        ...archives.medicalVisits.map((row) => ({
          ...row,
          type: "medicalVisit" as const,
        })),
        ...archives.trainings.map((row) => ({
          ...row,
          type: "training" as const,
        })),
        ...archives.authorizations.map((row) => ({
          ...row,
          type: "authorization" as const,
        })),
        ...archives.documents.map((row) => ({
          ...row,
          type: "document" as const,
        })),
        ...archives.contractTypes.map((row) => ({
          ...row,
          detail: row.detail ?? "",
          type: "contractType" as const,
        })),
        ...archives.positions.map((row) => ({
          ...row,
          type: "position" as const,
        })),
        ...archives.departments.map((row) => ({
          ...row,
          type: "department" as const,
        })),
        ...archives.workLocations.map((row) => ({
          ...row,
          type: "workLocation" as const,
        })),
        ...archives.agencies.map((row) => ({
          ...row,
          type: "agency" as const,
        })),
      ]
        .filter((row) => row.archivedAt !== null)
        .map((row) => ({
          ...row,
          label:
            "employeeLastName" in row
              ? `${row.label} ${row.employeeLastName}`
              : row.label,
          archivedAt: new Date(row.archivedAt ?? 0),
        }))
    )
  }
  useEffect(() => {
    setError("")
    void load().catch(() => setError(t("ui.archives.loadFailed")))
  }, [locationPath])
  const typeOptions: Array<DataTableFilterOption> = [
    ...new Set(rows.map((row) => row.type)),
  ].map((type) => ({
    value: type,
    label: t(`ui.archives.types.${type}`),
  }))
  const filteredRows = rows.filter(
    (row) =>
      (typeFilters.length === 0 || typeFilters.includes(row.type)) &&
      isDateInRange(row.archivedAt, archivedFrom, archivedTo)
  )
  const hasArchiveFilters =
    typeFilters.length > 0 ||
    Boolean(query.trim() || archivedFrom || archivedTo)
  const restore = async (row: ArchiveRow) => {
    try {
      await initORPC()
      await getORPCClient().restoreRecord({ type: row.type, id: row.id })
      await load()
    } catch {
      setError(t("ui.archives.restoreFailed"))
    }
  }
  const permanentlyDelete = async (row: ArchiveRow) => {
    try {
      await initORPC()
      await getORPCClient().permanentlyDeleteRecord({
        type: row.type,
        id: row.id,
      })
      await load()
    } catch {
      setError(t("ui.archives.deleteFailed"))
    }
  }
  const columns: Array<ColumnDef<DataTableFeatures, ArchiveRow>> = [
    {
      accessorFn: (row) => `${row.label} ${row.detail}`,
      header: t("ui.archives.record"),
      cell: ({ row }) =>
        row.original.employeeId === undefined ? (
          `${row.original.label} ${row.original.detail}`
        ) : (
          <>
            <EmployeeLink
              employeeId={row.original.employeeId}
              name={row.original.label}
            />
            {row.original.detail && ` · ${row.original.detail}`}
          </>
        ),
    },
    {
      accessorKey: "type",
      header: t("ui.archives.type"),
      cell: ({ row }) => t(`ui.archives.types.${row.original.type}`),
    },
    {
      accessorKey: "archivedAt",
      header: t("ui.archives.archived"),
      cell: ({ row }) =>
        row.original.archivedAt.toLocaleDateString(i18n.language),
    },
    {
      id: "actions",
      header: t("ui.archives.actions"),
      enableSorting: false,
      cell: ({ row }) => (
        <DataTableRowActions
          label={t("common.actionsFor", { item: row.original.label })}
        >
          <DropdownMenuItem onSelect={() => void restore(row.original)}>
            <RotateCcw aria-hidden="true" />
            {t("ui.archives.restore")}
          </DropdownMenuItem>
          <DataTableDestructiveAction
            label={t("ui.archives.delete")}
            title={t("ui.archives.confirm", {
              label: row.original.label,
              detail: row.original.detail,
            })}
            description={t("common.permanentDeleteDescription")}
            cancelLabel={t("common.cancel")}
            confirmLabel={t("ui.archives.delete")}
            onConfirm={() => permanentlyDelete(row.original)}
          />
        </DataTableRowActions>
      ),
    },
  ]
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <header>
        <p className="text-sm text-muted-foreground">
          {t("ui.archives.eyebrow")}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("ui.archives.title")}
        </h1>
        <p className="text-muted-foreground">{t("ui.archives.description")}</p>
      </header>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <DataTableToolbar
        search={
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("ui.archives.search")}
            aria-label={t("ui.archives.search")}
          />
        }
      >
        <DataTableMultiSelectFilter
          label={t("ui.archives.type")}
          searchPlaceholder={t("common.filterSearch")}
          emptyMessage={t("common.noFilterOptions")}
          clearLabel={t("common.clearFilters")}
          options={typeOptions}
          value={typeFilters}
          onChange={setTypeFilters}
        />
        <DataTableDateRangeFilter
          label={t("ui.archives.archived")}
          fromLabel={t("common.from")}
          toLabel={t("common.to")}
          from={archivedFrom}
          to={archivedTo}
          onFromChange={setArchivedFrom}
          onToChange={setArchivedTo}
        />
        {hasArchiveFilters && (
          <DataTableClearFilters
            label={t("common.clearFilters")}
            onClick={() => {
              setQuery("")
              setTypeFilters([])
              setArchivedFrom("")
              setArchivedTo("")
            }}
          />
        )}
      </DataTableToolbar>
      <DataTable
        columns={columns}
        data={filteredRows}
        searchValue={query}
        searchLocale={i18n.language}
        getSearchText={(row) =>
          [
            row.label,
            row.detail,
            t(`ui.archives.types.${row.type}`),
            row.archivedAt.toLocaleDateString(i18n.language),
          ].join(" ")
        }
        emptyMessage={t("ui.archives.empty")}
      />
    </main>
  )
}
