import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import type { ColumnDef } from "@tanstack/react-table"
import {
  CalendarDays,
  CircleAlert,
  Clock3,
  Download,
  FilterX,
} from "lucide-react"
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
import { initORPC } from "@/lib/orpc"
import { EmployeeLink } from "@/components/employee-link"
import { CacesCategoryBadge } from "@/components/caces-category-badge"

const levels = ["red", "orange", "yellow"] as const
const severity = {
  red: {
    icon: CircleAlert,
    color: "text-destructive",
    tint: "bg-destructive/10",
  },
  orange: {
    icon: Clock3,
    color: "text-orange-700 dark:text-orange-400",
    tint: "bg-orange-500/10",
  },
  yellow: {
    icon: CalendarDays,
    color: "text-amber-800 dark:text-amber-300",
    tint: "bg-amber-500/10",
  },
}

type AlertThresholds = {
  redDays: number
  orangeDays: number
  yellowDays: number
}

type Alert = {
  id: string
  employeeId: number
  employee: string
  record: AlertRecord
  date: Date
  days: number
  level: (typeof levels)[number]
}
type AlertRecord =
  | { kind: "caces"; category: string; categoryId: number }
  | { kind: "medical"; type: string }
  | { kind: "authorization"; category: string; categoryId: number }
  | { kind: "training"; category: string; categoryId: number }
  | { kind: "contract"; type: string }
export const Route = createFileRoute("/_app/alerts")({ component: AlertsPage })

function AlertsPage() {
  const { i18n, t } = useTranslation()
  const [alerts, setAlerts] = useState<Array<Alert>>([])
  const [thresholds, setThresholds] = useState<AlertThresholds | null>(null)
  const [categoryCodes, setCategoryCodes] = useState(new Map<number, string>())
  const [query, setQuery] = useState("")
  const [levelFilters, setLevelFilters] = useState<Array<string>>([])
  const [employeeFilters, setEmployeeFilters] = useState<Array<string>>([])
  const [recordTypeFilters, setRecordTypeFilters] = useState<Array<string>>([])
  const [expiryFrom, setExpiryFrom] = useState("")
  const [expiryTo, setExpiryTo] = useState("")
  const [error, setError] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    void (async () => {
      try {
        const client = await initORPC()
        const options = { signal: request.signal }
        const [
          caces,
          medical,
          authorizations,
          trainings,
          contracts,
          settings,
          references,
        ] = await Promise.all([
          client.listCaces(undefined, options),
          client.listMedicalVisits(undefined, options),
          client.listAuthorizations(undefined, options),
          client.listTrainings(undefined, options),
          client.listContracts(undefined, options),
          client.getAlertSettings(undefined, options),
          client.listReferenceData(undefined, options),
        ])
        if (request.signal.aborted) return
        const now = new Date()
        const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
        const entries: Array<Alert> = [
          ...caces.map((item) => ({
            key: `caces-${item.id}`,
            employeeId: item.employeeId,
            first: item.employeeFirstName,
            last: item.employeeLastName,
            record: {
              kind: "caces" as const,
              category: item.category,
              categoryId: item.categoryId,
            },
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
            record: {
              kind: "authorization" as const,
              category: item.category,
              categoryId: item.categoryId,
            },
            date: item.validUntil,
          })),
          ...trainings.map((item) => ({
            key: `training-${item.id}`,
            employeeId: item.employeeId,
            first: item.employeeFirstName,
            last: item.employeeLastName,
            record: {
              kind: "training" as const,
              category: item.category,
              categoryId: item.categoryId,
            },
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
            const expiryDay = Date.UTC(
              date.getUTCFullYear(),
              date.getUTCMonth(),
              date.getUTCDate()
            )
            const days = (expiryDay - today) / 86_400_000
            const level: Alert["level"] =
              days <= settings.redDays
                ? "red"
                : days <= settings.orangeDays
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
          .filter((item) => item.days <= settings.yellowDays)
        setAlerts(entries.sort((a, b) => a.days - b.days))
        setThresholds(settings)
        setCategoryCodes(
          new Map(references.categories.map(({ id, code }) => [id, code]))
        )
      } catch {
        if (!request.signal.aborted) setError(true)
      }
    })()
    return () => request.abort()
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
  const locale = i18n.resolvedLanguage ?? i18n.language
  const dates = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  })
  const numbers = new Intl.NumberFormat(locale)
  const describeDeadline = (days: number) =>
    days === 0
      ? t("ui.alerts.dueToday")
      : t(days < 0 ? "ui.alerts.expiredAgo" : "ui.alerts.dueIn", {
          count: Math.abs(days),
        })
  const levelOptions: Array<DataTableFilterOption> = levels.map((level) => ({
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
        dates.format(alert.date),
        describeDeadline(alert.days),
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
      accessorKey: "days",
      header: t("ui.alerts.deadline"),
      cell: ({ row }) => {
        const { level, date, days } = row.original
        const { icon: Icon, color } = severity[level]
        return (
          <div className="grid gap-1">
            <span className={`flex items-center gap-1.5 font-medium ${color}`}>
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {describeDeadline(days)}
            </span>
            <time
              className="pl-5.5 text-xs text-muted-foreground"
              dateTime={date.toISOString().slice(0, 10)}
            >
              {dates.format(date)}
            </time>
          </div>
        )
      },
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
      cell: ({ row }) => {
        const { record } = row.original
        return "categoryId" in record ? (
          <div className="flex flex-wrap items-center gap-2">
            <span>{t(`ui.alerts.recordKinds.${record.kind}`)}</span>
            <CacesCategoryBadge
              code={categoryCodes.get(record.categoryId)}
              label={record.category}
            />
          </div>
        ) : (
          formatRecord(record)
        )
      },
    },
  ]
  const expiredCount = alerts.filter((alert) => alert.days < 0).length
  const emptyMessage = hasAlertFilters
    ? t("ui.alerts.noMatches")
    : t("ui.alerts.empty")
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <header>
        <p className="text-sm text-muted-foreground">
          {t("ui.alerts.eyebrow")}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("ui.alerts.title")}
        </h1>
      </header>
      {error ? (
        <p role="alert" className="text-destructive">
          {t("ui.alerts.loadFailed")}
        </p>
      ) : !thresholds ? (
        <p role="status" className="text-muted-foreground">
          {t("common.loading")}
        </p>
      ) : (
        <>
          <section
            aria-label={t("ui.alerts.level")}
            className="grid gap-3 sm:grid-cols-3"
          >
            {levels.map((level) => {
              const { icon: Icon, color, tint } = severity[level]
              const count = alerts.filter(
                (alert) => alert.level === level
              ).length
              const from =
                level === "orange"
                  ? thresholds.redDays + 1
                  : thresholds.orangeDays + 1
              const to =
                level === "orange"
                  ? thresholds.orangeDays
                  : thresholds.yellowDays
              const range =
                level === "red"
                  ? t("ui.alerts.urgentWindow", { count: thresholds.redDays })
                  : t("ui.alerts.upcomingWindow", {
                      from: numbers.format(from),
                      to: numbers.format(to),
                    })
              return (
                <button
                  key={level}
                  type="button"
                  aria-pressed={levelFilters.includes(level)}
                  className="flex min-w-0 items-start gap-3 rounded-xl border bg-card p-4 text-start transition-colors hover:border-foreground/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-ring aria-pressed:ring-1 aria-pressed:ring-ring"
                  onClick={() =>
                    setLevelFilters((selected) =>
                      selected.includes(level)
                        ? selected.filter((item) => item !== level)
                        : [...selected, level]
                    )
                  }
                >
                  <span className={`rounded-lg p-2 ${tint} ${color}`}>
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="grid min-w-0 gap-1">
                    <span className="text-sm font-medium">
                      {t(`ui.alerts.levels.${level}`)}
                    </span>
                    <span className="text-2xl font-semibold tabular-nums">
                      {numbers.format(count)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {range}
                    </span>
                    {level === "red" && expiredCount > 0 && (
                      <span className="text-xs font-medium text-destructive">
                        {t("ui.alerts.alreadyExpired", { count: expiredCount })}
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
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
                            (value) =>
                              `"${String(value).replaceAll('"', '""')}"`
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
                  <Download aria-hidden="true" />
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
          {filteredAlerts.length > 0 ? (
            <DataTable
              columns={columns}
              data={filteredAlerts}
              emptyMessage={emptyMessage}
            />
          ) : (
            <div
              className="grid justify-items-center gap-3 rounded-xl border bg-card px-4 py-10 text-center text-sm text-muted-foreground"
              role="status"
            >
              {hasAlertFilters ? (
                <FilterX aria-hidden="true" className="size-5" />
              ) : (
                <CalendarDays aria-hidden="true" className="size-5" />
              )}
              <p>{emptyMessage}</p>
            </div>
          )}
        </>
      )}
    </main>
  )
}
