import { useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { strToU8, zipSync } from "fflate"
import { Button } from "@electron-template/ui/components/button"
import { getORPCClient, initORPC } from "@/lib/orpc"

export const Route = createFileRoute("/_app/settings/backup")({
  component: BackupPage,
})
function BackupPage() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const exportFull = async () => {
    setBusy(true)
    try {
      await initORPC()
      const data = await getORPCClient().exportAllData()
      const entries: Record<string, Uint8Array> = {
        "wems-export.json": strToU8(
          JSON.stringify(
            { exportedAt: data.exportedAt, records: data.records },
            null,
            2
          )
        ),
      }
      data.files.forEach((file, index) => {
        const safeName = file.originalName
          .replaceAll("<", "_")
          .replaceAll(">", "_")
          .replaceAll(":", "_")
          .replaceAll('"', "_")
          .replaceAll("/", "_")
          .replaceAll("\\", "_")
          .replaceAll("|", "_")
          .replaceAll("?", "_")
          .replaceAll("*", "_")
        entries[`documents/${String(index + 1).padStart(4, "0")}-${safeName}`] =
          Uint8Array.from(atob(file.contentBase64), (character) =>
            character.charCodeAt(0)
          )
      })
      const archive = zipSync(entries, { level: 6 })
      const url = URL.createObjectURL(
        new Blob([archive], { type: "application/zip" })
      )
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `wems-full-export-${new Date().toISOString().slice(0, 10)}.zip`
      anchor.click()
      URL.revokeObjectURL(url)
      setMessage(
        "Full export is ready. Archived records and documents are included."
      )
    } catch {
      setMessage("The full export could not be created.")
    } finally {
      setBusy(false)
    }
  }
  const backupNow = async () => {
    setBusy(true)
    try {
      await initORPC()
      await getORPCClient().createManualBackup()
      setMessage("Local backup created successfully.")
    } catch {
      setMessage("Local backup could not be created.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6 lg:p-8">
      <header>
        <p className="text-sm text-muted-foreground">Settings</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Backup and export
        </h1>
        <p className="text-muted-foreground">
          Create a local database backup or export all records and documents to
          a ZIP file.
        </p>
      </header>
      <section className="grid gap-4 rounded-xl border bg-card p-4 md:grid-cols-2">
        <div>
          <h2 className="font-medium">Manual local backup</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Creates a SQLite snapshot and a copy of uploaded documents inside
            the application data directory.
          </p>
          <Button
            className="mt-3"
            disabled={busy}
            onClick={() => void backupNow()}
          >
            Create backup now
          </Button>
        </div>
        <div className="border-t pt-4">
          <h2 className="font-medium">Full project export</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Includes every record, status history, archived data and uploaded
            document.
          </p>
          <Button
            className="mt-3"
            variant="outline"
            disabled={busy}
            onClick={() => void exportFull()}
          >
            Export full project ZIP
          </Button>
        </div>
        {message && (
          <p role="status" className="text-sm text-muted-foreground">
            {message}
          </p>
        )}
      </section>
    </main>
  )
}
