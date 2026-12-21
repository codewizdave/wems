import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { Button } from "@electron-template/ui/components/button"
import { getORPCClient, initORPC } from "@/lib/orpc"

type ArchiveType =
  | "employee"
  | "contract"
  | "caces"
  | "medicalVisit"
  | "training"
  | "authorization"
  | "document"
type ArchiveRow = {
  id: number
  type: ArchiveType
  label: string
  detail: string
  archivedAt: Date
}
export const Route = createFileRoute("/_app/archives")({
  component: ArchivesPage,
})

function ArchivesPage() {
  const [rows, setRows] = useState<Array<ArchiveRow>>([])
  const [error, setError] = useState("")
  const load = async () => {
    await initORPC()
    const archives = await getORPCClient().listArchives()
    setRows(
      [
        ...archives.employees.map((row) => ({
          ...row,
          type: "employee" as const,
        })),
        ...archives.contracts.map((row) => ({
          ...row,
          type: "contract" as const,
        })),
        ...archives.caces.map((row) => ({ ...row, type: "caces" as const })),
        ...archives.medicalVisits.map((row) => ({
          ...row,
          type: "medicalVisit" as const,
        })),
        ...archives.trainings.map((row) => ({
          ...row,
          type: "training" as const,
        })),
        ...archives.authorizations.map((row) => ({
          ...row,
          type: "authorization" as const,
        })),
        ...archives.documents.map((row) => ({
          ...row,
          type: "document" as const,
        })),
      ]
        .filter((row) => row.archivedAt !== null)
        .map((row) => ({ ...row, archivedAt: new Date(row.archivedAt ?? 0) }))
    )
  }
  useEffect(() => {
    void load().catch(() => setError("Archives could not be loaded."))
  }, [])
  const restore = async (row: ArchiveRow) => {
    try {
      await initORPC()
      await getORPCClient().restoreRecord({ type: row.type, id: row.id })
      await load()
    } catch {
      setError("Record could not be restored.")
    }
  }
  const permanentlyDelete = async (row: ArchiveRow) => {
    if (
      !window.confirm(
        `Permanently delete ${row.label} ${row.detail}? This cannot be undone.`
      )
    )
      return
    try {
      await initORPC()
      await getORPCClient().permanentlyDeleteRecord({
        type: row.type,
        id: row.id,
      })
      await load()
    } catch {
      setError("Record could not be permanently deleted.")
    }
  }
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 lg:p-8">
      <header>
        <p className="text-sm text-muted-foreground">WEMS · Records</p>
        <h1 className="text-3xl font-semibold tracking-tight">Archives</h1>
        <p className="text-muted-foreground">
          Archived items remain available here and can be restored at any time.
        </p>
      </header>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <section className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-4 py-3">Record</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Archived</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={`${row.type}-${row.id}`}>
                <td className="px-4 py-3 font-medium">
                  {row.label} {row.detail}
                </td>
                <td className="px-4 py-3">{row.type}</td>
                <td className="px-4 py-3">
                  {row.archivedAt.toLocaleDateString()}
                </td>
                <td className="flex gap-2 px-4 py-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void restore(row)}
                  >
                    Restore
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void permanentlyDelete(row)}
                  >
                    Delete permanently
                  </Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  className="px-4 py-8 text-center text-muted-foreground"
                  colSpan={4}
                >
                  Archive is empty.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  )
}
