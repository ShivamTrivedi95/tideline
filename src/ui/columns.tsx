import {
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createColumnHelper,
  rowSortingFeature,
  tableFeatures,
} from '@tanstack/react-table'
import type { LogRow } from '../engine/schema'
import { Code, Latency, LevelText, Status, Time } from './cells'

export const features = tableFeatures({
  columnOrderingFeature,
  columnPinningFeature,
  columnSizingFeature,
  columnResizingFeature,
  columnVisibilityFeature,
  rowSortingFeature,
})

const helper = createColumnHelper<typeof features, LogRow>()
export const columns = helper.columns([
  helper.accessor('ts', { size: 128, minSize: 110, cell: (c) => <Time value={c.getValue()} /> }),
  helper.accessor('level', { size: 88, minSize: 70, cell: (c) => <LevelText level={c.getValue()} /> }),
  helper.accessor('service', { size: 104, minSize: 80, cell: (c) => <Code>{c.getValue()}</Code> }),
  helper.accessor('method', { size: 84, minSize: 70, cell: (c) => <Code>{c.getValue()}</Code> }),
  helper.accessor('path', { size: 152, minSize: 90, cell: (c) => <Code>{c.getValue()}</Code> }),
  helper.accessor('status', { size: 84, minSize: 70, cell: (c) => <Status value={c.getValue()} /> }),
  helper.accessor('latency', { size: 124, minSize: 90, cell: (c) => <Latency value={c.getValue()} /> }),
  helper.accessor('region', { size: 92, minSize: 70, cell: (c) => <Code>{c.getValue()}</Code> }),
  helper.accessor('message', { size: 280, minSize: 140, enableSorting: false, cell: (c) => <span dir="auto">{c.getValue()}</span> }),
])

export type ColumnId = 'ts' | 'level' | 'service' | 'method' | 'path' | 'status' | 'latency' | 'region' | 'message'
export const COLUMN_IDS: ColumnId[] = ['ts', 'level', 'service', 'method', 'path', 'status', 'latency', 'region', 'message']
export const COLUMN_SIZES = Object.fromEntries(columns.map((c) => [c.id ?? ('accessorKey' in c ? String(c.accessorKey) : ''), c.size!]))
export const isNumeric = (id: string) => id === 'status' || id === 'latency'
