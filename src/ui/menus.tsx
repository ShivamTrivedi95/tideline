import { Button, Checkbox, Dialog, DialogTrigger, Heading, Modal, ModalOverlay, Popover, Radio, RadioGroup, ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import type { SourceState } from '../engine/client'
import type { Scenario } from '../engine/source'
import { useI18n } from '../lib/i18n'
import { SHORTCUTS } from '../lib/shortcuts'
import { CheckIcon, CloseIcon, ColumnsIcon, DownIcon, FileIcon, HistoryIcon, LanguageIcon, MoreIcon, PinIcon, SourceIcon, ThemeIcon, UpIcon } from './icons'
import type { ColumnId } from './columns'
import type { ColumnLayout } from './useColumnLayout'

export function ColumnsMenu({ layout }: { layout: ColumnLayout }) {
  const { t } = useI18n()
  const { columnVisibility, columnPinning } = layout.state
  const columnOrder = layout.available
  return (
    <DialogTrigger>
      <Button className="btn" aria-label={t.columns}>
        <ColumnsIcon />
        <span className="hidden lg:inline">{t.columns}</span>
      </Button>
      <Popover className="popover w-80 max-w-[calc(100vw-1rem)]" placement="bottom end">
        <Dialog className="p-2 outline-none" aria-label={t.columns}>
          <ul>
            {columnOrder.map((id, i) => {
              const name = t.col[id as ColumnId]
              return (
                <li key={id} className="flex items-center rounded-md hover:bg-surface">
                  <Checkbox
                    isSelected={columnVisibility[id] !== false}
                    onChange={() => layout.toggleVisible(id)}
                    className="group flex flex-1 items-center gap-2.5 px-2 py-1.5"
                  >
                    <span className="grid size-4 place-items-center rounded border border-muted text-tide-fg group-data-[focus-visible]:outline-2 group-data-[focus-visible]:outline-offset-2 group-data-[focus-visible]:outline-tide group-data-[selected]:border-tide group-data-[selected]:bg-tide">
                      <span className="invisible group-data-[selected]:visible"><CheckIcon /></span>
                    </span>
                    {name}
                  </Checkbox>
                  <Button className="btn px-1.5! data-[disabled]:opacity-30" aria-label={`${t.moveEarlier}: ${name}`} isDisabled={i === 0} onPress={() => layout.move(id, -1)}><UpIcon /></Button>
                  <Button className="btn px-1.5! data-[disabled]:opacity-30" aria-label={`${t.moveLater}: ${name}`} isDisabled={i === columnOrder.length - 1} onPress={() => layout.move(id, 1)}><DownIcon /></Button>
                  <ToggleButton
                    className="btn px-1.5! text-muted data-[selected]:text-tide"
                    aria-label={`${t.pin}: ${name}`}
                    isSelected={columnPinning.start.includes(id)}
                    onChange={() => layout.togglePinned(id)}
                  >
                    <PinIcon />
                  </ToggleButton>
                </li>
              )
            })}
          </ul>
          <Button className="btn mt-1 text-tide" onPress={layout.reset}>{t.resetColumns}</Button>
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

const RATES = [10, 1000, 10_000]

type SourceProps = { source: SourceState; onChange: (patch: Partial<SourceState>) => void }

function SourceOptions({ source, onChange }: SourceProps) {
  const { t, integer } = useI18n()
  const options: [Scenario | 'offline', string][] = [
    ['normal', t.sourceNormal],
    ['incident', t.sourceIncident],
    ['overload', t.sourceOverload],
    ['offline', t.sourceOffline],
  ]
  return (
    <>
      <RadioGroup
        aria-label={t.source}
        value={source.connected ? source.scenario : 'offline'}
        onChange={(v) => onChange(v === 'offline' ? { connected: false } : { connected: true, scenario: v as Scenario })}
        className="flex flex-col"
      >
        {options.map(([value, label]) => (
          <Radio key={value} value={value} className="group flex items-center gap-2.5 rounded-md px-1.5 py-1.5 data-[hovered]:bg-surface data-[focus-visible]:outline-2 data-[focus-visible]:outline-tide">
            <span className="size-4 rounded-full border border-muted group-data-[selected]:border-[5px] group-data-[selected]:border-tide" />
            {label}
          </Radio>
        ))}
      </RadioGroup>
      <p className="mt-3 mb-1.5 px-1.5 text-muted">{t.perSecond('').trim()}</p>
      <ToggleButtonGroup
        aria-label={t.rate}
        selectionMode="single"
        disallowEmptySelection
        isDisabled={!source.connected || source.scenario === 'overload'}
        selectedKeys={[source.rate]}
        onSelectionChange={(keys) => onChange({ rate: Number([...keys][0]) })}
        className="flex gap-1 data-[disabled]:opacity-40"
      >
        {RATES.map((r) => (
          <ToggleButton key={r} id={r} className="btn flex-1 border border-line data-[selected]:border-tide data-[selected]:bg-tide data-[selected]:text-tide-fg">
            {integer(r)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </>
  )
}

export function SourceMenu(props: SourceProps) {
  const { t } = useI18n()
  return (
    <DialogTrigger>
      <Button className="btn" aria-label={t.source}>
        <SourceIcon />
        <span className="hidden lg:inline">{t.source}</span>
      </Button>
      <Popover className="popover w-64" placement="bottom end">
        <Dialog className="p-3 outline-none" aria-label={t.source}><SourceOptions {...props} /></Dialog>
      </Popover>
    </DialogTrigger>
  )
}

type MoreProps = { source: SourceState | null; onSource: SourceProps['onChange']; onOpen: () => void; onLanguage: () => void; onTheme: () => void; onVersions: () => void }

/** Everything that doesn't fit in the header of a phone, with its name written out. */
export function MoreMenu({ source, onSource, onOpen, onLanguage, onTheme, onVersions }: MoreProps) {
  const { t, locale } = useI18n()
  const item = 'btn w-full justify-start!'
  return (
    <DialogTrigger>
      <Button className="btn px-2!" aria-label={t.more}><MoreIcon /></Button>
      <Popover className="popover w-68 overflow-auto" placement="bottom end">
        <Dialog className="p-2 outline-none" aria-label={t.more}>
          {({ close }) => (
            <>
              <Button className={item} onPress={() => { close(); onOpen() }}><FileIcon />{t.open.button}</Button>
              <Button className={item} onPress={onTheme}><ThemeIcon />{t.theme}</Button>
              <Button className={item} onPress={() => { close(); onLanguage() }}><LanguageIcon /><span lang={locale === 'ar' ? 'en' : 'ar'}>{t.switchLanguage}</span></Button>
              <Button className={item} onPress={() => { close(); onVersions() }}><HistoryIcon />{t.versions.title}</Button>
              {source && (
                <div className="mt-2 border-t border-line pt-2">
                  <p className="px-2.5 pb-1 text-muted">{t.source}</p>
                  <div className="px-1"><SourceOptions source={source} onChange={onSource} /></div>
                </div>
              )}
            </>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

export function HelpDialog({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useI18n()
  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className="overlay">
      <Modal className="popover sheet sm:max-w-sm">
        <Dialog className="p-5 outline-none">
          <div className="mb-3 flex items-center justify-between">
            <Heading slot="title" className="text-base font-semibold">{t.help}</Heading>
            <Button slot="close" className="btn" aria-label={t.close}><CloseIcon /></Button>
          </div>
          <dl>
            {SHORTCUTS.map(({ id, keys }) => (
              <div key={id} className="flex items-center justify-between gap-4 border-t border-line py-2">
                <dt>{t.keys[id]}</dt>
                <dd className="flex gap-1" dir="ltr">
                  {keys.map((k) => <kbd key={k} className="min-w-6 rounded border border-line bg-surface px-1.5 text-center font-sans">{k}</kbd>)}
                </dd>
              </div>
            ))}
          </dl>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
