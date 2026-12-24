import { createFileRoute } from "@tanstack/react-router"
import { RecordListPage } from "@/components/records/record-list-page"
import { readReferenceId } from "@/lib/agency-assignments"

export const Route = createFileRoute("/_app/driving-authorizations")({
  validateSearch: (
    search: Record<string, unknown>
  ): { employeeId?: number } => ({
    employeeId: readReferenceId(search.employeeId),
  }),
  component: Page,
})

function Page() {
  const { employeeId } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <RecordListPage
      resource="driving-authorizations"
      employeeId={employeeId}
      onClearEmployeeScope={() => void navigate({ search: {} })}
    />
  )
}
