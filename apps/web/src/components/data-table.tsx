import { createContext, useContext, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import { MoreVertical, Trash2 } from "lucide-react"
import {
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import type { ColumnDef, RowData } from "@tanstack/react-table"
import { Button } from "@electron-template/ui/components/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@electron-template/ui/components/alert-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@electron-template/ui/components/dropdown-menu"

export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    text: sortFn_text,
  },
})
export type DataTableFeatures = typeof dataTableFeatures

type DestructiveConfirmation = {
  label: string
  title: string
  description: string
  cancelLabel: string
  confirmLabel: string
  onConfirm: () => void | Promise<void>
}
const destructiveActionContext = createContext<
  ((confirmation: DestructiveConfirmation) => void) | null
>(null)

export function DataTableToolbar({
  search,
  children,
}: {
  search: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {search}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

export function DataTableCard({ children }: { children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      {children}
    </section>
  )
}

export function DataTableRowActions({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  const [confirmation, setConfirmation] =
    useState<DestructiveConfirmation | null>(null)
  const actionButtonRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={actionButtonRef}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            title={label}
          >
            <MoreVertical aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <destructiveActionContext.Provider value={setConfirmation}>
            {children}
          </destructiveActionContext.Provider>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null)
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            actionButtonRef.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmation?.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmation?.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{confirmation?.cancelLabel}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const onConfirm = confirmation?.onConfirm
                setConfirmation(null)
                void onConfirm?.()
              }}
            >
              <Trash2 aria-hidden="true" />
              {confirmation?.confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function DataTableDestructiveAction({
  label,
  title,
  description,
  cancelLabel,
  confirmLabel,
  onConfirm,
}: {
  label: string
  title: string
  description: string
  cancelLabel: string
  confirmLabel: string
  onConfirm: () => void | Promise<void>
}) {
  const requestConfirmation = useContext(destructiveActionContext)
  if (!requestConfirmation)
    throw new Error("Destructive row actions require DataTableRowActions")

  return (
    <DropdownMenuItem
      variant="destructive"
      onSelect={() =>
        requestConfirmation({
          label,
          title,
          description,
          cancelLabel,
          confirmLabel,
          onConfirm,
        })
      }
    >
      <Trash2 aria-hidden="true" />
      {label}
    </DropdownMenuItem>
  )
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  emptyMessage,
  searchValue,
  searchLocale,
  getSearchText,
}: {
  columns: Array<ColumnDef<typeof dataTableFeatures, TData>>
  data: Array<TData>
  emptyMessage: string
  searchValue?: string
  searchLocale?: string
  getSearchText?: (row: TData) => string
}) {
  const filteredData = useMemo(() => {
    const query = searchValue?.trim().toLocaleLowerCase(searchLocale)
    if (!query || !getSearchText) return data
    return data.filter((row) =>
      getSearchText(row).toLocaleLowerCase(searchLocale).includes(query)
    )
  }, [data, getSearchText, searchLocale, searchValue])
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: filteredData,
  })

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <th key={header.id} className="px-5 py-3">
                  {header.isPlaceholder ? null : (
                    <button
                      type="button"
                      className="font-medium"
                      onClick={header.column.getToggleSortingHandler()}
                      disabled={!header.column.getCanSort()}
                    >
                      <table.FlexRender header={header} />
                      {header.column.getIsSorted() === "asc" && " ↑"}
                      {header.column.getIsSorted() === "desc" && " ↓"}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y">
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td
                className="px-5 py-8 text-center text-muted-foreground"
                colSpan={Math.max(columns.length, 1)}
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getAllCells().map((cell) => (
                  <td key={cell.id} className="px-5 py-3">
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
