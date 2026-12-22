import type { ColumnPinningState, ColumnSizingState } from '@tanstack/react-table'
import { useState } from 'react'
import { COLUMN_IDS } from './columns'

const start = {
  columnOrder: COLUMN_IDS as string[],
  columnVisibility: { region: false } as Record<string, boolean>,
  columnPinning: { start: ['ts'], end: [] } as ColumnPinningState,
}

/** Column order, width, pinning and visibility, shared by the table and the Columns menu. */
export function useColumnLayout() {
  const [columnSizing, setSizing] = useState<ColumnSizingState>({})
  const [rest, setRest] = useState(start)
  const { columnOrder, columnVisibility, columnPinning } = rest
  return {
    state: { columnSizing, ...rest },
    setSizing,
    toggleVisible: (id: string) =>
      setRest((s) => ({ ...s, columnVisibility: { ...columnVisibility, [id]: columnVisibility[id] === false } })),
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
        if (!order[at + step]) return s
        ;[order[at], order[at + step]] = [order[at + step], order[at]]
        return { ...s, columnOrder: order }
      }),
    reset: () => {
      setSizing({})
      setRest(start)
    },
  }
}

export type ColumnLayout = ReturnType<typeof useColumnLayout>
