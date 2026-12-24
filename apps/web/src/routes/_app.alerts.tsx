import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import type { ColumnDef } from "@tanstack/react-table"
import { Button } from "@electron-template/ui/components/button"
import { Input } from "@electron-template/ui/components/input"
import {
  DataTable,
  DataTableClearFilters,
  DataTableDateRangeFilter,
  DataTableMultiSelectFilter,
  DataTableToolbar,
  isDateInRange,
} from "@/components/data-table"
import type {
  DataTableFeatures,
  DataTableFilterOption,
} from "@/components/data-table.types"
import { getORPCClient, initORPC } from "@/lib/orpc"
import { EmployeeLink } from "@/components/employee-link"

type Alert = {
  id: string
  employeeId: number
  employee: string
  record: AlertRecord
  date: Date
  days: number
  level: "red" | "orange" | "yellow"
}
type AlertRecord =
  | { kind: "caces"; category: string }
  | { kind: "medical"; type: string }
  | { kind: "authorization"; category: string }
  | { kind: "training"; category: string }
  | { kind: "contract"; type: string }
export const Route = createFileRoute("/_app/alerts")({ component: AlertsPage })

function AlertsPage() {
  const { i18n, t } = useTranslation()
  const [alerts, setAlerts] = useState<Array<Alert>>([])
  const [query, setQuery] = useState("")
  const [levelFilters, setLevelFilters] = useState<Array<string>>([])
  const [employeeFilters, setEmployeeFilters] = useState<Array<string>>([])
  const [recordTypeFilters, setRecordTypeFilters] = useState<Array<string>>([])
  const [expiryFrom, setExpiryFrom] = useState("")
  const [expiryTo, setExpiryTo] = useState("")
  const [error, setError] = useState("")
  useEffect(() => {
    void (async () => {
      try {
        await initORPC()
        const client = getORPCClient()
        const [
          caces,
          medical,
          authorizations,
          trainings,
          contracts,
          thresholds,
        ] = await Promise.all([
          client.listCaces(),
          client.listMedicalVisits(),
          client.listAuthorizations(),
          client.listTrainings(),
          client.listContracts(),
          client.getAlertSettings(),
        ])
        const now = new Date()
        const entries: Array<Alert> = [
          ...caces.map((item) => ({
            key: `caces-${item.id}`,
            employeeId: item.employeeId,
            first: item.employeeFirstName,
            last: item.employeeLastName,
            record: { kind: "caces" as const, category: item.category },
            date: item.validUntil,
          })),
          ...medical.map((item) => ({
            key: `medical-${item.id}`,
            employeeId: item.employeeId,
            first: item.employeeFirstName,
            last: item.employeeLastName,
            record: { kind: "medical" as const, type: item.visitType },
            date: item.validUntil,
          })),
          ...authorizations.map((item) => ({
            key: `authorization-${item.id}`,
            employeeId: item.employeeId,
            first: item.employeeFirstName,
            last: item.employeeLastName,
            record: { kind: "authorization" as const, category: item.category },
            date: item.validUntil,
          })),
          ...trainings.map((item) => ({
            key: `training-${item.id}`,
            employeeId: item.employeeId,
            first: item.employeeFirstName,
            last: item.employeeLastName,
            record: { kind: "training" as const, category: item.category },
            date: item.validUntil,
          })),
          ...contracts.flatMap((item) =>
            item.endsOn
              ? [
                  {
                    key: `contract-${item.id}`,
                    employeeId: item.employeeId,
                    first: item.employeeFirstName,
                    last: item.employeeLastName,
                    record: {
                      kind: "contract" as const,
                      type: item.contractTypeName,
                    },
                    date: item.endsOn,
                  },
                ]
              : []
          ),
        ]
          .map((item) => {
            const date = new Date(item.date)
            const days = Math.ceil(
              (date.getTime() - now.getTime()) / 86_400_000
            )
            const level: Alert["level"] =
              days <= thresholds.redDays
                ? "red"
                : days <= thresholds.orangeDays
                  ? "orange"
                  : "yellow"
            return {
              id: item.key,
              employeeId: item.employeeId,
              employee: `${item.first} ${item.last}`,
              record: item.record,
              date,
              days,
              level,
            }
          })
          .filter((item) => item.days <= thresholds.yellowDays)
        setAlerts(entries.sort((a, b) => a.days - b.days))
      } catch {
        setError(t("ui.alerts.loadFailed"))
      }
    })()
  }, [])
  const formatRecord = (record: AlertRecord) => {
    switch (record.kind) {
      case "caces":
        return t("ui.alerts.recordTypes.caces", { category: record.category })
      case "medical":
        return t("ui.alerts.recordTypes.medical", { type: record.type })
      case "authorization":
        return t("ui.alerts.recordTypes.authorization", {
          category: record.category,
        })
      case "training":
        return t("ui.alerts.recordTypes.training", {
          category: record.category,
        })
      case "contract":
        return t("ui.alerts.recordTypes.contract", { type: record.type })
    }
  }
  const levelOptions: Array<DataTableFilterOption> = (
    ["red", "orange", "yellow"] as const
  ).map((level) => ({
    value: level,
    label: t(`ui.alerts.levels.${level}`),
  }))
  const employeeOptions: Array<DataTableFilterOption> = [
    ...new Set(alerts.map((alert) => alert.employee)),
  ]
    .map((employee) => ({ value: employee, label: employee }))
    .sort((left, right) => left.label.localeCompare(right.label, i18n.language))
  const recordTypeOptions: Array<DataTableFilterOption> = [
    ...new Set(alerts.map((alert) => alert.record.kind)),
  ].map((kind) => ({
    value: kind,
    label: t(`ui.alerts.recordKinds.${kind}`),
  }))
  const filteredAlerts = alerts.filter(
    (alert) =>
      (levelFilters.length === 0 || levelFilters.includes(alert.level)) &&
      (employeeFilters.length === 0 ||
        employeeFilters.includes(alert.employee)) &&
      (recordTypeFilters.length === 0 ||
        recordTypeFilters.includes(alert.record.kind)) &&
      isDateInRange(alert.date, expiryFrom, expiryTo) &&
      [
        alert.employee,
        formatRecord(alert.record),
        alert.date.toLocaleDateString(i18n.language, { timeZone: "UTC" }),
        String(alert.days),
        t(`ui.alerts.levels.${alert.level}`),
      ]
        .join(" ")
        .toLocaleLowerCase(i18n.language)
        .includes(query.trim().toLocaleLowerCase(i18n.language))
  )
  const hasAlertFilters =
    Boolean(query.trim()) ||
    levelFilters.length > 0 ||
    employeeFilters.length > 0 ||
    recordTypeFilters.length > 0 ||
    Boolean(expiryFrom || expiryTo)
  const columns: Array<ColumnDef<DataTableFeatures, Alert>> = [
    {
      accessorKey: "level",
      header: t("ui.alerts.level"),
      cell: ({ row }) => (
        <span
          className={`rounded-full px-2 py-1 text-xs ${row.original.level === "red" ? "bg-destructive/10 text-destructive" : row.original.level === "orange" ? "bg-orange-500/10 text-orange-700" : "bg-yellow-500/10 text-yellow-700"}`}
        >
          {t(`ui.alerts.levels.${row.original.level}`)}
        </span>
      ),
    },
    {
      accessorKey: "employee",
      header: t("ui.alerts.employee"),
      cell: ({ row }) => (
        <EmployeeLink
          employeeId={row.original.employeeId}
          name={row.original.employee}
        />
      ),
    },
    {
      id: "record",
      header: t("ui.alerts.record"),
      accessorFn: (row) => formatRecord(row.record),
    },
    {
      accessorKey: "date",
      header: t("ui.alerts.validUntil"),
      cell: ({ row }) =>
        row.original.date.toLocaleDateString(i18n.language, {
          timeZone: "UTC",
        }),
    },
    { accessorKey: "days", header: t("ui.alerts.days") },
  ]
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <header>
        <p className="text-sm text-muted-foreground">
          {t("ui.alerts.eyebrow")}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("ui.alerts.title")}
        </h1>
        <p className="text-muted-foreground">
          {t("ui.alerts.description", { yellow: 90, orange: 60, red: 30 })}
        </p>
      </header>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <section className="grid gap-3 sm:grid-cols-3">
        {(["red", "orange", "yellow"] as const).map((level) => (
          <div key={level} className="rounded-xl border bg-card p-4">
            <p className="text-sm capitalize text-muted-foreground">
              {t(`ui.alerts.levels.${level}`)}
            </p>
            <p className="text-2xl font-semibold">
              {alerts.filter((alert) => alert.level === level).length}
            </p>
          </div>
        ))}
      </section>
      <DataTableToolbar
        search={
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("ui.alerts.search")}
            aria-label={t("ui.alerts.search")}
          />
        }
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                const body = [
                  [
                    t("ui.alerts.level"),
                    t("ui.alerts.employee"),
                    t("ui.alerts.record"),
                    t("ui.alerts.validUntil"),
                    t("ui.alerts.days"),
                  ]
                    .map((value) => `"${value.replaceAll('"', '""')}"`)
                    .join(","),
                  ...filteredAlerts.map((item) =>
                    [
                      t(`ui.alerts.levels.${item.level}`),
                      item.employee,
                      formatRecord(item.record),
                      item.date.toISOString().slice(0, 10),
                      item.days,
                    ]
                      .map(
                        (value) => `"${String(value).replaceAll('"', '""')}"`
                      )
                      .join(",")
                  ),
                ].join("\r\n")
                const url = URL.createObjectURL(
                  new Blob([body], { type: "text/csv" })
                )
                const link = document.createElement("a")
                link.href = url
                link.download = "alerts.csv"
                link.click()
                URL.revokeObjectURL(url)
              }}
            >
              {t("ui.alerts.export")}
            </Button>
          </>
        }
      >
        <DataTableMultiSelectFilter
          label={t("ui.alerts.level")}
          searchPlaceholder={t("common.filterSearch")}
          emptyMessage={t("common.noFilterOptions")}
          clearLabel={t("common.clearFilters")}
          options={levelOptions}
          value={levelFilters}
          onChange={setLevelFilters}
        />
        <DataTableMultiSelectFilter
          label={t("ui.alerts.employee")}
          searchPlaceholder={t("common.filterSearch")}
          emptyMessage={t("common.noFilterOptions")}
          clearLabel={t("common.clearFilters")}
          options={employeeOptions}
          value={employeeFilters}
          onChange={setEmployeeFilters}
        />
        <DataTableMultiSelectFilter
          label={t("ui.alerts.record")}
          searchPlaceholder={t("common.filterSearch")}
          emptyMessage={t("common.noFilterOptions")}
          clearLabel={t("common.clearFilters")}
          options={recordTypeOptions}
          value={recordTypeFilters}
          onChange={setRecordTypeFilters}
        />
        <DataTableDateRangeFilter
          label={t("ui.alerts.validUntil")}
          fromLabel={t("common.from")}
          toLabel={t("common.to")}
          from={expiryFrom}
          to={expiryTo}
          onFromChange={setExpiryFrom}
          onToChange={setExpiryTo}
        />
        {hasAlertFilters && (
          <DataTableClearFilters
            label={t("common.clearFilters")}
            onClick={() => {
              setQuery("")
              setLevelFilters([])
              setEmployeeFilters([])
              setRecordTypeFilters([])
              setExpiryFrom("")
              setExpiryTo("")
            }}
          />
        )}
      </DataTableToolbar>
      <DataTable
        columns={columns}
        data={filteredAlerts}
        emptyMessage={t("ui.alerts.empty")}
      />
    </main>
  )
}
