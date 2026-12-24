import { useEffect, useMemo, useState } from "react"
import { Outlet, createFileRoute, useRouterState } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { useTranslation } from "react-i18next"
import { Pencil, UserRoundCog } from "lucide-react"
import { Button } from "@electron-template/ui/components/button"
import { Input } from "@electron-template/ui/components/input"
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
import { EmployeeLink } from "@/components/employee-link"
import { isCurrentAssignment, readReferenceId } from "@/lib/agency-assignments"
import { getORPCClient, initORPC } from "@/lib/orpc"

import {
  EmployeeStatusIcon,
  employeeStatuses,
} from "@/components/employee-status-icon"
import type { EmployeeStatus } from "@/components/employee-status-icon"
import { EmployeeFormDialog } from "@/components/employee-form-dialog"
import type { Employee } from "@/components/employee-form-dialog"

type ColoredReference = { id: number; name: string; color: string }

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
          <EmployeeLink
            employeeId={row.original.id}
            name={`${row.original.firstName} ${row.original.lastName}`}
          />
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
        <EmployeeFormDialog
          editingEmployee={editingEmployee}
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open)
            if (!open) setEditingEmployee(null)
          }}
          onSaved={() => void loadEmployees()}
          referenceData={referenceData}
        />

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
