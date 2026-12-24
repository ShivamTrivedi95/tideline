import { useEffect, useState, type ReactNode } from 'react'

/** As long as --dur-panel, the time `.presence` takes to leave. */
const LEAVE_MS = 220

/**
 * Lets something slide away before it's removed. Its look is in `.presence` in index.css. While it leaves it keeps
 * its last content, and can't be clicked or focused.
 */
export function Presence({ as: Tag = 'div', label, className, children }: { as?: 'div' | 'aside'; label?: string; className: string; children: ReactNode }) {
  const show = Boolean(children)
  const [last, setLast] = useState<ReactNode>(null)
  if (show && last !== children) setLast(children)

  useEffect(() => {
    if (show) return
    const id = setTimeout(() => setLast(null), LEAVE_MS)
    return () => clearTimeout(id)
  }, [show])

  const content = show ? children : last
  return content ? <Tag aria-label={label} inert={!show} data-leaving={!show || undefined} className={`presence ${className}`}>{content}</Tag> : null
}
