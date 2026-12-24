import type { FormEvent } from "react"
import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { useTranslation } from "react-i18next"
import {
  CalendarClock,
  CircleCheck,
  CircleDashed,
  CircleMinus,
  History,
  Pencil,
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
import { DropdownMenuItem } from "@electron-template/ui/components/dropdown-menu"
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
} from "@/components/data-table"
import type {
  DataTableFeatures,
  DataTableFilterOption,
} from "@/components/data-table.types"
import { getORPCClient, initORPC } from "@/lib/orpc"
import { EmployeeLink } from "@/components/employee-link"
import { ReferenceBadge } from "@/components/reference-badge"
import { endsWithin30Days, readReferenceId } from "@/lib/agency-assignments"

type Employee = {
  id: number
  firstName: string
  lastName: string
  status: string
}
type ContractType = {
  id: number
  name: string
  color: string
  isFixedTerm: boolean
}
type ContractStatus =
  | "draft"
  | "scheduled"
  | "active"
  | "completed"
  | "terminated_early"
const contractStatusAppearance = {
  draft: { icon: CircleDashed, color: "text-slate-500 dark:text-slate-400" },
  scheduled: {
    icon: CalendarClock,
    color: "text-blue-600 dark:text-blue-400",
  },
  active: { icon: CircleCheck, color: "text-emerald-600 dark:text-emerald-400" },
  completed: { icon: CircleCheck, color: "text-slate-500 dark:text-slate-400" },
  terminated_early: {
    icon: CircleMinus,
    color: "text-red-600 dark:text-red-400",
  },
}
type Contract = {
  id: number
  employeeId: number
  employeeFirstName: string
  employeeLastName: string
  employeeArchivedAt: Date | null
  contractTypeId: number
  contractTypeName: string
  agencyId: number | null
  agencyName: string | null
  agencyArchivedAt: Date | null
  status: ContractStatus
  startsOn: Date
  endsOn: Date | null
  terminatedOn: Date | null
  contractReference: string | null
  notes: string | null
}
type StatusHistoryEntry = {
  id: number
  eventType: string
  previousStatus: ContractStatus | null
  newStatus: ContractStatus | null
  occurredAt: Date | string
}

export const Route = createFileRoute("/_app/contracts")({
  validateSearch: (
    search: Record<string, unknown>
  ): {
    agencyId?: number
    endsSoon?: boolean
    activeTypeId?: number
  } => ({
    agencyId: readReferenceId(search.agencyId),
    endsSoon: search.endsSoon === true ? true : undefined,
    activeTypeId: readReferenceId(search.activeTypeId),
  }),
  component: ContractsPage,
})

function ContractsPage() {
  const { t, i18n } = useTranslation()
  const { agencyId, endsSoon, activeTypeId } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [employees, setEmployees] = useState<Array<Employee>>([])
  const [contractTypes, setContractTypes] = useState<Array<ContractType>>([])
  const [agencies, setAgencies] = useState<
    Array<{ id: number; name: string; color?: string | null }>
  >([])
  const [selectedAgencyId, setSelectedAgencyId] = useState("")
  const [contracts, setContracts] = useState<Array<Contract>>([])
  const [editingContract, setEditingContract] = useState<Contract | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [newTypeName, setNewTypeName] = useState("")
  const [newTypeIsFixedTerm, setNewTypeIsFixedTerm] = useState(false)
  const [selectedContractTypeId, setSelectedContractTypeId] = useState("")
  const [creatingType, setCreatingType] = useState(false)
  const [terminatingId, setTerminatingId] = useState<number | null>(null)
  const [terminationDate, setTerminationDate] = useState("")
  const [query, setQuery] = useState("")
  const [statusFilters, setStatusFilters] = useState<Array<string>>([])
  const [employeeFilters, setEmployeeFilters] = useState<Array<string>>([])
  const [typeFilters, setTypeFilters] = useState<Array<string>>([])
  const [periodFrom, setPeriodFrom] = useState("")
  const [periodTo, setPeriodTo] = useState("")
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(
    null
  )
  const [historyByContract, setHistoryByContract] = useState<
    Partial<Record<number, Array<StatusHistoryEntry>>>
  >({})
  const [error, setError] = useState("")
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)

  const refreshLists = async () => {
    try {
      await initORPC()
      const client = getORPCClient()
      const [typeRows, contractRows] = await Promise.all([
        client.listContractTypes(),
        client.listContracts(),
      ])
      const historyIds = Object.keys(historyByContract).map(Number)
      const historyRows = await Promise.all(
        historyIds.map(async (id) => {
          const entries = await client.listContractStatusHistory({ id })
          return [
            id,
            entries.map((entry) => ({
              ...entry,
              eventType: entry.eventType,
              previousStatus:
                entry.previousStatus === null
                  ? null
                  : parseContractStatus(entry.previousStatus),
              newStatus: entry.newStatus
                ? parseContractStatus(entry.newStatus)
                : null,
            })),
          ] as const
        })
      )
      setContractTypes(typeRows)
      setContracts(contractRows)
      setHistoryByContract(Object.fromEntries(historyRows))
      setRefreshFailed(false)
    } catch {
      setRefreshFailed(true)
    }
  }

  const loadData = async () => {
    setLoading(true)
    setError("")
    try {
      await initORPC()
      const client = getORPCClient()
      const [employeeRows, typeRows, contractRows, references] =
        await Promise.all([
          client.listEmployees(),
          client.listContractTypes(),
          client.listContracts(),
          client.listReferenceData(),
        ])
      setEmployees(employeeRows)
      setContractTypes(typeRows)
      setContracts(contractRows)
      setAgencies(references.agencies)
    } catch {
      setError(t("contracts.loadFailed"))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const handleSaveContract = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setSaving(true)
    setError("")
    try {
      await initORPC()
      const client = getORPCClient()
      const input = {
        employeeId: Number(data.get("employeeId")),
        contractTypeId: Number(data.get("contractTypeId")),
        agencyId: selectedAgencyId ? Number(selectedAgencyId) : null,
        startsOn: String(data.get("startsOn") ?? ""),
        endsOn: optionalValue(data, "endsOn"),
        contractReference: optionalValue(data, "contractReference"),
        notes: optionalValue(data, "notes"),
      }
      if (editingContract) {
        await client.updateContract({ ...input, id: editingContract.id })
      } else {
        const created = await client.createContract({
          ...input,
          saveAsDraft: data.get("saveAsDraft") === "on",
        })
        const employee = employees.find((row) => row.id === created.employeeId)
        const contractType = contractTypes.find(
          (row) => row.id === created.contractTypeId
        )
        if (employee && contractType) {
          setContracts((current) => [
            {
              ...created,
              employeeFirstName: employee.firstName,
              employeeLastName: employee.lastName,
              employeeArchivedAt: null,
              contractTypeName: contractType.name,
              agencyName:
                agencies.find((item) => item.id === created.agencyId)?.name ??
                null,
              agencyArchivedAt: null,
            },
            ...current,
          ])
        }
      }
    } catch {
      setError(t("contracts.saveFailed"))
      setSaving(false)
      return
    }
    form.reset()
    setDialogOpen(false)
    setEditingContract(null)
    setSelectedContractTypeId("")
    setSelectedAgencyId("")
    setSaving(false)
    await refreshLists()
  }

  const handleCreateType = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setCreatingType(true)
    setError("")
    let createdTypeId: number
    try {
      await initORPC()
      const client = getORPCClient()
      const created = await client.createContractType({
        name: newTypeName.trim(),
        isFixedTerm: newTypeIsFixedTerm,
      })
      createdTypeId = created.id
      setContractTypes((current) => [...current, created])
    } catch {
      setError(t("contracts.typeSaveFailed"))
      setCreatingType(false)
      return
    }
    setSelectedContractTypeId(String(createdTypeId))
    setNewTypeName("")
    setNewTypeIsFixedTerm(false)
    setCreatingType(false)
    await refreshLists()
  }

  const handleTerminate = async (
    event: FormEvent<HTMLFormElement>,
    contractId: number
  ) => {
    event.preventDefault()
    setError("")
    try {
      await initORPC()
      const client = getORPCClient()
      const updated = await client.terminateContractEarly({
        id: contractId,
        terminatedOn: terminationDate,
      })
      setContracts((current) =>
        current.map((contract) =>
          contract.id === updated.id
            ? {
                ...contract,
                status: "terminated_early",
                terminatedOn: updated.terminatedOn,
              }
            : contract
        )
      )
    } catch {
      setError(t("contracts.terminationFailed"))
      return
    }
    setTerminatingId(null)
    setTerminationDate("")
    await refreshLists()
  }

  const handleActivate = async (contractId: number) => {
    setError("")
    try {
      await initORPC()
      const client = getORPCClient()
      const updated = await client.activateDraftContract({ id: contractId })
      setContracts((current) =>
        current.map((contract) =>
          contract.id === updated.id
            ? { ...contract, status: updated.status }
            : contract
        )
      )
    } catch {
      setError(t("contracts.activationFailed"))
      return
    }
    await refreshLists()
  }

  const archiveContract = async (contractId: number) => {
    try {
      await initORPC()
      await getORPCClient().archiveRecord({ type: "contract", id: contractId })
      setContracts((current) =>
        current.filter((contract) => contract.id !== contractId)
      )
    } catch {
      setError(t("common.error"))
    }
  }

  const toggleHistory = async (contractId: number) => {
    if (expandedHistoryId === contractId) {
      setExpandedHistoryId(null)
      return
    }
    setExpandedHistoryId(contractId)
    if (historyByContract[contractId]) return
    try {
      await initORPC()
      const client = getORPCClient()
      const entries = await client.listContractStatusHistory({ id: contractId })
      const parsedEntries = entries.map(parseStatusHistoryEntry)
      setHistoryByContract((current) => ({
        ...current,
        [contractId]: parsedEntries,
      }))
    } catch {
      setError(t("contracts.historyFailed"))
    }
  }

  const formatDate = (date: Date | string | null) => {
    if (!date) return "—"
    return new Intl.DateTimeFormat(i18n.language, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(date))
  }
  const selectedContractType = contractTypes.find(
    (type) => String(type.id) === selectedContractTypeId
  )
  const employeeOptions: Array<DataTableFilterOption> = [
    ...new Map(
      contracts.map((contract) => [
        String(contract.employeeId),
        {
          value: String(contract.employeeId),
          label: `${contract.employeeFirstName} ${contract.employeeLastName}`,
        },
      ])
    ).values(),
  ].sort((left, right) => left.label.localeCompare(right.label, i18n.language))
  const contractTypeOptions: Array<DataTableFilterOption> = [
    ...new Map(
      contracts.map((contract) => [
        String(contract.contractTypeId),
        {
          value: String(contract.contractTypeId),
          label: contract.contractTypeName,
        },
      ])
    ).values(),
  ].sort((left, right) => left.label.localeCompare(right.label, i18n.language))
  const statusOptions: Array<DataTableFilterOption> = (
    ["draft", "scheduled", "active", "completed", "terminated_early"] as const
  ).map((status) => ({
    value: status,
    label: t(`contracts.statuses.${status}`),
  }))
  const filteredContracts = contracts.filter((contract) => {
    if (
      activeTypeId !== undefined &&
      (contract.contractTypeId !== activeTypeId || contract.status !== "active")
    )
      return false
    if (agencyId !== undefined && contract.agencyId !== agencyId) return false
    if (endsSoon && !endsWithin30Days(contract)) return false
    const periodEnd = contract.terminatedOn ?? contract.endsOn
    const periodMatches =
      (!periodFrom ||
        (periodEnd !== null && dateInputValue(periodEnd) >= periodFrom) ||
        (periodEnd === null && contract.status !== "completed")) &&
      (!periodTo || dateInputValue(contract.startsOn) <= periodTo)
    return (
      (employeeFilters.length === 0 ||
        employeeFilters.includes(String(contract.employeeId))) &&
      (typeFilters.length === 0 ||
        typeFilters.includes(String(contract.contractTypeId))) &&
      (statusFilters.length === 0 || statusFilters.includes(contract.status)) &&
      periodMatches
    )
  })
  const hasContractFilters =
    activeTypeId !== undefined ||
    agencyId !== undefined ||
    Boolean(endsSoon) ||
    Boolean(query.trim()) ||
    employeeFilters.length > 0 ||
    typeFilters.length > 0 ||
    statusFilters.length > 0 ||
    Boolean(periodFrom || periodTo)
  const columns: Array<ColumnDef<DataTableFeatures, Contract>> = [
    {
      id: "status",
      header: t("contracts.status"),
      accessorFn: (contract) => t(`contracts.statuses.${contract.status}`),
      cell: ({ row }) => {
        const label = t(`contracts.statuses.${row.original.status}`)
        const { icon: Icon, color } =
          contractStatusAppearance[row.original.status]
        return (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                role="img"
                aria-label={label}
                tabIndex={0}
                className="inline-flex rounded-sm align-middle focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Icon aria-hidden="true" className={`size-4 ${color}`} />
              </span>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        )
      },
    },
    {
      id: "employee",
      header: t("contracts.employee"),
      accessorFn: (contract) =>
        `${contract.employeeLastName} ${contract.employeeFirstName}`,
      cell: ({ row }) => (
        <EmployeeLink
          employeeId={row.original.employeeId}
          name={`${row.original.employeeFirstName} ${row.original.employeeLastName}`}
        />
      ),
    },
    {
      accessorKey: "contractTypeName",
      header: t("contracts.contractType"),
      cell: ({ row }) => {
        const contractType = contractTypes.find(
          (item) => item.id === row.original.contractTypeId
        )
        return (
          <ReferenceBadge
            name={row.original.contractTypeName}
            color={contractType?.color}
          />
        )
      },
    },
    {
      accessorKey: "agencyName",
      header: t("agencyWork.agency"),
      cell: ({ row }) => {
        const agency = agencies.find(
          (item) => item.id === row.original.agencyId
        )
        return row.original.agencyName ? (
          <ReferenceBadge
            name={row.original.agencyName}
            color={agency?.color ?? undefined}
            archivedLabel={
              row.original.agencyArchivedAt
                ? t("ui.records.archived")
                : undefined
            }
          />
        ) : (
          <ReferenceBadge name={t("agencyWork.internal")} />
        )
      },
    },
    {
      id: "period",
      header: t("contracts.period"),
      accessorFn: (contract) => contract.startsOn.getTime(),
      cell: ({ row }) => (
        <span className="whitespace-nowrap">
          {formatDate(row.original.startsOn)} –{" "}
          {formatDate(row.original.terminatedOn ?? row.original.endsOn)}
        </span>
      ),
    },

    {
      accessorKey: "contractReference",
      header: t("contracts.reference"),
      cell: ({ getValue }) => (
        <span className="text-muted-foreground">
          {getValue<string | null>() || "—"}
        </span>
      ),
    },
    {
      id: "actions",
      header: t("contracts.actions"),
      enableSorting: false,
      cell: ({ row }) => {
        const contract = row.original
        return terminatingId === contract.id ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => void handleTerminate(event, contract.id)}
          >
            <Input
              aria-label={t("contracts.terminationDate")}
              type="date"
              min={dateInputValue(contract.startsOn)}
              value={terminationDate}
              onChange={(event) => setTerminationDate(event.target.value)}
              required
            />
            <Button type="submit" size="sm" disabled={!terminationDate}>
              {t("contracts.confirmTermination")}
            </Button>
          </form>
        ) : (
          <DataTableRowActions
            label={t("common.actionsFor", {
              item: `${contract.employeeFirstName} ${contract.employeeLastName}`,
            })}
          >
            <DropdownMenuItem
              onSelect={() => {
                setError("")
                setEditingContract(contract)
                setSelectedContractTypeId(String(contract.contractTypeId))
                setSelectedAgencyId(
                  contract.agencyId === null ? "" : String(contract.agencyId)
                )
                setDialogOpen(true)
              }}
            >
              <Pencil aria-hidden="true" />
              {t("common.edit")}
            </DropdownMenuItem>
            {contract.status === "draft" && (
              <DropdownMenuItem
                onSelect={() => void handleActivate(contract.id)}
              >
                <CircleCheck aria-hidden="true" />
                {t("contracts.activate")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => void toggleHistory(contract.id)}>
              <History aria-hidden="true" />
              {t("contracts.history")}
            </DropdownMenuItem>
            <DataTableDestructiveAction
              label={t("common.delete")}
              title={t("common.moveToArchivesTitle", {
                item: `${contract.contractTypeName} — ${contract.employeeFirstName} ${contract.employeeLastName}`,
              })}
              description={t("common.moveToArchivesDescription")}
              cancelLabel={t("common.cancel")}
              confirmLabel={t("common.delete")}
              onConfirm={() => archiveContract(contract.id)}
            />
            {contract.status === "active" && (
              <DropdownMenuItem
                onSelect={() => {
                  setTerminatingId(contract.id)
                  setTerminationDate(
                    laterDate(
                      dateInputValue(contract.startsOn),
                      new Date().toISOString().slice(0, 10)
                    )
                  )
                }}
              >
                <CalendarClock aria-hidden="true" />
                {t("contracts.terminateEarly")}
              </DropdownMenuItem>
            )}
          </DataTableRowActions>
        )
      },
    },
  ]

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">
          {t("contracts.eyebrow")}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("contracts.title")}
        </h1>
        <p className="text-muted-foreground">{t("contracts.description")}</p>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {refreshFailed && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          <span>{t("contracts.refreshFailed")}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void refreshLists()}
          >
            {t("contracts.retryRefresh")}
          </Button>
        </div>
      )}

      <DataTableToolbar
        search={
          <Input
            aria-label={t("contracts.search")}
            placeholder={t("contracts.search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        }
        actions={
          <>
            <Button
              onClick={() => {
                setEditingContract(null)
                setSelectedContractTypeId("")
                setSelectedAgencyId("")
                setDialogOpen(true)
              }}
            >
              {t("contracts.add")}
            </Button>
          </>
        }
      >
        <DataTableMultiSelectFilter
          label={t("contracts.employee")}
          searchPlaceholder={t("common.filterSearch")}
          emptyMessage={t("common.noFilterOptions")}
          clearLabel={t("common.clearFilters")}
          options={employeeOptions}
          value={employeeFilters}
          onChange={setEmployeeFilters}
        />
        <DataTableMultiSelectFilter
          label={t("contracts.contractType")}
          searchPlaceholder={t("common.filterSearch")}
          emptyMessage={t("common.noFilterOptions")}
          clearLabel={t("common.clearFilters")}
          options={contractTypeOptions}
          value={typeFilters}
          onChange={setTypeFilters}
        />
        <DataTableMultiSelectFilter
          label={t("contracts.filterStatus")}
          searchPlaceholder={t("common.filterSearch")}
          emptyMessage={t("common.noFilterOptions")}
          clearLabel={t("common.clearFilters")}
          options={statusOptions}
          value={statusFilters}
          onChange={setStatusFilters}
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
          {agencyId !== undefined &&
            !agencies.some((agency) => agency.id === agencyId) && (
              <option value={agencyId}>
                {contracts.find((contract) => contract.agencyId === agencyId)
                  ?.agencyName ?? t("agencyWork.agency")}
              </option>
            )}
          {agencies.map((agency) => (
            <option key={agency.id} value={agency.id}>
              {agency.name}
            </option>
          ))}
        </select>
        {endsSoon && (
          <span className="text-sm text-muted-foreground">
            {t("agencyWork.endsSoon")}
          </span>
        )}
        {activeTypeId !== undefined && (
          <span className="text-sm text-muted-foreground">
            {contractTypes.find((type) => type.id === activeTypeId)?.name ??
              t("contracts.contractType")}
            {" · "}
            {t("contracts.statuses.active")}
          </span>
        )}
        <DataTableDateRangeFilter
          label={t("contracts.period")}
          fromLabel={t("common.from")}
          toLabel={t("common.to")}
          from={periodFrom}
          to={periodTo}
          onFromChange={setPeriodFrom}
          onToChange={setPeriodTo}
        />
        {hasContractFilters && (
          <DataTableClearFilters
            label={t("common.clearFilters")}
            onClick={() => {
              setQuery("")
              setEmployeeFilters([])
              setTypeFilters([])
              setStatusFilters([])
              setPeriodFrom("")
              setPeriodTo("")
              void navigate({ search: {} })
            }}
          />
        )}
      </DataTableToolbar>
      <Dialog
        open={dialogOpen}
        onOpenChange={(nextOpen) => {
          setDialogOpen(nextOpen)
          if (!nextOpen) {
            setEditingContract(null)
            setSelectedContractTypeId("")
          }
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              {editingContract
                ? t("contracts.editTitle")
                : t("contracts.addTitle")}
            </DialogTitle>
            <DialogDescription>{t("contracts.requiredHint")}</DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <section className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="mb-5">
              <h2 className="text-lg font-medium">
                {editingContract
                  ? t("contracts.editTitle")
                  : t("contracts.addTitle")}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t("contracts.requiredHint")}
              </p>
            </div>
            {employees.length === 0 && !editingContract && !loading ? (
              <p className="rounded-md bg-muted px-4 py-3 text-sm">
                {t("contracts.addEmployeeFirst")}
              </p>
            ) : (
              <form
                key={editingContract?.id ?? "new-contract"}
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                onSubmit={handleSaveContract}
              >
                <Field label={t("contracts.employee")} required>
                  <select
                    name="employeeId"
                    required
                    defaultValue={
                      editingContract ? String(editingContract.employeeId) : ""
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="" disabled>
                      {t("contracts.selectEmployee")}
                    </option>
                    {editingContract &&
                      !employees.some(
                        (employee) => employee.id === editingContract.employeeId
                      ) && (
                        <option value={editingContract.employeeId}>
                          {editingContract.employeeFirstName}{" "}
                          {editingContract.employeeLastName}
                        </option>
                      )}
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.firstName} {employee.lastName}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("contracts.contractType")} required>
                  <select
                    name="contractTypeId"
                    required
                    value={selectedContractTypeId}
                    onChange={(event) =>
                      setSelectedContractTypeId(event.target.value)
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="" disabled>
                      {t("contracts.selectContractType")}
                    </option>
                    {editingContract &&
                      !contractTypes.some(
                        (contractType) =>
                          contractType.id === editingContract.contractTypeId
                      ) && (
                        <option value={editingContract.contractTypeId}>
                          {editingContract.contractTypeName}
                        </option>
                      )}
                    {contractTypes.map((contractType) => (
                      <option key={contractType.id} value={contractType.id}>
                        {contractType.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("agencyWork.engagement")}>
                  <select
                    className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                    value={selectedAgencyId}
                    onChange={(event) =>
                      setSelectedAgencyId(event.target.value)
                    }
                  >
                    <option value="">{t("agencyWork.internal")}</option>
                    {editingContract?.agencyId &&
                      !agencies.some(
                        (agency) => agency.id === editingContract.agencyId
                      ) && (
                        <option value={editingContract.agencyId}>
                          {editingContract.agencyName} ·{" "}
                          {t("ui.records.archived")}
                        </option>
                      )}
                    {agencies.map((agency) => (
                      <option key={agency.id} value={agency.id}>
                        {agency.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("contracts.startsOn")} required>
                  <Input
                    name="startsOn"
                    type="date"
                    defaultValue={
                      editingContract
                        ? dateInputValue(editingContract.startsOn)
                        : ""
                    }
                    required
                  />
                </Field>
                <Field
                  label={t("contracts.endsOn")}
                  hint={
                    selectedContractType?.isFixedTerm || selectedAgencyId
                      ? t("contracts.endsOnRequired")
                      : t("contracts.endsOnHint")
                  }
                >
                  <Input
                    name="endsOn"
                    type="date"
                    defaultValue={
                      editingContract?.endsOn
                        ? dateInputValue(editingContract.endsOn)
                        : ""
                    }
                    required={
                      selectedContractType?.isFixedTerm ||
                      Boolean(selectedAgencyId)
                    }
                  />
                </Field>
                <Field label={t("contracts.reference")}>
                  <Input
                    name="contractReference"
                    defaultValue={editingContract?.contractReference ?? ""}
                  />
                </Field>
                <Field label={t("contracts.notes")}>
                  <Input
                    name="notes"
                    defaultValue={editingContract?.notes ?? ""}
                  />
                </Field>
                {!editingContract && (
                  <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-3">
                    <input
                      name="saveAsDraft"
                      type="checkbox"
                      className="size-4 rounded border-input accent-primary"
                    />
                    {t("contracts.saveAsDraft")}
                  </label>
                )}
                <div className="flex items-end sm:col-span-2 lg:col-span-3">
                  <Button
                    type="submit"
                    disabled={
                      saving ||
                      employees.length === 0 ||
                      contractTypes.length === 0
                    }
                  >
                    {saving
                      ? t("common.saving")
                      : editingContract
                        ? t("common.save")
                        : t("contracts.add")}
                  </Button>
                </div>
              </form>
            )}

            {!editingContract && (
              <form
                className="mt-5 flex flex-wrap items-end gap-2 border-t pt-4"
                onSubmit={handleCreateType}
              >
                <label className="grid min-w-56 gap-1.5 text-sm">
                  <span className="font-medium">{t("contracts.newType")}</span>
                  <Input
                    value={newTypeName}
                    onChange={(event) => setNewTypeName(event.target.value)}
                  />
                </label>
                <Button
                  type="submit"
                  variant="outline"
                  disabled={creatingType || !newTypeName.trim()}
                >
                  {creatingType ? t("common.saving") : t("contracts.addType")}
                </Button>
                <label className="flex h-9 items-center gap-2 px-2 text-sm">
                  <input
                    type="checkbox"
                    checked={newTypeIsFixedTerm}
                    onChange={(event) =>
                      setNewTypeIsFixedTerm(event.target.checked)
                    }
                    className="size-4 rounded border-input accent-primary"
                  />
                  {t("contracts.fixedTerm")}
                </label>
              </form>
            )}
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
          columns={columns}
          data={filteredContracts}
          searchValue={query}
          searchLocale={i18n.language}
          getSearchText={(contract) =>
            [
              contract.employeeFirstName,
              contract.employeeLastName,
              contract.contractTypeName,
              contract.agencyName ?? t("agencyWork.internal"),
              t(`contracts.statuses.${contract.status}`),
              contract.contractReference,
              contract.notes,
            ].join(" ")
          }
          emptyMessage={
            contracts.length === 0
              ? t("contracts.empty")
              : t("contracts.noMatches")
          }
        />
      )}
      {expandedHistoryId !== null && (
        <DataTableCard>
          <div className="bg-muted/20 px-5 py-4">
            <p className="mb-2 text-sm font-medium">
              {t("contracts.statusHistory")}
            </p>
            {(historyByContract[expandedHistoryId] ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("contracts.noStatusHistory")}
              </p>
            ) : (
              <ol className="space-y-1 text-sm">
                {historyByContract[expandedHistoryId]?.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap gap-x-3 text-muted-foreground"
                  >
                    <span>
                      {entry.previousStatus
                        ? t(`contracts.statuses.${entry.previousStatus}`)
                        : "—"}
                      {" → "}
                      {entry.newStatus
                        ? t(`contracts.statuses.${entry.newStatus}`)
                        : t(`contracts.historyEvents.${entry.eventType}`)}
                    </span>
                    <time>
                      {new Intl.DateTimeFormat(i18n.language, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(entry.occurredAt))}
                    </time>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </DataTableCard>
      )}
    </main>
  )
}

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string
  hint?: string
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
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  )
}

function optionalValue(data: FormData, key: string) {
  const value = String(data.get(key) ?? "").trim()
  return value || undefined
}

function parseContractStatus(value: string): ContractStatus {
  switch (value) {
    case "draft":
    case "scheduled":
    case "active":
    case "completed":
    case "terminated_early":
      return value
    default:
      throw new Error(`Unknown contract status: ${value}`)
  }
}

function parseStatusHistoryEntry(entry: {
  id: number
  eventType: string
  previousStatus: string | null
  newStatus: string | null
  occurredAt: Date
}): StatusHistoryEntry {
  return {
    ...entry,
    previousStatus:
      entry.previousStatus === null
        ? null
        : parseContractStatus(entry.previousStatus),
    newStatus: entry.newStatus ? parseContractStatus(entry.newStatus) : null,
  }
}

function dateInputValue(date: Date | string) {
  return new Date(date).toISOString().slice(0, 10)
}

function laterDate(first: string, second: string) {
  return first > second ? first : second
}
