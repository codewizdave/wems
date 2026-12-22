import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { Button } from "@electron-template/ui/components/button"
import { Input } from "@electron-template/ui/components/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@electron-template/ui/components/dialog"
import { getORPCClient, initORPC } from "@/lib/orpc"

type Kind =
  | "contractType"
  | "position"
  | "department"
  | "workLocation"
  | "agency"
type Item = { kind: Kind; id: number; name: string; detail: string }
const labels: Record<Kind, string> = {
  contractType: "ui.reference.contractTypes",
  position: "ui.reference.positions",
  department: "ui.reference.departments",
  workLocation: "ui.reference.locations",
  agency: "ui.reference.agencies",
}
export const Route = createFileRoute("/_app/settings/reference-data")({
  component: ReferenceDataPage,
})

function ReferenceDataPage() {
  const { t } = useTranslation()
  const [items, setItems] = useState<Array<Item>>([])
  const [kind, setKind] = useState<Kind>("contractType")
  const [name, setName] = useState("")
  const [fixedTerm, setFixedTerm] = useState(false)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState("")
  const load = async () => {
    await initORPC()
    const data = await getORPCClient().listReferenceData()
    setItems([
      ...data.contractTypes.map((row) => ({
        kind: "contractType" as const,
        id: row.id,
        name: row.name,
        detail: row.isFixedTerm
          ? t("ui.reference.fixed")
          : t("ui.reference.open"),
      })),
      ...data.positions.map((row) => ({
        kind: "position" as const,
        id: row.id,
        name: row.name,
        detail: row.code,
      })),
      ...data.departments.map((row) => ({
        kind: "department" as const,
        id: row.id,
        name: row.name,
        detail: row.code,
      })),
      ...data.workLocations.map((row) => ({
        kind: "workLocation" as const,
        id: row.id,
        name: row.name,
        detail: row.code,
      })),
      ...data.agencies.map((row) => ({
        kind: "agency" as const,
        id: row.id,
        name: row.name,
        detail: row.code,
      })),
    ])
  }
  useEffect(() => {
    void load().catch(() => setError(t("ui.reference.loadFailed")))
  }, [])
  const create = async () => {
    try {
      await initORPC()
      await getORPCClient().createReferenceItem({
        kind,
        name: name.trim(),
        isFixedTerm: kind === "contractType" ? fixedTerm : undefined,
      })
      setName("")
      setOpen(false)
      await load()
    } catch {
      setError(t("ui.reference.createFailed"))
    }
  }
  const archive = async (item: Item) => {
    try {
      await initORPC()
      await getORPCClient().archiveReferenceItem({
        kind: item.kind,
        id: item.id,
      })
      await load()
    } catch {
      setError(t("ui.reference.archiveFailed"))
    }
  }
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <header>
        <p className="text-sm text-muted-foreground">{t("nav.settings")}</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("ui.reference.title")}
        </h1>
        <p className="text-muted-foreground">{t("ui.reference.description")}</p>
      </header>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}>{t("ui.reference.add")}</Button>
      </div>
      {(Object.keys(labels) as Array<Kind>).map((group) => (
        <section
          key={group}
          className="overflow-hidden rounded-xl border bg-card"
        >
          <header className="border-b px-5 py-3 font-medium">
            {t(labels[group])}
          </header>
          <div className="divide-y">
            {items
              .filter((item) => item.kind === group)
              .map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium">{item.name}</p>
                    <p className="text-muted-foreground">{item.detail}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void archive(item)}
                  >
                    {t("common.archive")}
                  </Button>
                </div>
              ))}
            {items.filter((item) => item.kind === group).length === 0 && (
              <p className="px-5 py-4 text-sm text-muted-foreground">
                {t("ui.reference.empty")}
              </p>
            )}
          </div>
        </section>
      ))}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ui.reference.add")}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <label className="grid gap-1 text-sm font-medium">
              {t("ui.reference.type")}
              <select
                className="h-9 rounded-md border bg-background px-3 font-normal"
                value={kind}
                onChange={(event) => setKind(event.target.value as Kind)}
              >
                {(Object.keys(labels) as Array<Kind>).map((item) => (
                  <option key={item} value={item}>
                    {labels[item]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              {t("common.name")}
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            {kind === "contractType" && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={fixedTerm}
                  onChange={(event) => setFixedTerm(event.target.checked)}
                />
                Fixed-term contract
              </label>
            )}
            <Button disabled={!name.trim()} onClick={() => void create()}>
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  )
}
