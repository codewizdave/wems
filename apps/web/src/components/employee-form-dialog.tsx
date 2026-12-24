import type { FormEvent } from "react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@electron-template/ui/components/button"
import { Input } from "@electron-template/ui/components/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@electron-template/ui/components/dialog"
import { employeeStatuses } from "@/components/employee-status-icon"
import type { EmployeeStatus } from "@/components/employee-status-icon"
import { initORPC } from "@/lib/orpc"

export type Employee = {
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

type References = {
  positions: Array<{ id: number; name: string }>
  departments: Array<{ id: number; name: string }>
  workLocations: Array<{ id: number; name: string }>
}

export function EmployeeFormDialog({
  editingEmployee,
  open,
  onOpenChange,
  onSaved,
  referenceData,
}: {
  editingEmployee: Employee | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
  referenceData: References
}) {
  const { t } = useTranslation()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    setSaving(true)
    setError(false)
    try {
      const client = await initORPC()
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
        })
      } else {
        await client.createEmployee({
          ...input,
          status: parseEmployeeStatus(data.get("status")),
        })
      }
    } catch {
      setError(true)
      return
    } finally {
      setSaving(false)
    }
    onOpenChange(false)
    onSaved()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (saving) return
        setError(false)
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {editingEmployee ? t("common.edit") : t("employees.addTitle")}
          </DialogTitle>
          <DialogDescription>{t("employees.requiredHint")}</DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {t("employees.saveFailed")}
          </p>
        )}
        <form
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={handleSubmit}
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
            <Button type="submit" disabled={saving}>
              {saving
                ? t("common.saving")
                : editingEmployee
                  ? t("ui.records.save")
                  : t("employees.add")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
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
