import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import type { ColumnDef } from "@tanstack/react-table"
import { Link } from "@tanstack/react-router"
import { ClipboardList, Pencil } from "lucide-react"
import { Button } from "@electron-template/ui/components/button"
import { Input } from "@electron-template/ui/components/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@electron-template/ui/components/dialog"
import { DropdownMenuItem } from "@electron-template/ui/components/dropdown-menu"
import {
  DataTable,
  DataTableClearFilters,
  DataTableDestructiveAction,
  DataTableMultiSelectFilter,
  DataTableRowActions,
  DataTableToolbar,
} from "@/components/data-table"
import type {
  DataTableFeatures,
  DataTableFilterOption,
} from "@/components/data-table.types"
import { getORPCClient, initORPC } from "@/lib/orpc"
import { endsWithin30Days, isCurrentAssignment } from "@/lib/agency-assignments"
import { ReferenceBadge } from "@/components/reference-badge"
import { ColorPicker } from "./color-picker"

export type ReferenceKind =
  | "contractType"
  | "position"
  | "department"
  | "workLocation"
  | "agency"

type ReferenceItem = {
  id: number
  name: string
  code: string | null
  city?: string | null
  usageCount: number
  color: string
  isFixedTerm?: boolean
  agency?: {
    contactName: string | null
    contactEmail: string | null
    contactPhone: string | null
    activeWorkers: number
    activeAssignments: number
    endingAssignments: number
  }
}

const titleKeys: Record<ReferenceKind, string> = {
  contractType: "ui.reference.contractTypes",
  position: "ui.reference.positions",
  department: "ui.reference.departments",
  workLocation: "ui.reference.locations",
  agency: "ui.reference.agencies",
}
const employeeReferenceKeys = {
  position: "positionId",
  department: "departmentId",
  workLocation: "workLocationId",
} as const

export function ReferenceDataPage({ kind }: { kind: ReferenceKind }) {
  const { i18n, t } = useTranslation()
  const [items, setItems] = useState<Array<ReferenceItem>>([])
  const [query, setQuery] = useState("")
  const [name, setName] = useState("")
  const [color, setColor] = useState("#ef4444")
  const [fixedTerm, setFixedTerm] = useState(false)
  const [code, setCode] = useState("")
  const [city, setCity] = useState("")
  const [contactName, setContactName] = useState("")
  const [contactEmail, setContactEmail] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [durationFilters, setDurationFilters] = useState<Array<string>>([])
  const [colorFilters, setColorFilters] = useState<Array<string>>([])
  const [editingItem, setEditingItem] = useState<ReferenceItem | null>(null)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const load = async () => {
    await initORPC()
    const client = getORPCClient()
    const data = await client.listReferenceData()
    if (kind === "agency") {
      const current = (await client.listContracts()).filter(isCurrentAssignment)
      const today = new Date()
      setItems(
        data.agencies.map((agency) => {
          const assignments = current.filter(
            (contract) => contract.agencyId === agency.id
          )
          return {
            id: agency.id,
            name: agency.name,
            color: agency.color,
            code: agency.code,
            usageCount: 0,
            agency: {
              contactName: agency.contactName,
              contactEmail: agency.contactEmail,
              contactPhone: agency.contactPhone,
              activeWorkers: new Set(
                assignments.map((contract) => contract.employeeId)
              ).size,
              activeAssignments: assignments.length,
              endingAssignments: assignments.filter((contract) =>
                endsWithin30Days(contract, today)
              ).length,
            },
          }
        })
      )
      return
    }
    const counts = new Map<number, number>()
    const addUsage = (id: number | null) => {
      if (id !== null) counts.set(id, (counts.get(id) ?? 0) + 1)
    }

    if (kind === "contractType") {
      for (const contract of await client.listContracts()) {
        if (contract.status === "active") addUsage(contract.contractTypeId)
      }
      setItems(
        data.contractTypes.map((row) => ({
          id: row.id,
          name: row.name,
          color: row.color,
          code: row.code,
          usageCount: counts.get(row.id) ?? 0,
          isFixedTerm: row.isFixedTerm,
        }))
      )
      return
    }

    const referenceKey = employeeReferenceKeys[kind]
    for (const employee of await client.listEmployees())
      addUsage(employee[referenceKey])
    const rows = {
      position: data.positions.map((row) => ({ ...row, city: null })),
      department: data.departments.map((row) => ({ ...row, city: null })),
      workLocation: data.workLocations,
    }[kind]
    setItems(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        color: row.color,
        code: row.code,
        city: row.city,
        usageCount: counts.get(row.id) ?? 0,
      }))
    )
  }

  useEffect(() => {
    void load().catch(() => setError(t("ui.reference.loadFailed")))
  }, [kind])

  const create = async () => {
    if (saving || !name.trim()) return
    setSaving(true)
    setError("")
    try {
      await initORPC()
      const input = {
        kind,
        name: name.trim(),
        color,
        code: code.trim() || undefined,
        city: kind === "workLocation" ? city.trim() || null : undefined,
        isFixedTerm: kind === "contractType" ? fixedTerm : undefined,
        ...(kind === "agency" && {
          contactName: contactName.trim() || null,
          contactEmail: contactEmail.trim() || null,
          contactPhone: contactPhone.trim() || null,
        }),
      }
      if (editingItem) {
        await getORPCClient().updateReferenceItem({
          ...input,
          id: editingItem.id,
        })
      } else {
        await getORPCClient().createReferenceItem(input)
      }
    } catch {
      setError(
        t(
          editingItem
            ? "ui.reference.updateFailed"
            : "ui.reference.createFailed"
        )
      )
      setSaving(false)
      return
    }

    setName("")
    setColor("#ef4444")
    setFixedTerm(false)
    setEditingItem(null)
    setOpen(false)
    try {
      await load()
    } catch {
      setError(t("ui.reference.loadFailed"))
    } finally {
      setSaving(false)
    }
  }

  const archive = async (item: ReferenceItem) => {
    try {
      await initORPC()
      if (!(await getORPCClient().archiveRecord({ type: kind, id: item.id }))) {
        throw new Error("Reference item could not be archived")
      }
    } catch {
      setError(t("ui.reference.archiveFailed"))
      return
    }

    try {
      await load()
    } catch {
      setError(t("ui.reference.loadFailed"))
    }
  }

  const title = t(titleKeys[kind])
  const showColorFilter = kind !== "agency"
  const showDurationFilter = kind === "contractType"
  const durationOptions: Array<DataTableFilterOption> = [
    { value: "fixed", label: t("ui.reference.fixed") },
    { value: "open", label: t("ui.reference.open") },
  ]
  const durationLabel = (item: ReferenceItem) =>
    t(item.isFixedTerm ? "ui.reference.fixed" : "ui.reference.open")
  const colorOptions: Array<DataTableFilterOption> = [
    ...new Set(items.map((item) => item.color)),
  ].map((itemColor) => ({ value: itemColor, label: itemColor }))
  const filteredItems = items.filter(
    (item) =>
      (!showDurationFilter ||
        durationFilters.length === 0 ||
        durationFilters.includes(item.isFixedTerm ? "fixed" : "open")) &&
      (!showColorFilter ||
        colorFilters.length === 0 ||
        colorFilters.includes(item.color))
  )
  const hasReferenceFilters =
    Boolean(query.trim()) ||
    (showDurationFilter && durationFilters.length > 0) ||
    (showColorFilter && colorFilters.length > 0)
  const usageColumns: Array<ColumnDef<DataTableFeatures, ReferenceItem>> = []
  if (kind !== "agency") {
    if (kind === "contractType") {
      usageColumns.push({
        id: "duration",
        accessorFn: durationLabel,
        header: t("ui.reference.duration"),
      })
    }
    if (kind === "workLocation") {
      usageColumns.push({
        accessorKey: "city",
        header: t("ui.reference.city"),
        cell: ({ getValue }) => getValue<string | null>() || "—",
      })
    }
    usageColumns.push({
      accessorKey: "usageCount",
      header:
        kind === "contractType"
          ? t("ui.reference.activeContracts")
          : t("ui.reference.assignedEmployees"),
      cell: ({ row }) => {
        const { id, usageCount } = row.original
        if (!usageCount) return 0
        const className = "underline underline-offset-4 hover:text-primary"
        return kind === "contractType" ? (
          <Link
            to="/contracts"
            search={{ activeTypeId: id }}
            className={className}
          >
            {usageCount}
          </Link>
        ) : (
          <Link
            to="/employees"
            search={{ [employeeReferenceKeys[kind]]: id }}
            className={className}
          >
            {usageCount}
          </Link>
        )
      },
    })
  }
  const columns: Array<ColumnDef<DataTableFeatures, ReferenceItem>> = [
    {
      accessorKey: "name",
      header: t("common.name"),
      cell: ({ row }) => (
        <ReferenceBadge name={row.original.name} color={row.original.color} />
      ),
    },
    ...(kind === "agency"
      ? [
          {
            id: "activeWorkers",
            header: t("agencyWork.activeWorkers"),
            accessorFn: (row: ReferenceItem) => row.agency?.activeWorkers ?? 0,
            cell: ({ row }: { row: { original: ReferenceItem } }) => {
              const count = row.original.agency?.activeWorkers ?? 0
              return count > 0 ? (
                <Link
                  to="/employees"
                  search={{ agencyId: row.original.id }}
                  className="underline underline-offset-4 hover:text-primary"
                >
                  {count}
                </Link>
              ) : (
                0
              )
            },
          },
          {
            id: "endingAssignments",
            header: t("agencyWork.endsSoon"),
            accessorFn: (row: ReferenceItem) =>
              row.agency?.endingAssignments ?? 0,
            cell: ({ row }: { row: { original: ReferenceItem } }) => {
              const count = row.original.agency?.endingAssignments ?? 0
              return count > 0 ? (
                <Link
                  to="/contracts"
                  search={{ agencyId: row.original.id, endsSoon: true }}
                  className="underline underline-offset-4 hover:text-primary"
                >
                  {count}
                </Link>
              ) : (
                0
              )
            },
          },
          {
            id: "contact",
            header: t("agencyWork.contact"),
            accessorFn: (row: ReferenceItem) =>
              [
                row.agency?.contactName,
                row.agency?.contactEmail,
                row.agency?.contactPhone,
              ]
                .filter(Boolean)
                .join(" · "),
            cell: ({ getValue }: { getValue: () => unknown }) =>
              String(getValue() || "—"),
          },
        ]
      : usageColumns),
    {
      id: "actions",
      header: t("ui.records.columns.actions"),
      enableSorting: false,
      cell: ({ row }) => (
        <DataTableRowActions
          label={t("common.actionsFor", { item: row.original.name })}
        >
          <DropdownMenuItem
            onSelect={() => {
              setEditingItem(row.original)
              setName(row.original.name)
              setColor(row.original.color)
              setFixedTerm(row.original.isFixedTerm ?? false)
              setCode(row.original.code ?? "")
              setCity(row.original.city ?? "")
              setContactName(row.original.agency?.contactName ?? "")
              setContactEmail(row.original.agency?.contactEmail ?? "")
              setContactPhone(row.original.agency?.contactPhone ?? "")
              setError("")
              setOpen(true)
            }}
          >
            <Pencil aria-hidden="true" />
            {t("common.edit")}
          </DropdownMenuItem>
          {kind === "agency" && (
            <DropdownMenuItem asChild>
              <Link
                to="/contracts"
                search={{ agencyId: row.original.id, endsSoon: undefined }}
              >
                <ClipboardList aria-hidden="true" />
                {t("agencyWork.viewAssignments")}
              </Link>
            </DropdownMenuItem>
          )}
          <DataTableDestructiveAction
            label={t("common.delete")}
            title={t("common.moveToArchivesTitle", { item: row.original.name })}
            description={
              row.original.agency?.activeAssignments
                ? t("agencyWork.archiveInUse", {
                    count: row.original.agency.activeAssignments,
                  })
                : t("common.moveToArchivesDescription")
            }
            cancelLabel={t("common.cancel")}
            confirmLabel={t("common.delete")}
            onConfirm={() => archive(row.original)}
          />
        </DataTableRowActions>
      ),
    },
  ]
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <header>
        <p className="text-sm text-muted-foreground">
          {t("ui.reference.eyebrow")}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="text-muted-foreground">
          {t("ui.reference.pageDescription", {
            type: title.toLocaleLowerCase(),
          })}
        </p>
      </header>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <DataTableToolbar
        search={
          <Input
            aria-label={t("ui.reference.search", {
              type: title.toLocaleLowerCase(),
            })}
            placeholder={t("ui.reference.search", {
              type: title.toLocaleLowerCase(),
            })}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        }
        actions={
          <>
            <Button
              onClick={() => {
                setError("")
                setEditingItem(null)
                setName("")
                setColor("#ef4444")
                setFixedTerm(false)
                setCode("")
                setCity("")
                setContactName("")
                setContactEmail("")
                setContactPhone("")
                setOpen(true)
              }}
            >
              {t("ui.reference.add")}
            </Button>
          </>
        }
      >
        {showDurationFilter && (
          <DataTableMultiSelectFilter
            label={t("ui.reference.duration")}
            searchPlaceholder={t("common.filterSearch")}
            emptyMessage={t("common.noFilterOptions")}
            clearLabel={t("common.clearFilters")}
            options={durationOptions}
            value={durationFilters}
            onChange={setDurationFilters}
          />
        )}
        {showColorFilter && (
          <DataTableMultiSelectFilter
            label={t("ui.reference.color")}
            searchPlaceholder={t("common.filterSearch")}
            emptyMessage={t("common.noFilterOptions")}
            clearLabel={t("common.clearFilters")}
            options={colorOptions}
            value={colorFilters}
            onChange={setColorFilters}
          />
        )}
        {hasReferenceFilters && (
          <DataTableClearFilters
            label={t("common.clearFilters")}
            onClick={() => {
              setQuery("")
              setDurationFilters([])
              setColorFilters([])
            }}
          />
        )}
      </DataTableToolbar>
      <DataTable
        columns={columns}
        data={filteredItems}
        searchValue={query}
        searchLocale={i18n.language}
        getSearchText={(item) =>
          [
            item.name,
            showDurationFilter ? durationLabel(item) : "",
            item.code,
            item.city,
            item.agency?.contactName,
            item.agency?.contactEmail,
            item.agency?.contactPhone,
          ].join(" ")
        }
        emptyMessage={t("ui.reference.empty")}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingItem
                ? t("ui.reference.editType", {
                    type: title.toLocaleLowerCase(),
                  })
                : t("ui.reference.addType", {
                    type: title.toLocaleLowerCase(),
                  })}
            </DialogTitle>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              void create()
            }}
          >
            <label className="grid gap-1 text-sm font-medium">
              {t("common.name")}
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              {t("agencyWork.code")}
              <Input
                value={code}
                maxLength={32}
                onChange={(event) => setCode(event.target.value)}
              />
            </label>
            {kind === "workLocation" && (
              <label className="grid gap-1 text-sm font-medium">
                {t("ui.reference.city")}
                <Input
                  value={city}
                  maxLength={100}
                  onChange={(event) => setCity(event.target.value)}
                />
              </label>
            )}
            {kind === "agency" && (
              <>
                <label className="grid gap-1 text-sm font-medium">
                  {t("agencyWork.contactName")}
                  <Input
                    value={contactName}
                    maxLength={100}
                    onChange={(event) => setContactName(event.target.value)}
                  />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  {t("agencyWork.contactEmail")}
                  <Input
                    type="email"
                    value={contactEmail}
                    maxLength={254}
                    onChange={(event) => setContactEmail(event.target.value)}
                  />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  {t("agencyWork.contactPhone")}
                  <Input
                    type="tel"
                    value={contactPhone}
                    maxLength={40}
                    onChange={(event) => setContactPhone(event.target.value)}
                  />
                </label>
              </>
            )}
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">
                {t("ui.reference.color")}
              </legend>
              <ColorPicker
                value={color}
                onChange={setColor}
                colorLabel={(index) => t(`ui.reference.colors.${index}`)}
                customLabel={t("ui.reference.customColor")}
              />
            </fieldset>
            {kind === "contractType" && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={fixedTerm}
                  onChange={(event) => setFixedTerm(event.target.checked)}
                />
                {t("ui.reference.fixedTerm")}
              </label>
            )}
            <Button type="submit" disabled={!name.trim() || saving}>
              {saving ? t("common.saving") : t("common.save")}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  )
}
