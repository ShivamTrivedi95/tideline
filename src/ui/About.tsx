import { useEffect, useState } from 'react'
import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { BYTES_PER_EVENT } from '../engine/columns'
import type { Frame } from '../engine/schema'
import { useI18n } from '../lib/i18n'
import { VERSION } from '../versions'
import { CloseIcon } from './icons'

export type Demo = 'incident' | 'errors' | 'language' | 'own'
const DEMOS: Demo[] = ['incident', 'errors', 'language', 'own']

/**
 * One line for someone who has just arrived. It asks them to scroll, then says what happened. It goes away for good once closed.
 * Both sentences are always in the same place, one of them hidden, so swapping them can't push the rows someone is reading.
 */
export function Intro({ paused, onAbout, onClose }: { paused: boolean; onAbout: () => void; onClose: () => void }) {
  const { t } = useI18n()
  return (
    <section aria-label={t.about.title} className="flex shrink-0 items-center gap-x-4 border-y border-line bg-raised py-1.5 ps-3 pe-2 sm:ps-4">
      <p className="grid min-w-0 flex-1 text-pretty font-semibold">
        <span className={`col-start-1 row-start-1 ${paused ? 'invisible' : ''}`}>{t.about.invite}</span>
        <span className={`col-start-1 row-start-1 ${paused ? '' : 'invisible'}`}>{t.about.holding}</span>
      </p>
      <Button className="btn text-tide" onPress={onAbout}>{t.about.title}</Button>
      <Button className="btn px-2!" aria-label={t.about.dismiss} onPress={onClose}><CloseIcon /></Button>
    </section>
  )
}

/** How many rows the page is really holding, counted from the page itself. */
function useDrawnRows() {
  const count = () => document.querySelectorAll('[data-seq]').length
  const [rows, setRows] = useState(count)
  useEffect(() => {
    const id = setInterval(() => setRows(count()), 500)
    return () => clearInterval(id)
  }, [])
  return rows
}

function Journey({ frame }: { frame: Frame }) {
  const { t, integer } = useI18n()
  const drawn = useDrawnRows()
  const megabytes = Math.round((frame.held * BYTES_PER_EVENT) / 1e6)
  const steps = [
    ['arrive', integer(frame.received), t.about.steps.arrive],
    ['read', t.milliseconds(integer(Math.round(frame.busy))), t.about.steps.read],
    ['keep', integer(frame.held), t.about.steps.keep(integer(megabytes))],
    ['match', integer(frame.count), t.about.steps.match],
    ['draw', integer(drawn), t.about.steps.draw],
  ]
  return (
    <ol className="relative ms-1 border-s border-tide/50">
      {steps.map(([id, value, label]) => (
        <li key={id} className="relative grid gap-x-5 py-2 ps-5 before:absolute before:-start-[4.5px] before:top-4 before:size-2 before:rounded-full before:bg-tide sm:grid-cols-[6.5rem_1fr] sm:items-baseline">
          <bdi className="text-xl font-semibold">{value}</bdi>
          <span className="text-pretty text-muted">{label}</span>
        </li>
      ))}
    </ol>
  )
}

type Props = { isOpen: boolean; onOpenChange: (open: boolean) => void; frame: Frame | null; onDemo: (demo: Demo) => void; onVersions: () => void }

export function About({ isOpen, onOpenChange, frame, onDemo, onVersions }: Props) {
  const { t } = useI18n()
  const a = t.about
  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className="overlay">
      <Modal className="popover sheet sm:max-w-2xl">
        <Dialog className="px-5 pb-6 leading-relaxed outline-none sm:px-8 sm:pb-8">
          <div className="sticky top-0 z-10 -mx-5 flex items-start justify-between gap-4 bg-raised px-5 pt-5 pb-2 sm:-mx-8 sm:px-8 sm:pt-8">
            <Heading slot="title" className="text-xl leading-tight sm:text-2xl font-semibold tracking-tight text-balance">{a.headline}</Heading>
            <Button slot="close" className="btn -me-2 px-2!" aria-label={t.close}><CloseIcon /></Button>
          </div>
          <div className="mt-2 grid gap-3 text-[0.9375rem] text-pretty">
            {a.story.map((p) => <p key={p}>{p}</p>)}
          </div>

          <h3 className="mt-8 text-base font-semibold">{a.tryTitle}</h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {DEMOS.map((demo) => (
              <li key={demo} className="flex items-center justify-between gap-x-4 gap-y-2 py-3 max-sm:flex-col max-sm:items-start">
                <span className="text-pretty">{a.demos[demo].text}</span>
                <Button className="btn shrink-0 border border-line" onPress={() => { onOpenChange(false); onDemo(demo) }}>{a.demos[demo].action}</Button>
              </li>
            ))}
          </ul>

          {frame && (
            <>
              <h3 className="mt-8 text-base font-semibold">{a.journeyTitle}</h3>
              <p className="mt-1 mb-3 text-muted">{a.journeyText}</p>
              <Journey frame={frame} />
            </>
          )}

          <h3 className="mt-8 text-base font-semibold">{a.hardTitle}</h3>
          <dl className="mt-3 grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {a.hard.map(([title, text]) => (
              <div key={title}>
                <dt className="font-semibold">{title}</dt>
                <dd className="mt-0.5 text-pretty text-muted">{text}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2">
            <a className="text-tide underline underline-offset-4" href="https://github.com/ShivamTrivedi95/tideline" target="_blank" rel="noreferrer">{a.code}</a>
            <Button className="text-tide underline underline-offset-4" onPress={onVersions}>{t.versions.open(VERSION)}</Button>
          </p>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
