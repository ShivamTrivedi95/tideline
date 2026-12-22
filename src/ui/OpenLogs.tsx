import { useEffect, useEffectEvent, useState } from 'react'
import { Button, Dialog, FileTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components'
import type { FileProblem } from '../engine/protocol'
import { useI18n } from '../lib/i18n'
import { CloseIcon, FileIcon } from './icons'

/** A small shop having a bad minute, in four formats, for anyone without a log file at hand. */
function sample() {
  const now = Date.now() - 60_000
  const iso = (s: number) => new Date(now + s * 1000).toISOString()
  return [
    `{"time":"${iso(0)}","level":"info","service":"cart","msg":"Item added","method":"POST","path":"/cart","status":201,"duration_ms":34}`,
    `{"time":"${iso(4)}","level":"info","service":"cart","msg":"Checkout started","method":"POST","path":"/checkout","status":200,"duration_ms":88}`,
    `time=${iso(9)} level=warn service=payments msg="Card provider is slow, trying again" path=/charge duration=1.9s`,
    `time=${iso(14)} level=error service=payments msg="Card provider timed out" path=/charge status=504 duration=5s`,
    `${iso(14)} ERROR Order 1042 was not placed`,
    '    at placeOrder (orders.js:88:11)',
    '    at checkout (cart.js:31:5)',
    `{"time":"${iso(31)}","level":"info","service":"cart","msg":"Checkout started","method":"POST","path":"/checkout","status":200,"duration_ms":91}`,
    `time=${iso(33)} level=info service=payments msg="Card charged" path=/charge status=201 duration=212ms`,
    `${iso(34)} INFO Order 1043 placed`,
    `{"time":"${iso(52)}","level":"info","service":"mail","msg":"Receipt sent","duration_ms":140}`,
  ].join('\n')
}

type Props = { isOpen: boolean; problem: FileProblem | null; onOpenChange: (open: boolean) => void; onLogs: (blob: Blob, name: string) => void }

export function OpenLogs({ isOpen, problem, onOpenChange, onLogs }: Props) {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const o = t.open
  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-3 sm:p-6">
      <Modal className="popover max-h-full w-full max-w-xl overflow-auto">
        <Dialog className="p-5 leading-relaxed outline-none sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <Heading slot="title" className="text-xl font-semibold tracking-tight">{o.title}</Heading>
            <Button slot="close" className="btn -me-2 px-2!" aria-label={t.close}><CloseIcon /></Button>
          </div>
          <p className="mt-1 text-pretty text-muted">{o.privacy}</p>
          {problem && <p role="alert" className="mt-4 text-pretty text-danger">{o.problems[problem]}</p>}

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-dashed border-muted/60 px-4 py-4">
            <FileTrigger onSelect={(files) => files?.[0] && onLogs(files[0], files[0].name)}>
              <Button className="btn bg-tide text-tide-fg data-[hovered]:bg-tide/90"><FileIcon />{o.choose}</Button>
            </FileTrigger>
            <span className="text-muted">{o.drop}</span>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <label htmlFor="own-logs" className="font-semibold">{o.paste}</label>
            <Button className="btn text-tide" onPress={() => setText(sample())}>{o.sample}</Button>
          </div>
          {/* Logs are code: they read left to right in Arabic too. */}
          <textarea
            id="own-logs"
            dir="ltr"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            wrap="off"
            aria-describedby="own-logs-formats"
            className="mt-1 h-40 w-full resize-y rounded-lg border border-line bg-surface p-3 text-base leading-relaxed outline-offset-0 sm:text-[0.8125rem]"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p id="own-logs-formats" className="min-w-0 flex-1 basis-64 text-[0.8125rem] text-pretty text-muted">{o.formats}</p>
            <Button
              className="btn border border-line data-[disabled]:opacity-50"
              isDisabled={!text.trim()}
              onPress={() => { onLogs(new Blob([text]), o.pasted); setText('') }}
            >
              {o.read}
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

/** Lets a file be dropped anywhere on the page, and says so while it is being dragged. */
export function DropAnywhere({ onLogs }: { onLogs: (blob: Blob, name: string) => void }) {
  const { t } = useI18n()
  const [over, setOver] = useState(false)
  const onDrag = useEffectEvent((e: DragEvent) => {
    if (!e.dataTransfer?.types.includes('Files')) return
    // Without this the browser would leave the page and open the file itself.
    e.preventDefault()
    setOver(e.type === 'dragover')
    const file = e.type === 'drop' && e.dataTransfer.files[0]
    if (file) onLogs(file, file.name)
  })
  const onLeave = useEffectEvent((e: DragEvent) => {
    if (!e.relatedTarget) setOver(false)
  })
  useEffect(() => {
    window.addEventListener('dragover', onDrag)
    window.addEventListener('drop', onDrag)
    window.addEventListener('dragleave', onLeave)
    return () => {
      window.removeEventListener('dragover', onDrag)
      window.removeEventListener('drop', onDrag)
      window.removeEventListener('dragleave', onLeave)
    }
  }, [])
  if (!over) return null
  return (
    <div className="pointer-events-none fixed inset-3 z-[60] grid place-items-center rounded-xl border-2 border-dashed border-tide bg-bg/90 text-center">
      <p className="text-xl font-semibold">{t.open.dropNow}<span className="mt-1 block text-sm font-normal text-muted">{t.open.privacy}</span></p>
    </div>
  )
}
