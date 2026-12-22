import { createFileRoute } from "@tanstack/react-router"

import { RecordListPage } from "@/components/records/record-list-page"

export const Route = createFileRoute("/_app/online-trainings")({
  component: () => <RecordListPage resource="online-trainings" />,
})
