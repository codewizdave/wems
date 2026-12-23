import { createContext, useContext, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  Trash2,
  X,
} from "lucide-react"
import {
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import type { ColumnDef, RowData } from "@tanstack/react-table"
import { useTranslation } from "react-i18next"
import { cn } from "@electron-template/ui/lib/utils"
import { Button } from "@electron-template/ui/components/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@electron-template/ui/components/command"
import { Input } from "@electron-template/ui/components/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@electron-template/ui/components/popover"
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
  rowPaginationFeature,
  rowSortingFeature,
  paginatedRowModel: createPaginatedRowModel(),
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
  actions,
  children,
}: {
  search: ReactNode
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-0 grow basis-52">{search}</div>
      {children}
      {actions}
    </div>
  )
}

export type DataTableFilterOption = { value: string; label: string }

const filterTriggerClassName =
  "min-w-0 max-w-full gap-2 bg-transparent shadow-none hover:bg-transparent aria-expanded:bg-transparent data-[active=true]:border-primary data-[active=true]:text-primary dark:bg-transparent dark:hover:bg-transparent"

const filterOptionClassName =
  "data-selected:bg-transparent data-[selected=true]:font-medium data-[selected=true]:text-primary!"

export function DataTableMultiSelectFilter({
  label,
  searchPlaceholder,
  emptyMessage,
  clearLabel,
  options,
  value,
  onChange,
}: {
  label: string
  searchPlaceholder: string
  emptyMessage: string
  clearLabel: string
  options: Array<DataTableFilterOption>
  value: Array<string>
  onChange: (value: Array<string>) => void
}) {
  const toggle = (option: string) => {
    onChange(
      value.includes(option)
        ? value.filter((selected) => selected !== option)
        : [...value, option]
    )
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={filterTriggerClassName}
          data-active={value.length > 0}
          aria-label={value.length ? `${label} (${value.length})` : label}
          disabled={options.length === 0}
        >
          <span className="truncate">
            {label}
            {value.length > 0 && ` (${value.length})`}
          </span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1">
        <Command>
          <div className="[&_[data-slot=input-group]]:bg-transparent">
            <CommandInput placeholder={searchPlaceholder} />
          </div>
          <CommandList>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => {
                const selected = value.includes(option.value)
                return (
                  <CommandItem
                    key={option.value}
                    value={`${option.value} ${option.label}`}
                    className={filterOptionClassName}
                    aria-checked={selected}
                    onSelect={() => toggle(option.value)}
                  >
                    <span
                      aria-hidden="true"
                      className="mr-2 grid size-4 shrink-0 place-items-center rounded border border-input"
                    >
                      {selected && <Check className="size-3" />}
                    </span>
                    {option.label}
                  </CommandItem>
                )
              })}
            </CommandGroup>
            {value.length > 0 && (
              <CommandGroup>
                <CommandItem
                  value="__clear_filter__"
                  className={filterOptionClassName}
                  onSelect={() => onChange([])}
                >
                  <X aria-hidden="true" className="mr-2 size-4" />
                  {clearLabel}
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

export function DataTableDateRangeFilter({
  label,
  fromLabel,
  toLabel,
  from,
  to,
  onFromChange,
  onToChange,
}: {
  label: string
  fromLabel: string
  toLabel: string
  from: string
  to: string
  onFromChange: (value: string) => void
  onToChange: (value: string) => void
}) {
  const active = Boolean(from || to)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={filterTriggerClassName}
          data-active={active}
        >
          <CalendarDays aria-hidden="true" />
          <span className="truncate">{label}</span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={label}
        className="w-72 max-w-[calc(100vw-2rem)] gap-3"
      >
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
          {fromLabel}
          <Input
            type="date"
            max={to || undefined}
            value={from}
            onChange={(event) => onFromChange(event.target.value)}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
          {toLabel}
          <Input
            type="date"
            min={from || undefined}
            value={to}
            onChange={(event) => onToChange(event.target.value)}
          />
        </label>
      </PopoverContent>
    </Popover>
  )
}

export function DataTableClearFilters({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant="link"
      size="icon"
      className="text-muted-foreground hover:text-foreground"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <X aria-hidden="true" />
    </Button>
  )
}

export function isDateInRange(date: Date | null, from: string, to: string) {
  if (!from && !to) return true
  if (!date) return false
  const day = date.toISOString().slice(0, 10)
  return (!from || day >= from) && (!to || day <= to)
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
  className,
  emptyMessage,
  searchValue,
  searchLocale,
  getSearchText,
}: {
  columns: Array<ColumnDef<typeof dataTableFeatures, TData>>
  data: Array<TData>
  className?: string
  emptyMessage: string
  searchValue?: string
  searchLocale?: string
  getSearchText?: (row: TData) => string
}) {
  const { t, i18n } = useTranslation()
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
  const rows = table.getRowModel().rows
  const total = table.getRowCount()
  const { pageIndex, pageSize } = table.state.pagination
  const first = pageIndex * pageSize + 1
  const last = first + rows.length - 1
  const numberFormat = new Intl.NumberFormat(i18n.resolvedLanguage)

  return (
    <div className="grid min-w-0 gap-3">
      <DataTableCard>
        <div className="overflow-x-auto">
          <table className={cn("w-full text-left text-sm", className)}>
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
              {rows.length === 0 ? (
                <tr>
                  <td
                    className="px-5 py-8 text-center text-muted-foreground"
                    colSpan={Math.max(columns.length, 1)}
                  >
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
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
      </DataTableCard>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {rows.length === 0
            ? t("common.pagination.empty")
            : t("common.pagination.range", {
                first: numberFormat.format(first),
                last: numberFormat.format(last),
                total: numberFormat.format(total),
              })}
        </p>
        <nav
          aria-label={t("common.pagination.label")}
          className="ml-auto flex items-center gap-2"
        >
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft aria-hidden="true" />
            {t("common.pagination.previous")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            {t("common.pagination.next")}
            <ChevronRight aria-hidden="true" />
          </Button>
        </nav>
      </div>
    </div>
  )
}
