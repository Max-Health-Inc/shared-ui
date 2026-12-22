/** A translate function: the English source string as the key, `{{var}}` placeholders filled from `vars`. */
export type TFn = (key: string, vars?: Record<string, string | number>) => string

/** Fill `{{var}}` placeholders; an unknown name is left visible rather than blanked. */
export function interpolate(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = vars[name]
    return value === undefined ? `{{${name}}}` : String(value)
  })
}

/** Returns the key itself, interpolated — the English fallback. */
export const identityT: TFn = (key, vars) => interpolate(key, vars)
