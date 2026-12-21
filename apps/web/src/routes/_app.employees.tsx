import type { FormEvent } from "react"
import { useEffect, useMemo, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { useTranslation } from "react-i18next"
import { Button } from "@electron-template/ui/components/button"
import { Input } from "@electron-template/ui/components/input"
import { DataTable } from "@/components/data-table"
import type { DataTableFeatures } from "@/components/data-table"
import { getORPCClient, initORPC } from "@/lib/orpc"

type EmployeeStatus = "active" | "on_leave" | "suspended" | "departed"
type Employee = {
  id: number
  employeeNumber: string | null
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  status: EmployeeStatus
  position: string | null
  department: string | null
  workLocation: string | null
  hiredOn: Date | null
}

export const Route = createFileRoute("/_app/employees")({
  component: EmployeesPage,
})

function EmployeesPage() {
  const { t, i18n } = useTranslation()
  const [employees, setEmployees] = useState<Array<Employee>>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState("")
  const [error, setError] = useState("")

  const loadEmployees = async () => {
    setLoading(true)
    setError("")
    try {
      await initORPC()
      const client = getORPCClient()
      setEmployees(await client.listEmployees())
    } catch {
      setError(t("employees.loadFailed"))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadEmployees()
  }, [])

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setSaving(true)
    setError("")
    try {
      await initORPC()
      const client = getORPCClient()
      await client.createEmployee({
        employeeNumber: optionalValue(data, "employeeNumber"),
        firstName: String(data.get("firstName") ?? "").trim(),
        lastName: String(data.get("lastName") ?? "").trim(),
        email: optionalValue(data, "email"),
        phone: optionalValue(data, "phone"),
        status: parseEmployeeStatus(data.get("status")),
        position: optionalValue(data, "position"),
        department: optionalValue(data, "department"),
        workLocation: optionalValue(data, "workLocation"),
        hiredOn: optionalValue(data, "hiredOn"),
      })
      form.reset()
      await loadEmployees()
    } catch {
      setError(t("employees.saveFailed"))
    } finally {
      setSaving(false)
    }
  }

  const formatDate = (date: Date | null) => {
    if (!date) return "—"
    return new Intl.DateTimeFormat(i18n.language, {
      dateStyle: "medium",
    }).format(new Date(date))
  }
  const columns = useMemo<Array<ColumnDef<DataTableFeatures, Employee>>>(
    () => [
      {
        id: "employee",
        header: t("employees.employee"),
        accessorFn: (employee) => `${employee.firstName} ${employee.lastName}`,
        cell: ({ row }) => (
          <span className="font-medium">
            {row.original.firstName} {row.original.lastName}
          </span>
        ),
      },
      {
        accessorKey: "employeeNumber",
        header: t("employees.employeeNumber"),
        cell: ({ getValue }) => (
          <span className="text-muted-foreground">
            {getValue<string | null>() || "—"}
          </span>
        ),
      },
      { accessorKey: "position", header: t("employees.position") },
      { accessorKey: "department", header: t("employees.department") },
      {
        accessorKey: "status",
        header: t("employees.status"),
        cell: ({ row }) => t(`employees.statuses.${row.original.status}`),
      },
      {
        id: "hiredOn",
        header: t("employees.hiredOn"),
        accessorFn: (employee) => employee.hiredOn?.getTime() ?? 0,
        cell: ({ row }) => formatDate(row.original.hiredOn),
      },
    ],
    [i18n.language, t]
  )
  const filteredEmployees = employees.filter((employee) =>
    [
      employee.firstName,
      employee.lastName,
      employee.employeeNumber,
      employee.email,
      employee.phone,
      employee.status,
      employee.position,
      employee.department,
      employee.workLocation,
    ]
      .join(" ")
      .toLocaleLowerCase(i18n.language)
      .includes(query.toLocaleLowerCase(i18n.language))
  )

  return (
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

      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-medium">{t("employees.addTitle")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("employees.requiredHint")}
          </p>
        </div>
        <form
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={handleCreate}
        >
          <Field label={t("employees.firstName")} required>
            <Input name="firstName" autoComplete="given-name" required />
          </Field>
          <Field label={t("employees.lastName")} required>
            <Input name="lastName" autoComplete="family-name" required />
          </Field>
          <Field label={t("employees.employeeNumber")}>
            <Input name="employeeNumber" />
          </Field>
          <Field label={t("employees.email")}>
            <Input name="email" type="email" autoComplete="email" />
          </Field>
          <Field label={t("employees.phone")}>
            <Input name="phone" type="tel" autoComplete="tel" />
          </Field>
          <Field label={t("employees.hiredOn")}>
            <Input name="hiredOn" type="date" />
          </Field>
          <Field label={t("employees.position")}>
            <Input name="position" />
          </Field>
          <Field label={t("employees.department")}>
            <Input name="department" />
          </Field>
          <Field label={t("employees.workLocation")}>
            <Input name="workLocation" />
          </Field>
          <Field label={t("employees.status")}>
            <select
              name="status"
              defaultValue="active"
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {(["active", "on_leave", "suspended", "departed"] as const).map(
                (status) => (
                  <option key={status} value={status}>
                    {t(`employees.statuses.${status}`)}
                  </option>
                )
              )}
            </select>
          </Field>
          <div className="flex items-end sm:col-span-2 lg:col-span-3">
            <Button type="submit" disabled={saving}>
              {saving ? t("common.saving") : t("employees.add")}
            </Button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
          <h2 className="font-medium">{t("employees.directory")}</h2>
          <Input
            aria-label={t("employees.search")}
            className="max-w-xs"
            placeholder={t("employees.search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {loading ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            {t("common.loading")}
          </p>
        ) : (
          <DataTable
            columns={columns}
            data={filteredEmployees}
            emptyMessage={t("employees.empty")}
          />
        )}
      </section>
    </main>
  )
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
