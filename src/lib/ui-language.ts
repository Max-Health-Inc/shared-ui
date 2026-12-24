let language: string | undefined
const listeners = new Set<() => void>()

export function setUiLanguage(next: string | undefined): void {
  if (next === language) return
  language = next
  for (const listener of listeners) listener()
}

export function getUiLanguage(): string | undefined {
  return language
}

export function subscribeUiLanguage(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
