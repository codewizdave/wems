import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import type { ColumnDef } from "@tanstack/react-table"
import { Pencil } from "lucide-react"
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
  DataTableCard,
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
  detail: string
  color: string
  isFixedTerm?: boolean
}

const titleKeys: Record<ReferenceKind, string> = {
  contractType: "ui.reference.contractTypes",
  position: "ui.reference.positions",
  department: "ui.reference.departments",
  workLocation: "ui.reference.locations",
  agency: "ui.reference.agencies",
}

export function ReferenceDataPage({ kind }: { kind: ReferenceKind }) {
  const { i18n, t } = useTranslation()
  const [items, setItems] = useState<Array<ReferenceItem>>([])
  const [query, setQuery] = useState("")
  const [name, setName] = useState("")
  const [color, setColor] = useState("#ef4444")
  const [fixedTerm, setFixedTerm] = useState(false)
  const [detailFilters, setDetailFilters] = useState<Array<string>>([])
  const [colorFilters, setColorFilters] = useState<Array<string>>([])
  const [editingItem, setEditingItem] = useState<ReferenceItem | null>(null)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const load = async () => {
    await initORPC()
    const data = await getORPCClient().listReferenceData()
    const rows = {
      contractType: data.contractTypes.map((row) => ({
        id: row.id,
        name: row.name,
        color: row.color,
        isFixedTerm: row.isFixedTerm,
        detail: row.isFixedTerm
          ? t("ui.reference.fixed")
          : t("ui.reference.open"),
      })),
      position: data.positions,
      department: data.departments,
      workLocation: data.workLocations,
      agency: data.agencies,
    }[kind]
    setItems(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        color: row.color,
        isFixedTerm: "isFixedTerm" in row ? row.isFixedTerm : undefined,
        detail: "detail" in row ? row.detail : row.code,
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
        isFixedTerm: kind === "contractType" ? fixedTerm : undefined,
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
      await getORPCClient().archiveRecord({ type: kind, id: item.id })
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
  const detailOptions: Array<DataTableFilterOption> = [
    ...new Set(items.map((item) => item.detail)),
  ].map((detail) => ({ value: detail, label: detail }))
  const colorOptions: Array<DataTableFilterOption> = [
    ...new Set(items.map((item) => item.color)),
  ].map((itemColor) => ({ value: itemColor, label: itemColor }))
  const filteredItems = items.filter(
    (item) =>
      (detailFilters.length === 0 || detailFilters.includes(item.detail)) &&
      (colorFilters.length === 0 || colorFilters.includes(item.color))
  )
  const hasReferenceFilters =
    detailFilters.length > 0 || colorFilters.length > 0 || Boolean(query.trim())
  const columns: Array<ColumnDef<DataTableFeatures, ReferenceItem>> = [
    {
      accessorKey: "name",
      header: t("common.name"),
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="size-3 shrink-0 rounded-full"
            style={{ backgroundColor: row.original.color }}
          />
          <span className="font-medium">{row.original.name}</span>
        </div>
      ),
    },
    { accessorKey: "detail", header: t("ui.reference.detail") },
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
              setError("")
              setOpen(true)
            }}
          >
            <Pencil aria-hidden="true" />
            {t("common.edit")}
          </DropdownMenuItem>
          <DataTableDestructiveAction
            label={t("common.delete")}
            title={t("common.moveToArchivesTitle", { item: row.original.name })}
            description={t("common.moveToArchivesDescription")}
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
                setOpen(true)
              }}
            >
              {t("ui.reference.add")}
            </Button>
          </>
        }
      >
        <DataTableMultiSelectFilter
          label={t("ui.reference.detail")}
          searchPlaceholder={t("common.filterSearch")}
          emptyMessage={t("common.noFilterOptions")}
          clearLabel={t("common.clearFilters")}
          options={detailOptions}
          value={detailFilters}
          onChange={setDetailFilters}
        />
        <DataTableMultiSelectFilter
          label={t("ui.reference.color")}
          searchPlaceholder={t("common.filterSearch")}
          emptyMessage={t("common.noFilterOptions")}
          clearLabel={t("common.clearFilters")}
          options={colorOptions}
          value={colorFilters}
          onChange={setColorFilters}
        />
        {hasReferenceFilters && (
          <DataTableClearFilters
            label={t("common.clearFilters")}
            onClick={() => {
              setQuery("")
              setDetailFilters([])
              setColorFilters([])
            }}
          />
        )}
      </DataTableToolbar>
      <DataTableCard>
        <DataTable
          columns={columns}
          data={filteredItems}
          searchValue={query}
          searchLocale={i18n.language}
          getSearchText={(item) => `${item.name} ${item.detail}`}
          emptyMessage={t("ui.reference.empty")}
        />
      </DataTableCard>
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
          <div className="grid gap-4">
            <label className="grid gap-1 text-sm font-medium">
              {t("common.name")}
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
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
            <Button
              disabled={!name.trim() || saving}
              onClick={() => void create()}
            >
              {saving ? t("common.saving") : t("common.save")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  )
}
