import { createFileRoute } from "@tanstack/react-router"
import { ReferenceDataPage } from "@/components/reference-data/reference-data-page"

export const Route = createFileRoute("/_app/reference-data/contract-types")({
  component: () => <ReferenceDataPage kind="contractType" />,
})
