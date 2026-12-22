import { useState } from "react"
import { KeyRound, Save, Trash2 } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "./alert"
import { Badge } from "./badge"
import { Button } from "./button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./card"
import { Input } from "./input"
import { Label } from "./label"
import { Separator } from "./separator"
import { Spinner } from "./spinner"
import { useUiText } from "../lib/ui-text"
import type { TFn } from "../lib/interpolate"

export type RuntimeSettingSource = "database" | "environment" | "unset"

/** One entry as a server describes it; a secret's `value` is always null. */
export interface RuntimeSetting {
  key: string
  label: string
  description: string
  secret: boolean
  set: boolean
  source: RuntimeSettingSource
  value: string | null
}

export interface RuntimeSettingsPanelProps {
  settings: readonly RuntimeSetting[]
  canStoreSecrets: boolean
  /** Resolve true once saved, which empties the fields. */
  onSave: (values: Record<string, string>) => Promise<boolean>
  onClear: (key: string) => Promise<unknown>
  title?: string
  description?: string
  t?: TFn
  className?: string
}

const SOURCE_BADGE: Record<RuntimeSettingSource, { label: string; variant: "success" | "secondary" | "outline" }> = {
  database: { label: "Stored", variant: "success" },
  environment: { label: "From environment", variant: "secondary" },
  unset: { label: "Not set", variant: "outline" },
}

/** Operator-editable runtime settings: write-only secrets, a source badge per entry, and clearing a stored value. */
export function RuntimeSettingsPanel({
  settings,
  canStoreSecrets,
  onSave,
  onClear,
  title,
  description,
  t: appT,
  className,
}: RuntimeSettingsPanelProps) {
  const t = useUiText(appT)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)

  const filled = Object.entries(draft).filter(([, value]) => value.trim().length > 0)

  const run = async (id: string, action: () => Promise<void>) => {
    setBusy(id)
    try {
      await action()
    } finally {
      setBusy(null)
    }
  }

  const save = () =>
    run("save", async () => {
      if (await onSave(Object.fromEntries(filled))) setDraft({})
    })

  return (
    <Card data-slot="runtime-settings" className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="size-4" aria-hidden /> {title ?? t("Runtime settings")}
        </CardTitle>
        <CardDescription>
          {description ??
            t("Stored in this app's database and read on every request, secrets encrypted at rest. A stored value overrides the environment; clear it to fall back.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!canStoreSecrets && (
          <Alert variant="destructive">
            <AlertTitle>{t("Secrets cannot be stored")}</AlertTitle>
            <AlertDescription>{t("This deployment has no ENCRYPTION_KEY. Settings that are not secret still save.")}</AlertDescription>
          </Alert>
        )}
        {settings.map((setting, index) => {
          const badge = SOURCE_BADGE[setting.source]
          const id = `setting-${setting.key}`
          const locked = busy !== null || (setting.secret && !canStoreSecrets)
          return (
            <div key={setting.key} className="space-y-5">
              {index > 0 && <Separator />}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Label htmlFor={id}>{t(setting.label)}</Label>
                  <Badge variant={badge.variant}>{t(badge.label)}</Badge>
                  {setting.source === "database" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto"
                      disabled={busy !== null}
                      onClick={() => void run(`clear:${setting.key}`, async () => { await onClear(setting.key) })}
                    >
                      {busy === `clear:${setting.key}` ? <Spinner size="sm" /> : <Trash2 className="size-3.5" aria-hidden />} {t("Clear")}
                    </Button>
                  )}
                </div>
                <Input
                  id={id}
                  type={setting.secret ? "password" : "text"}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={locked}
                  placeholder={setting.secret ? (setting.set ? t("Set. Leave blank to keep.") : t("Not set")) : (setting.value ?? t("Not set"))}
                  value={draft[setting.key] ?? ""}
                  onChange={(event) => { setDraft((current) => ({ ...current, [setting.key]: event.target.value })) }}
                />
                <p className="text-xs text-muted-foreground">{t(setting.description)}</p>
              </div>
            </div>
          )
        })}
        <Button variant="solid" disabled={busy !== null || filled.length === 0} onClick={() => void save()}>
          {busy === "save" ? <Spinner size="sm" /> : <Save className="size-4" aria-hidden />} {t("Save settings")}
        </Button>
      </CardContent>
    </Card>
  )
}
