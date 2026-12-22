import { createFileRoute } from "@tanstack/react-router"

import { RecordListPage } from "@/components/records/record-list-page"

export const Route = createFileRoute("/_app/caces")({
  component: () => <RecordListPage resource="caces" />,
})
