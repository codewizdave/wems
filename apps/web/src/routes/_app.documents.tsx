import { createFileRoute } from "@tanstack/react-router"

import { RecordListPage } from "@/components/records/record-list-page"

export const Route = createFileRoute("/_app/documents")({
  component: () => <RecordListPage resource="documents" />,
})
