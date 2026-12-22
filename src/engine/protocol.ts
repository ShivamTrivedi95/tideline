import type { Term } from './query'
import type { FileInfo, Frame, LogRow, Sort, TimeRange } from './schema'
import type { Scenario } from './source'

export type ToWorker =
  | { type: 'start'; capacity: number; frameMs: number }
  | { type: 'load'; blob: Blob; name: string; capacity: number }
  | { type: 'terms'; terms: Term[] }
  | { type: 'freeze'; asOf: number }
  | { type: 'resume' }
  | { type: 'range'; range: TimeRange | null }
  | { type: 'sort'; sort: Sort | null }
  | { type: 'rows'; view: number; from: number; to: number }
  | { type: 'source'; rate: number; scenario: Scenario; connected: boolean }
  | { type: 'visible'; visible: boolean }

export type FileProblem = 'empty' | 'binary' | 'large' | 'unreadable'

export type FromWorker =
  | { type: 'progress'; done: number }
  | { type: 'loaded'; file: FileInfo }
  | { type: 'problem'; problem: FileProblem }
  | { type: 'frame'; frame: Frame }
  | { type: 'rows'; view: number; from: number; rows: LogRow[] }
