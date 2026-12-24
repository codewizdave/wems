import {
  CalendarClock,
  CircleCheck,
  CircleDashed,
  CircleMinus,
} from "lucide-react"
import { useTranslation } from "react-i18next"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@electron-template/ui/components/tooltip"

export type ContractStatus =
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
  active: {
    icon: CircleCheck,
    color: "text-emerald-600 dark:text-emerald-400",
  },
  completed: { icon: CircleCheck, color: "text-slate-500 dark:text-slate-400" },
  terminated_early: {
    icon: CircleMinus,
    color: "text-red-600 dark:text-red-400",
  },
}

export function ContractStatusIcon({ status }: { status: ContractStatus }) {
  const { t } = useTranslation()
  const label = t(`contracts.statuses.${status}`)
  const { icon: Icon, color } = contractStatusAppearance[status]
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
}
