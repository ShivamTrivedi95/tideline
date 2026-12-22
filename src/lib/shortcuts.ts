import { useEffect, useEffectEvent } from 'react'

export const SHORTCUTS = [
  { id: 'filter', keys: ['/'] },
  { id: 'space', keys: ['Space'] },
  { id: 'move', keys: ['↑', '↓'] },
  { id: 'open', keys: ['Enter'] },
  { id: 'newest', keys: ['End'] },
  { id: 'language', keys: ['L'] },
  { id: 'theme', keys: ['T'] },
  { id: 'escape', keys: ['Esc'] },
  { id: 'own', keys: ['O'] },
  { id: 'about', keys: ['I'] },
  { id: 'help', keys: ['?'] },
] as const

/**
 * The letter on the key someone meant. With an Arabic layout active, the L key types "م", so for
 * anything outside Latin fall back to the physical key.
 */
export function keyOf(e: Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey'>) {
  if (e.key === '?' || e.key === '؟') return '?'
  if (e.code === 'Slash' && !/^[a-z]$/i.test(e.key)) return e.shiftKey ? '?' : '/'
  if (e.key.length === 1 && e.key.charCodeAt(0) > 127 && e.code.startsWith('Key')) return e.code.slice(3).toLowerCase()
  return e.key.length === 1 ? e.key.toLowerCase() : e.key
}

const TYPING = 'input, textarea, select, [contenteditable]'
/** Things that already do something with Enter, Space or the arrow keys. */
const OWNS_KEYS = 'button, a, input, [role=slider], [role=separator]'
const OVERLAY = '[role=dialog]:not([data-exiting]), [role=menu]:not([data-exiting]), [role=listbox]:not([data-exiting], [hidden])'

export function useShortcuts(handle: (key: string) => boolean) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
    const target = e.target as HTMLElement
    if (target.closest(TYPING) || document.querySelector(OVERLAY)) return
    const key = keyOf(e)
    if (key.length > 1 || key === ' ') {
      if (key !== 'Escape' && target.closest(OWNS_KEYS)) return
    }
    if (handle(key)) e.preventDefault()
  })
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
