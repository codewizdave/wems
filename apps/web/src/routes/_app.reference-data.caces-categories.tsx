import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import type { ColumnDef } from "@tanstack/react-table"
import { useTranslation } from "react-i18next"
import { Input } from "@electron-template/ui/components/input"
import { DataTable, DataTableToolbar } from "@/components/data-table"
import { CacesCategoryBadge } from "@/components/caces-category-badge"
import type { DataTableFeatures } from "@/components/data-table.types"
import { getORPCClient, initORPC } from "@/lib/orpc"

export const Route = createFileRoute("/_app/reference-data/caces-categories")({
  component: CacesCategoriesPage,
})

type Category = {
  id: number
  code: string
  label: string
  qualifications: number
}

function CacesCategoriesPage() {
  const { t, i18n } = useTranslation()
  const [query, setQuery] = useState("")
  const [categories, setCategories] = useState<Array<Category>>([])
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">(
    "loading"
  )

  useEffect(() => {
    const request = new AbortController()
    void (async () => {
      await initORPC()
      const client = getORPCClient()
      const [referenceData, qualifications] = await Promise.all([
        client.listReferenceData(),
        client.listCaces(),
      ])
      if (request.signal.aborted) return
      const counts = new Map<number, number>()
      for (const { categoryId } of qualifications) {
        counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1)
      }
      setCategories(
        referenceData.categories.map((category) => ({
          ...category,
          qualifications: counts.get(category.id) ?? 0,
        }))
      )
      setLoadState("ready")
    })().catch(() => {
      if (!request.signal.aborted) setLoadState("error")
    })
    return () => {
      request.abort()
    }
  }, [])

  const columns: Array<ColumnDef<DataTableFeatures, Category>> = [
    { accessorKey: "code", header: t("agencyWork.code") },
    {
      accessorKey: "label",
      header: t("common.name"),
      cell: ({ row }) => (
        <CacesCategoryBadge
          code={row.original.code}
          label={row.original.label}
        />
      ),
    },
    {
      accessorKey: "qualifications",
      header: t("ui.cacesCategories.qualifications"),
    },
  ]

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">
          {t("ui.reference.eyebrow")}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("ui.cacesCategories.title")}
        </h1>
        <p className="text-muted-foreground">
          {t("ui.cacesCategories.description")}
        </p>
      </header>
      <DataTableToolbar
        search={
          <Input
            aria-label={t("ui.cacesCategories.search")}
            placeholder={t("ui.cacesCategories.search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        }
      />
      {loadState === "loading" && <p role="status">{t("common.loading")}</p>}
      {loadState === "error" && (
        <p role="alert" className="text-destructive">
          {t("ui.reference.loadFailed")}
        </p>
      )}
      {loadState === "ready" && (
        <DataTable
          columns={columns}
          data={categories}
          searchValue={query}
          searchLocale={i18n.language}
          getSearchText={(category) => `${category.code} ${category.label}`}
          emptyMessage={t("ui.reference.empty")}
        />
      )}
    </main>
  )
}
