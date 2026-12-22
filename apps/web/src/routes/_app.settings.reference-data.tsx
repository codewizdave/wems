import { createFileRoute, redirect } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/settings/reference-data")({
  beforeLoad: () => {
    throw redirect({ to: "/reference-data/contract-types" })
  },
})
