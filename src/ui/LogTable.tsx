import { flexRender, useTable } from '@tanstack/react-table'
import { useImperativeHandle, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type Ref, type RefObject } from 'react'
import { Button } from 'react-aria-components'
import type { StreamClient } from '../engine/client'
import type { Frame, LogRow, Sort } from '../engine/schema'
import { useI18n } from '../lib/i18n'
import { LevelText, Status, Time } from './cells'
import { columns, features, isNumeric, type ColumnId } from './columns'
import { DownIcon, UpIcon } from './icons'
import type { ColumnLayout } from './useColumnLayout'
import { useWindow } from './useWindow'

export const ROW = 30
export const ROW_COMPACT = 56
/** Row elements are reused as you scroll instead of rebuilt. More than ever fit on a screen at once. */
const POOL = 256

type Props = {
  client: StreamClient
  frame: Frame
  /** Changes when rows arrive from the worker. A file sends no frames in between, so this is what redraws. */
  pages: number
  paused: boolean
  /** A finished file, where there is no place to mark as "you stopped here". */
  whole: boolean
  sort: Sort | null
  compact: boolean
  scale: number
  layout: ColumnLayout
  active: number | null
  scroller: RefObject<HTMLDivElement | null>
  scrollTo: Ref<(index: number) => void>
  onSort: (sort: Sort | null) => void
  onOpen: (index: number, row: LogRow) => void
}

export function LogTable(props: Props) {
  // The resize handlers and pinned offsets are read through table methods the compiler can't see into.
  'use no memo'
  const { client, frame, paused, whole, sort, compact, scale, layout, active, scroller, onSort, onOpen } = props
  const { t, dir } = useI18n()
  const rowHeight = (compact ? ROW_COMPACT : ROW) * scale
  const view = useWindow(client, scroller, frame.count, rowHeight)
  const table = useTable({
    features,
    columns,
    // Only the rows on screen. Filtering and sorting half a million events is the worker's job.
    data: view.rows.flatMap(({ row }) => row ?? []),
    getRowId: (row) => String(row.seq),
    manualSorting: true,
    columnResizeMode: 'onChange',
    columnResizeDirection: dir,
    state: layout.state,
    onColumnSizingChange: layout.setSizing,
  })
  const live = !paused
  const lastTop = useRef(0)
  const head = useRef<HTMLDivElement>(null)

  useImperativeHandle(props.scrollTo, () => view.scrollTo)
  // Live means pinned to the newest row. Before paint, so the list never shows a gap.
  useLayoutEffect(() => {
    const el = scroller.current
    if (live && el) el.scrollTop = el.scrollHeight
  }, [live, frame, scroller, rowHeight])

  const headers = table.getHeaderGroups()[0].headers
  const look = new Map(headers.map(({ column }) => {
    const { id } = column
    const pinned = column.getIsPinned() === 'start'
    const style: CSSProperties = {
      width: column.getSize(),
      flex: id === 'message' ? `1 0 ${column.getSize()}px` : 'none',
      ...(pinned && { position: 'sticky', insetInlineStart: column.getStart('start'), zIndex: 1 }),
    }
    const className = `flex h-full items-center px-3 ${isNumeric(id) ? 'justify-end' : ''}`
    return [id, { pinned, style, className }] as const
  }))
  const models = new Map(table.getCoreRowModel().rows.map((r) => [r.original.seq, r]))

  const toggleSort = (id: ColumnId) => {
    if (sort?.id !== id) onSort({ id, desc: isNumeric(id) || id === 'level' } as Sort)
    else if (sort.desc === (isNumeric(id) || id === 'level')) onSort({ ...sort, desc: !sort.desc })
    else onSort(null)
  }
  const nudge = (e: KeyboardEvent, id: string) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    const wider = (e.key === 'ArrowRight') === (dir === 'ltr')
    const column = table.getColumn(id)!
    const min = column.columnDef.minSize ?? 60
    layout.setSizing((s) => ({ ...s, [id]: Math.max(min, column.getSize() + (wider ? 16 : -16)) }))
    e.preventDefault()
  }

  // The header lives outside the scrolling area. Inside it, a sticky header sits millions of pixels down,
  // where browsers round positions unevenly, and on scaled displays it visibly shook.
  return (
    <div className="flex h-full flex-col">
      <div
        ref={head}
        id="log-head"
        role="rowgroup"
        className={compact ? 'sr-only' : 'shrink-0 overflow-hidden will-change-transform border-b border-line bg-bg [scrollbar-gutter:stable]'}
        // Tabbing to a header that is off to the side scrolls this strip, so the rows follow.
        onScroll={(e) => scroller.current && (scroller.current.scrollLeft = e.currentTarget.scrollLeft)}
      >
        <div role="row" aria-rowindex={1} className="flex h-9 w-max min-w-full bg-bg">
          {headers.map((header) => {
            const { id, column } = header
            const key = id as ColumnId
            const sorted = sort?.id === key ? sort : null
            return (
              <div
                key={id}
                role="columnheader"
                aria-sort={sorted ? (sorted.desc ? 'descending' : 'ascending') : undefined}
                className="relative flex items-center bg-bg text-muted"
                style={look.get(id)?.style}
              >
                {column.getCanSort() ? (
                  <Button
                    onPress={() => toggleSort(key)}
                    className={`flex h-full w-full items-center gap-1 truncate px-3 outline-offset-[-2px] data-[hovered]:text-fg ${isNumeric(id) ? 'justify-end' : ''} ${sorted ? 'text-fg' : ''}`}
                  >
                    {t.col[key]}
                    {sorted && (sorted.desc ? <DownIcon /> : <UpIcon />)}
                  </Button>
                ) : (
                  <span className="px-3">{t.col[key]}</span>
                )}
                {!compact && (
                  <div
                    role="separator"
                    tabIndex={0}
                    aria-orientation="vertical"
                    aria-label={`${t.resize}: ${t.col[key]}`}
                    aria-valuenow={column.getSize()}
                    aria-valuemin={column.columnDef.minSize}
                    aria-valuemax={800}
                    onKeyDown={(e) => nudge(e, id)}
                    onMouseDown={(e) => header.getResizeHandler()(e)}
                    onTouchStart={(e) => header.getResizeHandler()(e)}
                    onDoubleClick={() => column.resetSize()}
                    className="absolute inset-y-0 -end-1 z-10 w-2 cursor-col-resize touch-none after:absolute after:inset-y-2 after:start-[3px] after:w-px after:bg-line hover:after:bg-tide focus-visible:after:bg-tide"
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>
      <div
        ref={scroller}
        role="grid"
        aria-owns="log-head"
        aria-label={t.logTable}
        aria-rowcount={frame.count + 1}
        aria-activedescendant={active === null ? undefined : `row-${active}`}
        tabIndex={0}
        data-testid="scroller"
        className="relative min-h-0 flex-1 overflow-auto overscroll-contain bg-surface [scrollbar-gutter:stable] outline-offset-[-2px]"
        onWheel={(e) => e.deltaY < 0 && client.pause()}
        onScroll={(e) => {
          const el = e.currentTarget
          if (head.current && head.current.scrollLeft !== el.scrollLeft) head.current.scrollLeft = el.scrollLeft
          const up = el.scrollTop < lastTop.current
          lastTop.current = el.scrollTop
          if (up && el.scrollHeight - el.clientHeight - el.scrollTop > rowHeight) client.pause()
        }}
      >
        <div role="rowgroup" className="relative w-max min-w-full" style={{ height: view.height }} onPointerDown={client.pause}>
          {view.rows.map(({ index, start, row }) => {
            const place = { height: rowHeight, transform: `translateY(${start}px)` }
            const frameClass = 'log-row absolute start-0 top-0 flex w-full items-center border-b border-line/50'
            if (!row) {
              return (
                <div key={index % POOL} role="row" aria-rowindex={index + 2} aria-busy className={frameClass} style={place}>
                  <span role="gridcell" className="mx-3 h-2 w-1/3 rounded-full bg-line" />
                </div>
              )
            }
            const shared = {
              id: `row-${index}`,
              role: 'row',
              'aria-rowindex': index + 2,
              'aria-selected': index === active,
              'data-level': row.level,
              'data-seq': row.seq,
              style: place,
              onClick: () => onOpen(index, row),
            }
            if (compact) {
              return (
                <div key={index % POOL} {...shared} className={`${frameClass} flex-col !items-stretch justify-center gap-0.5 px-3`}>
                  <div role="gridcell" className="flex gap-3 text-xs">
                    <Time value={row.ts} />
                    <LevelText level={row.level} />
                    <span dir="ltr">{row.service}</span>
                    <span className="ms-auto"><Status value={row.status} /></span>
                  </div>
                  <div role="gridcell" dir="auto" className="truncate">{row.message}</div>
                </div>
              )
            }
            return (
              <div key={index % POOL} {...shared} className={frameClass}>
                {models.get(row.seq)?.getVisibleCells().map((cell) => (
                  <div
                    key={cell.column.id}
                    role="gridcell"
                    data-pinned={look.get(cell.column.id)?.pinned || undefined}
                    className={look.get(cell.column.id)?.className}
                    style={look.get(cell.column.id)?.style}
                  >
                    <span className="min-w-0 truncate">{flexRender(cell.column.columnDef.cell, cell.getContext())}</span>
                  </div>
                ))}
              </div>
            )
          })}
          {paused && !whole && !sort && frame.count > 0 && <div className="absolute inset-x-0 bottom-0 z-10 h-0.5 bg-mark" />}
        </div>
      </div>
    </div>
  )
}
