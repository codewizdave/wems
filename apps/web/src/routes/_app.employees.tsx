import type { FormEvent } from "react"
import { useEffect, useMemo, useState } from "react"
import {
  Link,
  Outlet,
  createFileRoute,
  useRouterState,
} from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { useTranslation } from "react-i18next"
import {
  CircleCheck,
  CircleMinus,
  CirclePause,
  LogOut,
  Pencil,
  UserRoundCog,
} from "lucide-react"
import { Button } from "@electron-template/ui/components/button"
import { Input } from "@electron-template/ui/components/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@electron-template/ui/components/dialog"
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@electron-template/ui/components/dropdown-menu"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@electron-template/ui/components/tooltip"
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
import { ReferenceBadge } from "@/components/reference-badge"
import { isCurrentAssignment, readReferenceId } from "@/lib/agency-assignments"
import { getORPCClient, initORPC } from "@/lib/orpc"

const employeeStatuses = [
  "active",
  "on_leave",
  "suspended",
  "departed",
] as const
type EmployeeStatus = (typeof employeeStatuses)[number]

const employeeStatusAppearance = {
  active: {
    icon: CircleCheck,
    color: "text-emerald-600 dark:text-emerald-400",
  },
  on_leave: { icon: CirclePause, color: "text-amber-600 dark:text-amber-400" },
  suspended: { icon: CircleMinus, color: "text-red-600 dark:text-red-400" },
  departed: { icon: LogOut, color: "text-slate-500 dark:text-slate-400" },
}
type ColoredReference = { id: number; name: string; color: string }

type Employee = {
  id: number
  employeeNumber: string | null
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  status: EmployeeStatus
  positionId: number | null
  departmentId: number | null
  workLocationId: number | null
  position: string | null
  department: string | null
  workLocation: string | null
  hiredOn: Date | null
}

export const Route = createFileRoute("/_app/employees")({
  validateSearch: (
    search: Record<string, unknown>
  ): {
    agencyId?: number
    positionId?: number
    departmentId?: number
    workLocationId?: number
  } => ({
    agencyId: readReferenceId(search.agencyId),
    positionId: readReferenceId(search.positionId),
    departmentId: readReferenceId(search.departmentId),
    workLocationId: readReferenceId(search.workLocationId),
  }),
  component: EmployeesPage,
})

function EmployeesPage() {
  const { t, i18n } = useTranslation()
  const {
    agencyId,
    positionId: scopedPositionId,
    departmentId: scopedDepartmentId,
    workLocationId: scopedLocationId,
  } = Route.useSearch()
  const navigate = Route.useNavigate()
  const isEmployeeDetailRoute = useRouterState({
    select: (state) =>
      state.matches.some(
        (match) => match.routeId === "/_app/employees/$employeeId"
      ),
  })
  const [employees, setEmployees] = useState<Array<Employee>>([])
  const [assignments, setAssignments] = useState<
    Array<{
      employeeId: number
      agencyId: number | null
      agencyName: string | null
    }>
  >([])
  const [engagementFilters, setEngagementFilters] = useState<Array<string>>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState("")
  const [positionFilters, setPositionFilters] = useState<Array<string>>([])
  const [departmentFilters, setDepartmentFilters] = useState<Array<string>>([])
  const [statusFilters, setStatusFilters] = useState<Array<string>>([])
  const [hiredFrom, setHiredFrom] = useState("")
  const [hiredTo, setHiredTo] = useState("")
  const [error, setError] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null)
  const [referenceData, setReferenceData] = useState<{
    positions: Array<ColoredReference>
    departments: Array<ColoredReference>
    workLocations: Array<{ id: number; name: string }>
    agencies: Array<ColoredReference>
  }>({ positions: [], departments: [], workLocations: [], agencies: [] })

  const loadEmployees = async () => {
    setLoading(true)
    setError("")
    try {
      await initORPC()
      const client = getORPCClient()
      const references = await client.listReferenceData()
      const [employeeRows, contracts] = await Promise.all([
        client.listEmployees(),
        client.listContracts(),
      ])
      setEmployees(employeeRows)
      setAssignments(contracts.filter(isCurrentAssignment))
      setReferenceData({
        positions: references.positions,
        departments: references.departments,
        workLocations: references.workLocations,
        agencies: references.agencies,
      })
    } catch {
      setError(t("employees.loadFailed"))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isEmployeeDetailRoute) return
    void loadEmployees()
  }, [isEmployeeDetailRoute])

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setSaving(true)
    setError("")
    try {
      await initORPC()
      const client = getORPCClient()
      const input = {
        employeeNumber: optionalValue(data, "employeeNumber"),
        firstName: String(data.get("firstName") ?? "").trim(),
        lastName: String(data.get("lastName") ?? "").trim(),
        email: optionalValue(data, "email"),
        phone: optionalValue(data, "phone"),
        positionId: optionalId(data, "positionId"),
        departmentId: optionalId(data, "departmentId"),
        workLocationId: optionalId(data, "workLocationId"),
        hiredOn: optionalValue(data, "hiredOn"),
      }
      if (editingEmployee) {
        await client.updateEmployee({
          ...input,
          id: editingEmployee.id,
          status: editingEmployee.status,
          positionId: input.positionId ?? null,
          departmentId: input.departmentId ?? null,
          workLocationId: input.workLocationId ?? null,
        })
      } else {
        await client.createEmployee({
          ...input,
          status: parseEmployeeStatus(data.get("status")),
        })
      }
      form.reset()
      setEditingEmployee(null)
      setDialogOpen(false)
      await loadEmployees()
    } catch {
      setError(t("employees.saveFailed"))
    } finally {
      setSaving(false)
    }
  }

  const changeStatus = async (employeeId: number, status: EmployeeStatus) => {
    setError("")
    try {
      await initORPC()
      await getORPCClient().changeEmployeeStatus({ id: employeeId, status })
      setEmployees((current) =>
        current.map((employee) =>
          employee.id === employeeId ? { ...employee, status } : employee
        )
      )
    } catch {
      setError(t("employees.statusSaveFailed"))
    }
  }
  const archiveEmployee = async (employeeId: number) => {
    try {
      await initORPC()
      await getORPCClient().archiveRecord({ type: "employee", id: employeeId })
      setEmployees((current) =>
        current.filter((employee) => employee.id !== employeeId)
      )
    } catch {
      setError(t("common.error"))
    }
  }
  const editEmployee = (employee: Employee) => {
    setEditingEmployee(employee)
    setDialogOpen(true)
  }

  const formatDate = (date: Date | null) => {
    if (!date) return "—"
    return new Intl.DateTimeFormat(i18n.language, {
      dateStyle: "medium",
    }).format(new Date(date))
  }
  const referenceFilterOptions = (values: Array<string | null>) =>
    [...new Set(values.map((value) => value ?? "__unassigned__"))]
      .map((value) => ({
        value,
        label: value === "__unassigned__" ? t("common.unassigned") : value,
      }))
      .sort((left, right) =>
        left.label.localeCompare(right.label, i18n.language)
      )
  const positionOptions = referenceFilterOptions(
    employees.map((employee) => employee.position)
  )
  const departmentOptions = referenceFilterOptions(
    employees.map((employee) => employee.department)
  )
  const statusOptions: Array<DataTableFilterOption> = employeeStatuses.map(
    (status) => ({
      value: status,
      label: t(`employees.statuses.${status}`),
    })
  )
  const assignmentByEmployee = useMemo(() => {
    const result = new Map<number, Array<(typeof assignments)[number]>>()
    for (const assignment of assignments) {
      const current = result.get(assignment.employeeId) ?? []
      current.push(assignment)
      result.set(assignment.employeeId, current)
    }
    return result
  }, [assignments])
  const engagementOptions = ["internal", "temporary", "unassigned"] as const
  const workerAgencyOptions = new Map(
    referenceData.agencies.map((agency) => [agency.id, agency.name])
  )
  for (const assignment of assignments) {
    if (assignment.agencyId !== null && assignment.agencyName) {
      workerAgencyOptions.set(assignment.agencyId, assignment.agencyName)
    }
  }
  const filteredEmployees = employees.filter((employee) => {
    if (
      scopedPositionId !== undefined &&
      employee.positionId !== scopedPositionId
    )
      return false
    if (
      scopedDepartmentId !== undefined &&
      employee.departmentId !== scopedDepartmentId
    )
      return false
    if (
      scopedLocationId !== undefined &&
      employee.workLocationId !== scopedLocationId
    )
      return false
    const currentAssignments = assignmentByEmployee.get(employee.id) ?? []
    const matchesEngagement =
      engagementFilters.length === 0 ||
      engagementFilters.some((engagement) => {
        if (engagement === "unassigned") return currentAssignments.length === 0
        return currentAssignments.some((assignment) =>
          engagement === "internal"
            ? assignment.agencyId === null
            : assignment.agencyId !== null
        )
      })
    const position = employee.position ?? "__unassigned__"
    const department = employee.department ?? "__unassigned__"
    return (
      matchesEngagement &&
      (agencyId === undefined ||
        currentAssignments.some(
          (assignment) => assignment.agencyId === agencyId
        )) &&
      (positionFilters.length === 0 || positionFilters.includes(position)) &&
      (departmentFilters.length === 0 ||
        departmentFilters.includes(department)) &&
      (statusFilters.length === 0 || statusFilters.includes(employee.status)) &&
      isDateInRange(employee.hiredOn, hiredFrom, hiredTo)
    )
  })
  const linkedFilters = [
    {
      id: scopedPositionId,
      rows: referenceData.positions,
      label: t("employees.position"),
    },
    {
      id: scopedDepartmentId,
      rows: referenceData.departments,
      label: t("employees.department"),
    },
    {
      id: scopedLocationId,
      rows: referenceData.workLocations,
      label: t("employees.workLocation"),
    },
  ].filter((filter) => filter.id !== undefined)
  const hasEmployeeFilters =
    linkedFilters.length > 0 ||
    engagementFilters.length > 0 ||
    agencyId !== undefined ||
    Boolean(query.trim()) ||
    positionFilters.length > 0 ||
    departmentFilters.length > 0 ||
    statusFilters.length > 0 ||
    Boolean(hiredFrom || hiredTo)
  const columns = useMemo<Array<ColumnDef<DataTableFeatures, Employee>>>(
    () => [
      {
        accessorKey: "status",
        header: t("employees.status"),
        cell: ({ row }) => {
          const { status } = row.original
          const label = t(`employees.statuses.${status}`)

          return (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  role="img"
                  aria-label={label}
                  tabIndex={0}
                  className="inline-flex rounded-sm align-middle focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <EmployeeStatusIcon status={status} />
                </span>
              </TooltipTrigger>
              <TooltipContent>{label}</TooltipContent>
            </Tooltip>
          )
        },
      },
      {
        id: "employee",
        header: t("employees.employee"),
        accessorFn: (employee) => `${employee.firstName} ${employee.lastName}`,
        cell: ({ row }) => (
          <Link
            className="font-medium underline decoration-muted-foreground/60 underline-offset-4 transition-colors hover:text-primary hover:decoration-primary focus-visible:text-primary focus-visible:decoration-primary"
            to="/employees/$employeeId"
            params={{ employeeId: String(row.original.id) }}
          >
            {row.original.firstName} {row.original.lastName}
          </Link>
        ),
      },
      {
        accessorKey: "position",
        header: t("employees.position"),
        cell: ({ row }) => {
          const { position, positionId } = row.original
          const reference = referenceData.positions.find(
            (item) => item.id === positionId
          )
          return (
            <ReferenceBadge
              name={position}
              color={reference?.color}
              archivedLabel={
                positionId !== null && !reference
                  ? t("ui.records.archived")
                  : undefined
              }
            />
          )
        },
      },
      {
        accessorKey: "department",
        header: t("employees.department"),
        cell: ({ row }) => {
          const { department, departmentId } = row.original
          const reference = referenceData.departments.find(
            (item) => item.id === departmentId
          )
          return (
            <ReferenceBadge
              name={department}
              color={reference?.color}
              archivedLabel={
                departmentId !== null && !reference
                  ? t("ui.records.archived")
                  : undefined
              }
            />
          )
        },
      },
      {
        id: "engagement",
        header: t("agencyWork.engagement"),
        accessorFn: (employee) => {
          const current = assignmentByEmployee.get(employee.id) ?? []
          if (!current.length) return t("agencyWork.unassigned")
          return [
            ...new Set(
              current.map((item) => item.agencyName ?? t("agencyWork.internal"))
            ),
          ].join(", ")
        },
      },
      {
        id: "hiredOn",
        header: t("employees.hiredOn"),
        accessorFn: (employee) => employee.hiredOn?.getTime() ?? 0,
        cell: ({ row }) => formatDate(row.original.hiredOn),
      },
      {
        id: "actions",
        header: t("employees.actions"),
        enableSorting: false,
        cell: ({ row }) => (
          <DataTableRowActions
            label={t("common.actionsFor", {
              item: `${row.original.firstName} ${row.original.lastName}`,
            })}
          >
            <DropdownMenuItem onSelect={() => editEmployee(row.original)}>
              <Pencil aria-hidden="true" />
              {t("common.edit")}
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <UserRoundCog aria-hidden="true" />
                {t("employees.status")}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup value={row.original.status}>
                  {employeeStatuses.map((status) => (
                    <DropdownMenuRadioItem
                      key={status}
                      value={status}
                      onSelect={() => {
                        if (status !== row.original.status) {
                          void changeStatus(row.original.id, status)
                        }
                      }}
                    >
                      <EmployeeStatusIcon status={status} />
                      {t(`employees.statuses.${status}`)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DataTableDestructiveAction
              label={t("common.delete")}
              title={t("common.moveToArchivesTitle", {
                item: `${row.original.firstName} ${row.original.lastName}`,
              })}
              description={t("common.moveToArchivesDescription")}
              cancelLabel={t("common.cancel")}
              confirmLabel={t("common.delete")}
              onConfirm={() => archiveEmployee(row.original.id)}
            />
          </DataTableRowActions>
        ),
      },
    ],
    [assignmentByEmployee, changeStatus, i18n.language, referenceData, t]
  )
  if (isEmployeeDetailRoute) return <Outlet />

  return (
    <>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
        <header className="space-y-1">
          <p className="text-sm text-muted-foreground">
            {t("employees.eyebrow")}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            {t("employees.title")}
          </h1>
          <p className="text-muted-foreground">{t("employees.description")}</p>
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
              aria-label={t("employees.search")}
              placeholder={t("employees.search")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          }
          actions={
            <>
              <Button onClick={() => setDialogOpen(true)}>
                {t("employees.add")}
              </Button>
            </>
          }
        >
          {linkedFilters.map(({ id, rows, label }) => (
            <span key={label} className="text-sm text-muted-foreground">
              {rows.find((item) => item.id === id)?.name ?? label}
            </span>
          ))}
          <DataTableMultiSelectFilter
            label={t("agencyWork.engagement")}
            searchPlaceholder={t("common.filterSearch")}
            emptyMessage={t("common.noFilterOptions")}
            clearLabel={t("common.clearFilters")}
            options={engagementOptions.map((value) => ({
              value,
              label: t(`agencyWork.${value}`),
            }))}
            value={engagementFilters}
            onChange={setEngagementFilters}
          />
          <select
            aria-label={t("agencyWork.agency")}
            className="h-9 max-w-full rounded-md border bg-background px-2 text-sm"
            value={agencyId ?? ""}
            onChange={(event) =>
              void navigate({
                search: (previous) => ({
                  ...previous,
                  agencyId: readReferenceId(event.target.value),
                }),
              })
            }
          >
            <option value="">{t("agencyWork.allAgencies")}</option>
            {agencyId !== undefined && !workerAgencyOptions.has(agencyId) && (
              <option value={agencyId}>{t("agencyWork.agency")}</option>
            )}
            {[...workerAgencyOptions].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <DataTableMultiSelectFilter
            label={t("employees.position")}
            searchPlaceholder={t("common.filterSearch")}
            emptyMessage={t("common.noFilterOptions")}
            clearLabel={t("common.clearFilters")}
            options={positionOptions}
            value={positionFilters}
            onChange={setPositionFilters}
          />
          <DataTableMultiSelectFilter
            label={t("employees.department")}
            searchPlaceholder={t("common.filterSearch")}
            emptyMessage={t("common.noFilterOptions")}
            clearLabel={t("common.clearFilters")}
            options={departmentOptions}
            value={departmentFilters}
            onChange={setDepartmentFilters}
          />
          <DataTableMultiSelectFilter
            label={t("employees.status")}
            searchPlaceholder={t("common.filterSearch")}
            emptyMessage={t("common.noFilterOptions")}
            clearLabel={t("common.clearFilters")}
            options={statusOptions}
            value={statusFilters}
            onChange={setStatusFilters}
          />
          <DataTableDateRangeFilter
            label={t("employees.hiredOn")}
            fromLabel={t("common.from")}
            toLabel={t("common.to")}
            from={hiredFrom}
            to={hiredTo}
            onFromChange={setHiredFrom}
            onToChange={setHiredTo}
          />
          {hasEmployeeFilters && (
            <DataTableClearFilters
              label={t("common.clearFilters")}
              onClick={() => {
                setQuery("")
                setPositionFilters([])
                setDepartmentFilters([])
                setStatusFilters([])
                setHiredFrom("")
                setHiredTo("")
                setEngagementFilters([])
                void navigate({ search: {} })
              }}
            />
          )}
        </DataTableToolbar>
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open)
            if (!open) setEditingEmployee(null)
          }}
        >
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle>
                {editingEmployee ? t("common.edit") : t("employees.addTitle")}
              </DialogTitle>
              <DialogDescription>
                {t("employees.requiredHint")}
              </DialogDescription>
            </DialogHeader>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <section className="rounded-xl border bg-card p-5 shadow-sm">
              <div className="mb-5">
                <h2 className="text-lg font-medium">
                  {t("employees.addTitle")}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t("employees.requiredHint")}
                </p>
              </div>
              <form
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                onSubmit={handleCreate}
              >
                <Field label={t("employees.firstName")} required>
                  <Input
                    name="firstName"
                    autoComplete="given-name"
                    defaultValue={editingEmployee?.firstName ?? ""}
                    required
                  />
                </Field>
                <Field label={t("employees.lastName")} required>
                  <Input
                    name="lastName"
                    autoComplete="family-name"
                    defaultValue={editingEmployee?.lastName ?? ""}
                    required
                  />
                </Field>
                <Field label={t("employees.employeeNumber")}>
                  <Input
                    name="employeeNumber"
                    defaultValue={editingEmployee?.employeeNumber ?? ""}
                  />
                </Field>
                <Field label={t("employees.email")}>
                  <Input
                    name="email"
                    type="email"
                    autoComplete="email"
                    defaultValue={editingEmployee?.email ?? ""}
                  />
                </Field>
                <Field label={t("employees.phone")}>
                  <Input
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    defaultValue={editingEmployee?.phone ?? ""}
                  />
                </Field>
                <Field label={t("employees.hiredOn")}>
                  <Input
                    name="hiredOn"
                    type="date"
                    defaultValue={
                      editingEmployee?.hiredOn?.toISOString().slice(0, 10) ?? ""
                    }
                  />
                </Field>
                <Field label={t("employees.position")}>
                  <ReferenceSelect
                    name="positionId"
                    items={referenceData.positions}
                    selectedId={editingEmployee?.positionId ?? null}
                    selectedLabel={editingEmployee?.position ?? null}
                    archivedReferenceLabel={t("ui.records.archivedReference")}
                    archivedLabel={t("ui.records.archived")}
                  />
                </Field>
                <Field label={t("employees.department")}>
                  <ReferenceSelect
                    name="departmentId"
                    items={referenceData.departments}
                    selectedId={editingEmployee?.departmentId ?? null}
                    selectedLabel={editingEmployee?.department ?? null}
                    archivedReferenceLabel={t("ui.records.archivedReference")}
                    archivedLabel={t("ui.records.archived")}
                  />
                </Field>
                <Field label={t("employees.workLocation")}>
                  <ReferenceSelect
                    name="workLocationId"
                    items={referenceData.workLocations}
                    selectedId={editingEmployee?.workLocationId ?? null}
                    selectedLabel={editingEmployee?.workLocation ?? null}
                    archivedReferenceLabel={t("ui.records.archivedReference")}
                    archivedLabel={t("ui.records.archived")}
                  />
                </Field>
                {!editingEmployee && (
                  <Field label={t("employees.status")}>
                    <select
                      name="status"
                      defaultValue="active"
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    >
                      {employeeStatuses.map((status) => (
                        <option key={status} value={status}>
                          {t(`employees.statuses.${status}`)}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <div className="flex items-end sm:col-span-2 lg:col-span-3">
                  {error && (
                    <p
                      role="alert"
                      className="text-sm text-destructive sm:col-span-2 lg:col-span-3"
                    >
                      {error}
                    </p>
                  )}
                  <Button type="submit" disabled={saving}>
                    {saving ? t("common.saving") : t("employees.add")}
                  </Button>
                </div>
              </form>
            </section>
          </DialogContent>
        </Dialog>

        {loading ? (
          <DataTableCard>
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">
              {t("common.loading")}
            </p>
          </DataTableCard>
        ) : (
          <DataTable
            className="whitespace-nowrap [&_[data-slot=badge]]:whitespace-nowrap [&_td]:px-4 [&_th]:px-4"
            columns={columns}
            data={filteredEmployees}
            searchValue={query}
            searchLocale={i18n.language}
            getSearchText={(employee) =>
              [
                employee.firstName,
                employee.lastName,
                employee.employeeNumber,
                employee.email,
                employee.phone,
                t(`employees.statuses.${employee.status}`),
                employee.position,
                employee.department,
                employee.workLocation,
              ].join(" ")
            }
            emptyMessage={t("employees.empty")}
          />
        )}
      </main>
      <Outlet />
    </>
  )
}

function EmployeeStatusIcon({ status }: { status: EmployeeStatus }) {
  const { icon: Icon, color } = employeeStatusAppearance[status]
  return <Icon aria-hidden="true" className={`size-4 ${color}`} />
}

function Field({
  label,
  required,
  children,
}: {
  label: string
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">
        {label}
        {required && <span className="ml-1 text-destructive">*</span>}
      </span>
      {children}
    </label>
  )
}

function optionalValue(data: FormData, key: string) {
  const value = String(data.get(key) ?? "").trim()
  return value || undefined
}

function optionalId(data: FormData, key: string) {
  const value = String(data.get(key) ?? "")
  return value ? Number(value) : null
}

function ReferenceSelect({
  name,
  items,
  selectedId,
  selectedLabel,
  archivedReferenceLabel,
  archivedLabel,
}: {
  name: string
  items: Array<{ id: number; name: string }>
  selectedId: number | null
  selectedLabel: string | null
  archivedReferenceLabel: string
  archivedLabel: string
}) {
  return (
    <select
      name={name}
      defaultValue={selectedId === null ? "" : String(selectedId)}
      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
    >
      <option value="">—</option>
      {selectedId !== null && !items.some((item) => item.id === selectedId) && (
        <option value={selectedId}>
          {selectedLabel ?? archivedReferenceLabel} ({archivedLabel})
        </option>
      )}
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
    </select>
  )
}

function parseEmployeeStatus(value: FormDataEntryValue | null): EmployeeStatus {
  switch (value) {
    case "on_leave":
    case "suspended":
    case "departed":
      return value
    case "active":
    default:
      return "active"
  }
}
