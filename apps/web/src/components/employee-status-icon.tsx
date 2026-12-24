import { CircleCheck, CircleMinus, CirclePause, LogOut } from "lucide-react"

export const employeeStatuses = [
  "active",
  "on_leave",
  "suspended",
  "departed",
] as const
export type EmployeeStatus = (typeof employeeStatuses)[number]

const employeeStatusAppearance = {
  active: {
    icon: CircleCheck,
    color: "text-emerald-600 dark:text-emerald-400",
  },
  on_leave: { icon: CirclePause, color: "text-amber-600 dark:text-amber-400" },
  suspended: { icon: CircleMinus, color: "text-red-600 dark:text-red-400" },
  departed: { icon: LogOut, color: "text-slate-500 dark:text-slate-400" },
}

export function EmployeeStatusIcon({ status }: { status: EmployeeStatus }) {
  const { icon: Icon, color } = employeeStatusAppearance[status]
  return <Icon aria-hidden="true" className={`size-4 ${color}`} />
}
