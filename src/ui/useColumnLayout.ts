import type { ColumnPinningState, ColumnSizingState } from '@tanstack/react-table'
import { useState } from 'react'
import { COLUMN_IDS, COLUMN_SIZES } from './columns'

const start = {
  columnOrder: COLUMN_IDS as string[],
  columnVisibility: { region: false } as Record<string, boolean>,
  columnPinning: { start: ['ts'], end: [] } as ColumnPinningState,
}

/** Column order, width, pinning and visibility, shared by the table and the Columns menu. */
export function useColumnLayout(empty: string[], days: boolean, tight: string[], scale: number) {
  const [columnSizing, setSizing] = useState<ColumnSizingState>({})
  const [rest, setRest] = useState(start)
  const { columnOrder, columnPinning } = rest
  // What someone chose in the menu beats what the screen size suggests.
  const columnVisibility: Record<string, boolean> = { ...Object.fromEntries(tight.map((id) => [id, false])), ...rest.columnVisibility }
  const sizes = Object.fromEntries(Object.entries({ ...COLUMN_SIZES, ...(days && { ts: 176 }) }).map(([id, n]) => [id, Math.round(n * scale)]))
  return {
    state: {
      ...rest,
      columnSizing: { ...sizes, ...columnSizing },
      columnVisibility: { ...columnVisibility, ...Object.fromEntries(empty.map((id) => [id, false])) },
    },
    /** Columns these logs have something for, in order. */
    available: columnOrder.filter((id) => !empty.includes(id)),
    setSizing,
    toggleVisible: (id: string) =>
      setRest((s) => ({ ...s, columnVisibility: { ...s.columnVisibility, [id]: columnVisibility[id] === false } })),
    togglePinned: (id: string) =>
      setRest((s) => ({
        ...s,
        columnPinning: {
          ...columnPinning,
          start: columnPinning.start.includes(id) ? columnPinning.start.filter((x) => x !== id) : [...columnPinning.start, id],
        },
      })),
    move: (id: string, step: 1 | -1) =>
      setRest((s) => {
        const order = [...columnOrder]
        const at = order.indexOf(id)
        let to = at + step
        while (empty.includes(order[to])) to += step
        if (!order[to]) return s
        ;[order[at], order[to]] = [order[to], order[at]]
        return { ...s, columnOrder: order }
      }),
    reset: () => {
      setSizing({})
      setRest(start)
    },
  }
}

export type ColumnLayout = ReturnType<typeof useColumnLayout>
