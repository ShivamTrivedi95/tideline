import { useState } from 'react'
import { Button } from 'react-aria-components'
import type { Field } from '../engine/query'
import type { LogRow } from '../engine/schema'
import { useI18n } from '../lib/i18n'
import { Code, Latency, LevelText, Status } from './cells'
import { CloseIcon } from './icons'

/** Compact JSON is hard to read, so give it room. */
function pretty(line: string) {
  try {
    return JSON.stringify(JSON.parse(line), null, 2)
  } catch {
    return line
  }
}

type Props = { row: LogRow; timed: boolean; onClose: () => void; onFilter: (field: Field, value: string) => void }

export function Detail({ row, timed, onClose, onFilter }: Props) {
  const { t, date, timeMs } = useI18n()
  const [copied, setCopied] = useState(-1)
  const copy = async () => {
    const { seq: _, line, ts, ...rest } = row
    try {
      await navigator.clipboard.writeText(line ?? JSON.stringify({ time: new Date(ts).toISOString(), ...rest }, null, 2))
      setCopied(row.seq)
    } catch {
      // Clipboard blocked by the browser: the button simply keeps its label.
    }
  }
  const fields: { id: Field; value: string; show: React.ReactNode }[] = [
    { id: 'level', value: row.level, show: <LevelText level={row.level} /> },
    { id: 'service', value: row.service, show: <Code>{row.service}</Code> },
    { id: 'region', value: row.region, show: <Code>{row.region}</Code> },
    { id: 'method', value: row.method, show: <Code>{row.method}</Code> },
    { id: 'path', value: row.path, show: <Code>{row.path}</Code> },
    { id: 'status', value: row.status ? String(row.status) : '', show: <Status value={row.status} /> },
    { id: 'latency', value: '', show: row.latency >= 0 && <Latency value={row.latency} /> },
    { id: 'trace', value: row.trace, show: <Code>{row.trace}</Code> },
  ]
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-2 p-4 pb-3">
        <p dir="auto" className="flex-1 text-base font-semibold text-pretty">{row.message}</p>
        <Button className="btn -me-1.5 -mt-1" aria-label={t.close} onPress={onClose}><CloseIcon /></Button>
      </div>
      {timed && <p className="px-4 pb-3 text-muted">{date(row.ts)} <bdi>{timeMs(row.ts)}</bdi></p>}
      <div className="flex-1 overflow-auto px-4" tabIndex={0} role="group" aria-label={t.details}>
      <dl>
        {fields.filter(({ id, value }) => value || (id === 'latency' && row.latency >= 0)).map(({ id, value, show }) => (
          <div key={id} className="grid min-h-10 grid-cols-[6.5rem_1fr_auto] items-center gap-2 border-t border-line">
            <dt className="text-muted">{t.col[id]}</dt>
            <dd className="min-w-0 truncate">{show}</dd>
            <dd>
              {value && (
                <Button className="btn text-tide" aria-label={`${t.filterBy} ${t.col[id]}: ${value}`} onPress={() => onFilter(id, value)}>
                  {t.filterBy}
                </Button>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {row.line && (
        <div className="border-t border-line py-3">
          <p className="text-muted">{t.original}</p>
          <pre dir="ltr" className="mt-1.5 text-[0.8125rem] leading-relaxed break-words whitespace-pre-wrap">{pretty(row.line)}</pre>
        </div>
      )}
      </div>
      <div className="border-t border-line p-3">
        <Button className="btn w-full border border-line" onPress={copy}>{copied === row.seq ? t.copied : row.line ? t.copyOriginal : t.copyLine}</Button>
      </div>
    </div>
  )
}
