import { useSyncExternalStore } from 'react'
import type { Locale } from './i18n'

type Prefs = { theme: 'light' | 'dark'; locale: Locale; introduced: boolean }
const root = document.documentElement
const listeners = new Set<() => void>()
function introduced() {
  try {
    return Boolean(JSON.parse(localStorage.getItem('tideline') ?? '{}').introduced)
  } catch {
    return false
  }
}
let prefs: Prefs = {
  theme: root.dataset.theme === 'light' ? 'light' : 'dark',
  locale: root.lang === 'ar' ? 'ar' : 'en',
  introduced: introduced(),
}

export function setPrefs(patch: Partial<Prefs>) {
  prefs = { ...prefs, ...patch }
  root.dataset.theme = prefs.theme
  root.lang = prefs.locale
  root.dir = prefs.locale === 'ar' ? 'rtl' : 'ltr'
  try {
    localStorage.setItem('tideline', JSON.stringify(prefs))
  } catch {
    // Private browsing: the choice lasts for this visit.
  }
  for (const l of listeners) l()
}

export const usePrefs = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => prefs,
  )
