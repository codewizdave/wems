import type { FormEvent } from "react"
import { useEffect, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { Button } from "@electron-template/ui/components/button"
import { Input } from "@electron-template/ui/components/input"
import { getORPCClient, initORPC } from "@/lib/orpc"

export const Route = createFileRoute("/_app/settings/alerts")({
  component: AlertSettingsPage,
})
function AlertSettingsPage() {
  const { t } = useTranslation()
  const [values, setValues] = useState({
    yellowDays: "90",
    orangeDays: "60",
    redDays: "30",
  })
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    void (async () => {
      await initORPC()
      const settings = await getORPCClient().getAlertSettings()
      setValues({
        yellowDays: String(settings.yellowDays),
        orangeDays: String(settings.orangeDays),
        redDays: String(settings.redDays),
      })
    })()
      .catch(() => setMessage(t("ui.settings.loadFailed")))
      .finally(() => setLoading(false))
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
      setMessage(t("ui.settings.saved"))
    } catch {
      setMessage(t("ui.settings.invalid"))
    }
  }
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6 lg:p-8">
      <header>
        <p className="text-sm text-muted-foreground">{t("settings.title")}</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {t("ui.settings.alertsTitle")}
        </h1>
        <p className="text-muted-foreground">{t("ui.settings.description")}</p>
      </header>
      <form
        onSubmit={(event) => void save(event)}
        className="grid gap-4 rounded-xl border bg-card p-5"
      >
        <label className="grid gap-1 text-sm font-medium">
          {t("ui.settings.yellow")}
          <Input
            disabled={loading}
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
          {t("ui.settings.orange")}
          <Input
            disabled={loading}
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
          {t("ui.settings.red")}
          <Input
            disabled={loading}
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
        <Button type="submit" disabled={loading}>
          {t("ui.settings.save")}
        </Button>
        {message && (
          <p role="status" className="text-sm text-muted-foreground">
            {message}
          </p>
        )}
      </form>
    </main>
  )
}
