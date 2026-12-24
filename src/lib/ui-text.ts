"use client"

import { useSyncExternalStore } from "react"
import { UI_TEXT, UI_TEXT_LANGUAGES } from "./ui-text-catalog"
import { interpolate, type TFn } from "./interpolate"
import { getUiLanguage, subscribeUiLanguage } from "./ui-language"

/**
 * This package's own strings, translated once in {@link UI_TEXT}. The active language is a small external
 * store set by `createAppI18n`, since react-i18next is only an optional peer; an app `t` still wins when it has a translation.
 */

function fromCatalog(key: string): string | undefined {
  const base = getUiLanguage()?.split("-")[0]
  const column = base === undefined ? -1 : UI_TEXT_LANGUAGES.indexOf(base)
  if (column < 0) return undefined
  return UI_TEXT[key]?.[column]
}

/** Resolve a string outside React (class components, non-render code); prefer {@link useUiText} in components. */
export const uiText: TFn = (key, vars) => interpolate(fromCatalog(key) ?? key, vars)

/** Resolve this package's strings and re-render on a language change; `override` wins when it returns more than the key. */
export function useUiText(override?: TFn): TFn {
  useSyncExternalStore(subscribeUiLanguage, getUiLanguage, getUiLanguage)

  return (key, vars) => {
    if (override) {
      const translated = override(key, vars)
      if (translated !== interpolate(key, vars)) return translated
    }
    return uiText(key, vars)
  }
}

export function useUiLanguage(): string | undefined {
  return useSyncExternalStore(subscribeUiLanguage, getUiLanguage, getUiLanguage)
}
