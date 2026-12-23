import { useEffect, useState } from "react"
import { Link, createFileRoute } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { Button } from "@electron-template/ui/components/button"
import { jsPDF } from "jspdf"
import { zipSync } from "fflate"
import { getORPCClient, initORPC } from "@/lib/orpc"

export const Route = createFileRoute("/_app/employees/$employeeId")({
  component: EmployeeDetailPage,
})

function EmployeeDetailPage() {
  const { t, i18n } = useTranslation()
  const { employeeId } = Route.useParams()
  const id = Number(employeeId)
  const [employee, setEmployee] = useState<{
    id: number
    firstName: string
    lastName: string
    status: string
    employeeNumber: string | null
    email: string | null
    phone: string | null
    position: string | null
    department: string | null
    workLocation: string | null
    archivedAt: Date | null
  } | null>(null)
  const [contracts, setContracts] = useState<
    Array<{
      id: number
      contractTypeName: string
      agencyName: string | null
      agencyArchivedAt: Date | null
      status: string
      startsOn: Date
      endsOn: Date | null
    }>
  >([])
  const [records, setRecords] = useState<
    Array<{ label: string; value: string; href: string }>
  >([])
  const [employeeDocuments, setEmployeeDocuments] = useState<
    Array<{ id: number; originalName: string }>
  >([])
  const [history, setHistory] = useState<
    Array<{
      id: number
      previousStatus: string | null
      newStatus: string | null
      occurredAt: Date
      details: string | null
    }>
  >([])
  const [error, setError] = useState("")
  useEffect(() => {
    const request = new AbortController()
    setEmployee(null)
    setError("")
    void (async () => {
      await initORPC()
      const client = getORPCClient()
      const [
        current,
        allContracts,
        caces,
        medical,
        training,
        authorizations,
        documents,
        eligibility,
        statusHistory,
      ] = await Promise.all([
        client.getEmployee({ id }),
        client.listContracts(),
        client.listCaces(),
        client.listMedicalVisits(),
        client.listTrainings(),
        client.listAuthorizations(),
        client.listDocuments(),
        client.listDrivingEligibility(),
        client.listEmployeeStatusHistory({ id }),
      ])
      if (request.signal.aborted) return
      if (!current) {
        setError(t("ui.employee.notFound"))
        return
      }
      setEmployee(current)
      setContracts(allContracts.filter((item) => item.employeeId === id))
      setEmployeeDocuments(
        documents
          .filter((item) => item.employeeId === id)
          .map((item) => ({ id: item.id, originalName: item.originalName }))
      )
      setHistory(statusHistory)
      const values: Array<{ label: string; value: string; href: string }> = [
        ...caces
          .filter((item) => item.employeeId === id)
          .map((item) => ({
            label: `CACES ${item.category}`,
            value: `${item.validUntil.toLocaleDateString(i18n.language)} · ${eligibility.find((result) => result.employeeId === id && result.categoryId === item.categoryId)?.eligible ? t("ui.employee.eligible") : t("ui.employee.notEligible")}`,
            href: "/caces",
          })),
        ...medical
          .filter((item) => item.employeeId === id)
          .map((item) => ({
            label: `Medical visit · ${item.visitType}`,
            value: `Valid until ${item.validUntil.toLocaleDateString()}`,
            href: "/medical-visits",
          })),
        ...training
          .filter((item) => item.employeeId === id)
          .map((item) => ({
            label: `Online training · ${item.category}`,
            value: `Valid until ${item.validUntil.toLocaleDateString()}`,
            href: "/online-trainings",
          })),
        ...authorizations
          .filter((item) => item.employeeId === id)
          .map((item) => ({
            label: `Employer authorization · ${item.category}`,
            value: `Valid until ${item.validUntil.toLocaleDateString()}`,
            href: "/driving-authorizations",
          })),
        ...documents
          .filter((item) => item.employeeId === id)
          .map((item) => ({
            label: item.originalName,
            value: `${item.mimeType} · ${item.sizeBytes} bytes`,
            href: "/documents",
          })),
      ]
      setRecords(values)
    })().catch(() => {
      if (!request.signal.aborted) setError(t("ui.employee.loadFailed"))
    })
    return () => {
      request.abort()
    }
  }, [id])
  if (error)
    return (
      <main className="p-8">
        <p role="alert" className="text-destructive">
          {error}
        </p>
      </main>
    )
  if (!employee)
    return (
      <main className="p-8 text-muted-foreground">
        {t("ui.employee.loading")}
      </main>
    )
  const exportFolder = async () => {
    try {
      await initORPC()
      const client = getORPCClient()
      const pdf = new jsPDF()
      pdf.setFontSize(18)
      pdf.text(`${employee.firstName} ${employee.lastName}`, 18, 20)
      pdf.setFontSize(11)
      pdf.text(
        `${t("employees.employeeNumber")}: ${employee.employeeNumber || "—"}`,
        18,
        32
      )
      pdf.text(
        `${t("employees.status")}: ${t(`employees.statuses.${employee.status}`)}`,
        18,
        40
      )
      pdf.text(
        `${t("ui.employee.position")}: ${employee.position || "—"}`,
        18,
        48
      )
      pdf.text(`Department: ${employee.department || "—"}`, 18, 56)
      pdf.text("Contracts", 18, 70)
      contracts.forEach((item, index) =>
        pdf.text(
          `${item.contractTypeName} · ${item.status} · ${item.startsOn.toLocaleDateString()}`,
          18,
          78 + index * 7
        )
      )
      const startY = 84 + contracts.length * 7
      pdf.text("Records", 18, startY)
      records.forEach((item, index) =>
        pdf.text(
          `${item.label} · ${item.value}`.slice(0, 100),
          18,
          startY + 8 + index * 7
        )
      )
      const files: Record<string, Uint8Array> = {
        "employee-record.pdf": new Uint8Array(pdf.output("arraybuffer")),
      }
      for (const [index, document] of employeeDocuments.entries()) {
        const downloaded = await client.downloadDocument({ id: document.id })
        const safeName = document.originalName
          .replaceAll("<", "_")
          .replaceAll(">", "_")
          .replaceAll(":", "_")
          .replaceAll('"', "_")
          .replaceAll("/", "_")
          .replaceAll("\\", "_")
          .replaceAll("|", "_")
          .replaceAll("?", "_")
          .replaceAll("*", "_")
        files[`documents/${String(index + 1).padStart(3, "0")}-${safeName}`] =
          Uint8Array.from(atob(downloaded.contentBase64), (character) =>
            character.charCodeAt(0)
          )
      }
      const archive = zipSync(files, { level: 6 })
      const url = URL.createObjectURL(
        new Blob([archive], { type: "application/zip" })
      )
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `${employee.lastName}-${employee.firstName}-employee-folder.zip`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch {
      setError(t("ui.employee.exportFailed"))
    }
  }
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <div>
        <Link to="/employees" className="text-sm text-muted-foreground">
          ← Employees
        </Link>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">
              {t("ui.employee.record")}
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">
              {employee.firstName} {employee.lastName}
            </h1>
            <p className="text-muted-foreground">
              {t(`employees.statuses.${employee.status}`)} ·{" "}
              {employee.employeeNumber || t("ui.employee.noNumber")}
              {employee.archivedAt && ` · ${t("ui.records.archived")}`}
            </p>
          </div>
          <Button onClick={() => void exportFolder()}>
            {t("exports.employeeFolder")}
          </Button>
        </div>
      </div>
      <section className="grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-2 lg:grid-cols-3">
        {[
          [t("ui.employee.email"), employee.email],
          [t("ui.employee.phone"), employee.phone],
          [t("ui.employee.position"), employee.position],
          [t("ui.employee.department"), employee.department],
          [t("ui.employee.location"), employee.workLocation],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-xs uppercase text-muted-foreground">{label}</p>
            <p className="mt-1 text-sm">{value || "—"}</p>
          </div>
        ))}
      </section>
      <section className="overflow-hidden rounded-xl border bg-card">
        <header className="border-b px-5 py-4 font-medium">
          {t("ui.employee.statusHistory")}
        </header>
        {history.length ? (
          <ol className="divide-y">
            {history.map((entry) => (
              <li key={entry.id} className="px-5 py-3 text-sm">
                <p>
                  {entry.previousStatus ?? t("ui.employee.createdStatus")} →{" "}
                  {entry.newStatus ?? "—"}
                </p>
                <p className="text-muted-foreground">
                  {new Intl.DateTimeFormat(i18n.language, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(entry.occurredAt)}{" "}
                  {entry.details ?? ""}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="px-5 py-4 text-sm text-muted-foreground">
            {t("ui.employee.noHistory")}
          </p>
        )}
      </section>
      <section className="overflow-hidden rounded-xl border bg-card">
        <header className="border-b px-5 py-4 font-medium">
          {t("ui.employee.contracts")}
        </header>
        {contracts.length ? (
          <div className="divide-y">
            {contracts.map((item) => (
              <div
                className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                key={item.id}
              >
                <span>
                  {item.contractTypeName} · {item.status}
                  {" · "}
                  {item.agencyName ?? t("agencyWork.internal")}
                  {item.agencyArchivedAt && ` · ${t("ui.records.archived")}`}
                </span>
                <span className="text-muted-foreground">
                  {item.startsOn.toLocaleDateString()} –{" "}
                  {item.endsOn?.toLocaleDateString() ??
                    t("ui.employee.openEnded")}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 py-4 text-sm text-muted-foreground">
            {t("ui.employee.noContracts")}
          </p>
        )}
        <div className="border-t px-5 py-3">
          <Button asChild size="sm" variant="outline">
            <Link to="/contracts">{t("ui.employee.manageContracts")}</Link>
          </Button>
        </div>
      </section>
      <section className="overflow-hidden rounded-xl border bg-card">
        <header className="border-b px-5 py-4 font-medium">
          {t("ui.employee.records")}
        </header>
        {records.length ? (
          <div className="divide-y">
            {records.map((item, index) => (
              <div
                key={`${item.href}-${index}`}
                className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
              >
                <div>
                  <p className="font-medium">{item.label}</p>
                  <p className="text-muted-foreground">{item.value}</p>
                </div>
                <Button asChild size="sm" variant="ghost">
                  <Link to={item.href}>{t("ui.employee.open")}</Link>
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 py-4 text-sm text-muted-foreground">
            {t("ui.employee.empty")}
          </p>
        )}
      </section>
    </main>
  )
}
