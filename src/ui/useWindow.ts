import { useVirtualizer } from '@tanstack/react-virtual'
import { useEffect, type RefObject } from 'react'
import type { StreamClient } from '../engine/client'

/**
 * The only place that reads things React Compiler can't track: the virtualizer and the row cache
 * both change in place. It hands plain, fresh values to components, which stay compiled.
 */
export function useWindow(client: StreamClient, scroller: RefObject<HTMLDivElement | null>, count: number, rowHeight: number) {
  'use no memo'
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    overscan: 8,
  })
  useEffect(() => virtualizer.measure(), [virtualizer, rowHeight])

  const items = virtualizer.getVirtualItems()
  const first = items[0]?.index ?? 0
  const last = items.at(-1)?.index ?? 0
  useEffect(() => client.need(first, last))

  return {
    height: virtualizer.getTotalSize(),
    rows: items.map(({ index, start }) => ({ index, start, row: client.row(index) ?? client.heldRow(index) })),
    scrollTo: (index: number) => virtualizer.scrollToIndex(index, { align: 'auto' }),
  }
}
