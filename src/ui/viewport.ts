import { useSyncExternalStore } from 'react'

/** Everything the layout needs to know about the screen, from a folded phone to a 4K monitor. */
function read() {
  const width = innerWidth
  const height = innerHeight
  return {
    /** Phones, and foldables while closed: two-line rows and one menu. */
    compact: width < 640,
    /** Columns that would push the message off the screen. The Columns menu can still show them. */
    tight: width < 640 ? [] : width < 768 ? ['method', 'path', 'latency'] : width < 1024 ? ['method', 'path'] : [],
    /** Matches the root font sizes in index.css, for the few sizes that have to be numbers. */
    scale: scaleFor(width),
    /** A phone on its side has room for either the chart or the rows, and the rows matter more. */
    chart: height < 480 ? 0 : height < 760 ? 80 : height < 1100 ? 128 : height < 1700 ? 184 : 280,
  }
}
export const scaleFor = (width: number) => (width >= 3800 ? 1.5 : width >= 3000 ? 1.25 : width >= 2400 ? 1.125 : 1)

let current = read()
function snapshot() {
  const next = read()
  if (JSON.stringify(next) !== JSON.stringify(current)) current = next
  return current
}

export const useViewport = () =>
  useSyncExternalStore((l) => (window.addEventListener('resize', l), () => window.removeEventListener('resize', l)), snapshot)
