import { useState } from 'react'
import { Button } from 'react-aria-components'
import type { Field } from '../engine/query'
import type { LogRow } from '../engine/schema'
import { useI18n } from '../lib/i18n'
import { Code, Latency, LevelText, Status } from './cells'
import { CloseIcon } from './icons'

type Props = { row: LogRow; onClose: () => void; onFilter: (field: Field, value: string) => void }

export function Detail({ row, onClose, onFilter }: Props) {
  const { t, date, timeMs } = useI18n()
  const [copied, setCopied] = useState(-1)
  const copy = async () => {
    const { seq: _, ts, ...rest } = row
    try {
      await navigator.clipboard.writeText(JSON.stringify({ time: new Date(ts).toISOString(), ...rest }, null, 2))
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
    { id: 'status', value: String(row.status), show: <Status value={row.status} /> },
    { id: 'latency', value: '', show: <Latency value={row.latency} /> },
    { id: 'trace', value: row.trace, show: <Code>{row.trace}</Code> },
  ]
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-2 p-4 pb-3">
        <p dir="auto" className="flex-1 text-base font-semibold text-pretty">{row.message}</p>
        <Button className="btn -me-1.5 -mt-1" aria-label={t.close} onPress={onClose}><CloseIcon /></Button>
      </div>
      <p className="px-4 pb-3 text-muted">{date(row.ts)} <bdi>{timeMs(row.ts)}</bdi></p>
      <dl className="flex-1 overflow-auto px-4">
        {fields.map(({ id, value, show }) => (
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
      <div className="border-t border-line p-3">
        <Button className="btn w-full border border-line" onPress={copy}>{copied === row.seq ? t.copied : t.copyLine}</Button>
      </div>
    </div>
  )
}
