import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { Button } from "@electron-template/ui/components/button"
import { getORPCClient, initORPC } from "@/lib/orpc"

type Alert = {
  id: string
  employee: string
  record: string
  date: Date
  days: number
  level: "red" | "orange" | "yellow"
}
export const Route = createFileRoute("/_app/alerts")({ component: AlertsPage })

function AlertsPage() {
  const { i18n } = useTranslation()
  const [alerts, setAlerts] = useState<Array<Alert>>([])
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
            first: item.employeeFirstName,
            last: item.employeeLastName,
            name: `CACES ${item.category}`,
            date: item.validUntil,
          })),
          ...medical.map((item) => ({
            key: `medical-${item.id}`,
            first: item.employeeFirstName,
            last: item.employeeLastName,
            name: `Medical visit: ${item.visitType}`,
            date: item.validUntil,
          })),
          ...authorizations.map((item) => ({
            key: `authorization-${item.id}`,
            first: item.employeeFirstName,
            last: item.employeeLastName,
            name: `Employer authorization ${item.category}`,
            date: item.validUntil,
          })),
          ...trainings.map((item) => ({
            key: `training-${item.id}`,
            first: item.employeeFirstName,
            last: item.employeeLastName,
            name: `Online training ${item.category}`,
            date: item.validUntil,
          })),
          ...contracts.flatMap((item) =>
            item.endsOn
              ? [
                  {
                    key: `contract-${item.id}`,
                    first: item.employeeFirstName,
                    last: item.employeeLastName,
                    name: `Contract · ${item.contractTypeName}`,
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
              employee: `${item.first} ${item.last}`,
              record: item.name,
              date,
              days,
              level,
            }
          })
          .filter((item) => item.days <= thresholds.yellowDays)
        setAlerts(entries.sort((a, b) => a.days - b.days))
      } catch {
        setError("Alerts could not be loaded.")
      }
    })()
  }, [])
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <header>
        <p className="text-sm text-muted-foreground">WEMS · Overview</p>
        <h1 className="text-3xl font-semibold tracking-tight">Alerts</h1>
        <p className="text-muted-foreground">
          Expiring or expired records within the configured 90, 60 and 30 day
          windows.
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
            <p className="text-sm capitalize text-muted-foreground">{level}</p>
            <p className="text-2xl font-semibold">
              {alerts.filter((alert) => alert.level === level).length}
            </p>
          </div>
        ))}
      </section>
      <section className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50">
            <tr>
              {["Level", "Employee", "Record", "Valid until", "Days"].map(
                (heading) => (
                  <th className="px-4 py-3" key={heading}>
                    {heading}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody className="divide-y">
            {alerts.map((alert) => (
              <tr key={alert.id}>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-1 text-xs ${alert.level === "red" ? "bg-destructive/10 text-destructive" : alert.level === "orange" ? "bg-orange-500/10 text-orange-700" : "bg-yellow-500/10 text-yellow-700"}`}
                  >
                    {alert.level}
                  </span>
                </td>
                <td className="px-4 py-3">{alert.employee}</td>
                <td className="px-4 py-3">{alert.record}</td>
                <td className="px-4 py-3">
                  {alert.date.toLocaleDateString(i18n.language, {
                    timeZone: "UTC",
                  })}
                </td>
                <td className="px-4 py-3">{alert.days}</td>
              </tr>
            ))}
            {alerts.length === 0 && (
              <tr>
                <td
                  className="px-4 py-8 text-center text-muted-foreground"
                  colSpan={5}
                >
                  No expiring records within 90 days.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      <Button
        variant="outline"
        onClick={() => {
          const body = [
            "level,employee,record,validUntil,days",
            ...alerts.map((item) =>
              [
                item.level,
                item.employee,
                item.record,
                item.date.toISOString().slice(0, 10),
                item.days,
              ]
                .map((value) => `"${String(value).replaceAll('"', '""')}"`)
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
        Export alerts CSV
      </Button>
    </main>
  )
}
