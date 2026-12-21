import type { FormEvent } from "react"
import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { Button } from "@electron-template/ui/components/button"
import { Input } from "@electron-template/ui/components/input"
import { getORPCClient, initORPC } from "@/lib/orpc"

export const Route = createFileRoute("/_app/settings/alerts")({
  component: AlertSettingsPage,
})
function AlertSettingsPage() {
  const [values, setValues] = useState({
    yellowDays: "90",
    orangeDays: "60",
    redDays: "30",
  })
  const [message, setMessage] = useState("")
  useEffect(() => {
    void (async () => {
      await initORPC()
      const settings = await getORPCClient().getAlertSettings()
      setValues({
        yellowDays: String(settings.yellowDays),
        orangeDays: String(settings.orangeDays),
        redDays: String(settings.redDays),
      })
    })().catch(() => setMessage("Alert settings could not be loaded."))
  }, [])
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    try {
      await initORPC()
      await getORPCClient().updateAlertSettings({
        yellowDays: Number(values.yellowDays),
        orangeDays: Number(values.orangeDays),
        redDays: Number(values.redDays),
      })
      setMessage("Alert thresholds saved.")
    } catch {
      setMessage("Use values ordered yellow > orange > red.")
    }
  }
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6 lg:p-8">
      <header>
        <p className="text-sm text-muted-foreground">Settings</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Alert thresholds
        </h1>
        <p className="text-muted-foreground">
          Configure the yellow, orange and red expiry windows used by the alerts
          page.
        </p>
      </header>
      <form
        onSubmit={(event) => void save(event)}
        className="grid gap-4 rounded-xl border bg-card p-5"
      >
        <label className="grid gap-1 text-sm font-medium">
          Yellow warning (days)
          <Input
            type="number"
            min="1"
            max="365"
            required
            value={values.yellowDays}
            onChange={(event) =>
              setValues({ ...values, yellowDays: event.target.value })
            }
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Orange warning (days)
          <Input
            type="number"
            min="1"
            max="365"
            required
            value={values.orangeDays}
            onChange={(event) =>
              setValues({ ...values, orangeDays: event.target.value })
            }
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Red warning (days)
          <Input
            type="number"
            min="1"
            max="365"
            required
            value={values.redDays}
            onChange={(event) =>
              setValues({ ...values, redDays: event.target.value })
            }
          />
        </label>
        <Button type="submit">Save thresholds</Button>
        {message && (
          <p role="status" className="text-sm text-muted-foreground">
            {message}
          </p>
        )}
      </form>
    </main>
  )
}
