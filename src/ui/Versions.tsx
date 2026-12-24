import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { useI18n } from '../lib/i18n'
import { VERSIONS } from '../versions'
import { CloseIcon } from './icons'

/** What changed, version by version. The top one is what you're using now. */
export function Versions({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, locale, date } = useI18n()
  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className="overlay">
      <Modal className="popover sheet sm:max-w-xl">
        <Dialog className="px-5 pb-5 outline-none">
          <div className="sticky top-0 z-10 -mx-5 flex items-center justify-between border-b border-line bg-raised px-5 py-4">
            <Heading slot="title" className="text-base font-semibold">{t.versions.title}</Heading>
            <Button slot="close" className="btn -me-2 px-2!" aria-label={t.close}><CloseIcon /></Button>
          </div>
          <ol aria-label={t.versions.list} className="divide-y divide-line">
            {VERSIONS.map((v, i) => (
              <li key={v.number} className="py-4 last:pb-0">
                <p className="flex flex-wrap items-baseline gap-x-2.5 text-muted">
                  <bdi className="font-semibold text-fg">{v.number}</bdi>
                  <time dateTime={v.date}>{date(Date.parse(`${v.date}T12:00`))}</time>
                  {i === 0 && <span>{t.versions.current}</span>}
                </p>
                <h3 className="mt-0.5 text-base font-semibold">{v.name[locale]}</h3>
                <ul className="mt-2 grid gap-1.5">
                  {v.changes.map((c) => (
                    <li key={c.en} className="grid grid-cols-[4rem_1fr]">
                      <span className="text-muted">{t.versions[c.kind]}</span>
                      <span className="text-pretty">{c[locale]}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
