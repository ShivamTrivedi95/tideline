import { AnimatePresence, domAnimation, LazyMotion, MotionConfig } from 'motion/react'
import * as m from 'motion/react-m'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button, I18nProvider } from 'react-aria-components'
import { StreamClient } from './engine/client'
import { parseQuery, withTerm, type Field } from './engine/query'
import { DEMO_NAMES, type LogRow } from './engine/schema'
import { I18N, I18N_DAYS, I18nContext } from './lib/i18n'
import { setPrefs, usePrefs } from './lib/prefs'
import { useShortcuts } from './lib/shortcuts'
import { About, Intro, type Demo } from './ui/About'
import { Detail } from './ui/Detail'
import { FilterBar } from './ui/FilterBar'
import { FileIcon, HelpIcon, PauseIcon, PlayIcon, ThemeIcon } from './ui/icons'
import { LogTable, ROW, ROW_COMPACT } from './ui/LogTable'
import { ColumnsMenu, HelpDialog, MoreMenu, SourceMenu } from './ui/menus'
import { DropAnywhere, OpenLogs } from './ui/OpenLogs'
import { AXIS, Timeline } from './ui/Timeline'
import { useColumnLayout } from './ui/useColumnLayout'
import { scaleFor, useViewport } from './ui/viewport'

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
/** Firefox stops laying elements out past about 17.8 million pixels, which caps how tall the list can be. */
const MAX_HEIGHT = 17_000_000

const client = new StreamClient({
  capacity: Math.min(500_000, Math.floor(MAX_HEIGHT / (Math.min(screen.width, screen.height) < 640 ? ROW_COMPACT : ROW * scaleFor(screen.width)))),
  frameMs: calm ? 1000 : 200,
})

type Selection = { index: number | null; row: LogRow }

export default function App() {
  const { locale, theme, introduced } = usePrefs()
  const { frame, failed, paused, source, range, sort, pages, file, loading, problem } = useSyncExternalStore(client.subscribe, client.getSnapshot)
  const i18n = (file?.days ? I18N_DAYS : I18N)[locale]
  const { t, integer, percent } = i18n
  const names = file?.names ?? DEMO_NAMES
  /** On the way to, or already showing, someone's own logs. */
  const own = Boolean(file || loading)
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState<Selection | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [help, setHelp] = useState(false)
  const [about, setAbout] = useState(false)
  const [opening, setOpening] = useState(false)
  const { compact, tight, scale, chart } = useViewport()
  const layout = useColumnLayout(file?.empty ?? [], file?.days ?? false, tight, scale)
  const filter = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const scrollTo = useRef<(index: number) => void>(null)

  // The rows behind an index change with the filter, so the highlight goes but the open event stays.
  const loseIndex = () => setSelection((s) => s && { ...s, index: null })
  const changeQuery = (next: string) => {
    setQuery(next)
    loseIndex()
    client.setTerms(parseQuery(next, names).terms)
  }
  const leave = () => {
    setQuery('')
    setSelection(null)
    setDetailOpen(false)
  }
  const openLogs = (blob: Blob, name: string) => {
    setOpening(false)
    leave()
    client.open(blob, name)
  }
  const backToDemo = () => {
    leave()
    client.close()
  }
  const resume = () => {
    if (own) return
    setDetailOpen(false)
    setSelection(null)
    client.resume()
    scroller.current?.focus({ preventScroll: true })
  }
  const move = (step: 1 | -1) => {
    if (!frame?.count) return
    client.pause()
    const from = selection?.index ?? null
    const index = from === null ? (file ? 0 : frame.count - 1) : Math.min(frame.count - 1, Math.max(0, from + step))
    const row = client.row(index)
    if (!row) return
    setSelection({ index, row })
    scrollTo.current?.(index)
    scroller.current?.focus({ preventScroll: true })
  }
  const toggleTheme = () => setPrefs({ theme: theme === 'dark' ? 'light' : 'dark' })
  const toggleLanguage = () => setPrefs({ locale: locale === 'ar' ? 'en' : 'ar' })

  const demo = (id: Demo) => {
    if (id === 'own') setOpening(true)
    else if (id === 'incident') {
      if (own) backToDemo()
      else resume()
      changeQuery('')
      client.setSource({ connected: true, scenario: 'incident' })
    } else if (id === 'errors') changeQuery('level:error')
    else toggleLanguage()
  }

  useShortcuts((key) => {
    switch (key) {
      case '/': filter.current?.focus(); return true
      case ' ': if (paused) resume(); else client.pause(); return true
      case 'ArrowDown': case 'j': move(1); return true
      case 'ArrowUp': case 'k': move(-1); return true
      case 'Enter': if (selection) setDetailOpen(!detailOpen); return Boolean(selection)
      case 'End':
        if (file && frame) scrollTo.current?.(frame.count - 1)
        else resume()
        return true
      case 'o': setOpening(true); return true
      case 'l': toggleLanguage(); return true
      case 't': toggleTheme(); return true
      case 'i': setAbout(true); return true
      case '?': setHelp(true); return true
      case 'Escape':
        if (detailOpen) setDetailOpen(false)
        else if (selection) setSelection(null)
        else return false
        return true
    }
    return false
  })

  // Spoken counts wait for the typing to stop; a live count would never stop talking.
  const [spoken, setSpoken] = useState('')
  const count = frame?.count ?? 0
  const summary = loading ? t.reading(loading.name) : file ? `${file.name}. ${t.matching(count)}` : paused ? `${t.announcePaused}. ${t.matching(count)}` : t.announceLive
  useEffect(() => {
    const id = setTimeout(() => setSpoken(summary), 600)
    return () => clearTimeout(id)
  }, [summary])

  const offline = !source.connected && !own
  const overloaded = source.scenario === 'overload' && !offline && !own
  const waiting = !frame || (count === 0 && !query && !paused)

  return (
    <I18nContext value={i18n}>
      <I18nProvider locale={locale === 'ar' ? 'ar-EG' : 'en-GB'}>
        <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user" transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
          <div className="flex h-dvh flex-col">
            <header className="flex h-13 shrink-0 items-center gap-1 px-3 sm:px-4">
              <h1 className="me-2 flex sm:me-3 items-center gap-2 text-base font-semibold tracking-tight" dir="ltr"><img src="./favicon.svg" alt="" className="size-5" /><span className="max-[23rem]:sr-only">Tideline</span></h1>
              {own ? (
                <>
                  <Button className="btn border border-line" aria-label={t.backToDemo} onPress={backToDemo}><span className="sm:hidden">{t.liveDemo}</span><span className="max-sm:hidden">{t.backToDemo}</span></Button>
                  <p className="ms-2 min-w-0 truncate font-semibold max-sm:hidden"><bdi>{file?.name ?? loading?.name}</bdi></p>
                </>
              ) : (
              <>
              <Button className="btn border border-line" aria-label={paused ? t.resume : t.pause} onPress={paused ? resume : client.pause} isDisabled={!frame}>
                {paused ? <PlayIcon /> : <PauseIcon />}
                <span className="max-sm:hidden">{paused ? t.resume : t.pause}</span>
              </Button>
              <p className="ms-2 min-w-0 truncate">
                <span className={offline ? 'text-danger' : paused ? '' : 'text-tide'}>{offline ? t.offline : paused ? t.paused : t.live}</span>
                {frame && !offline && <span className="ms-2 text-muted max-md:hidden">{t.perSecond(integer(frame.received))}</span>}
              </p>
              </>
              )}
              <div className="ms-auto flex shrink-0 items-center">
                {!compact && (
                <>
                <Button className="btn" aria-label={t.open.button} onPress={() => setOpening(true)}><FileIcon /><span className="hidden lg:inline">{t.open.button}</span></Button>
                {!own && <SourceMenu source={source} onChange={client.setSource} />}
                <ColumnsMenu layout={layout} />
                <Button className="btn" onPress={toggleLanguage}>
                  <span lang={locale === 'ar' ? 'en' : 'ar'}>{t.switchLanguage}</span>
                </Button>
                <Button className="btn" aria-label={t.theme} onPress={toggleTheme}><ThemeIcon /></Button>
                </>
                )}
                {(introduced || own) && (
                  <Button className="btn" onPress={() => setAbout(true)}>{t.about.title}</Button>
                )}
                <Button className="btn max-lg:hidden" aria-label={t.help} onPress={() => setHelp(true)}><HelpIcon /></Button>
                {compact && <MoreMenu source={own ? null : source} onSource={client.setSource} onOpen={() => setOpening(true)} onLanguage={toggleLanguage} onTheme={toggleTheme} />}
              </div>
            </header>
            {!introduced && !own && <Intro onDemo={demo} onAbout={() => setAbout(true)} onClose={() => setPrefs({ introduced: true })} />}

            <main className="flex min-h-0 flex-1 flex-col">
              <div className="px-3 pt-2 sm:px-4">
                <FilterBar value={query} names={names} placeholder={own ? t.filterOwn : t.filterPlaceholder} onChange={changeQuery} inputRef={filter} />
                <div className="flex min-h-12 flex-wrap items-center gap-x-5 pt-1 [@media(height<480px)]:min-h-9">
                  <span className="text-base font-semibold">{frame ? t.matching(count) : own ? '' : t.loading}</span>
                  {frame && (count > 0 || range) && (
                    <>
                      {frame.p95 !== null && <span className="text-muted">{t.p95} <bdi className="text-fg">{t.milliseconds(integer(frame.p95))}</bdi></span>}
                      <span className="text-muted">{t.errorRate} <bdi className={frame.errorRate > 0.05 ? 'text-danger' : 'text-fg'}>{percent(frame.errorRate)}</bdi></span>
                      {range && (
                        <span className="flex items-center gap-x-1">
                          {i18n.time(range.from)} – {i18n.time(range.to)}{!file && ` (${t.seconds(integer(Math.round((range.to - range.from) / 1000)))})`}
                          <Button className="btn text-tide" onPress={() => { loseIndex(); client.setRange(null) }}>{file ? t.showAll : t.clearRange}</Button>
                        </span>
                      )}
                      <span className="ms-auto flex gap-4 text-xs text-muted max-sm:hidden">
                        {(['bg-tide', 'bg-warn', 'bg-danger'] as const).map((colour, i) => (
                          <span key={colour} className="flex items-center gap-1.5">
                            <span className={`size-2.5 rounded-[2px] ${colour}`} />
                            {[t.other, t.level.warn, t.level.error][i]}
                          </span>
                        ))}
                      </span>
                    </>
                  )}
                </div>
                {chart === 0 ? null : file && !file.timed ? <p className="pb-3 text-muted">{t.untimed}</p> : frame ? <Timeline key={file?.name} height={chart} frame={frame} whole={Boolean(file)} range={range} onStart={client.pause} onRange={(r) => { loseIndex(); client.setRange(r) }} /> : <div style={{ height: `calc(${chart}px + ${AXIS})` }} />}
              </div>

              {file && file.kept < file.events && <p className="border-y border-line bg-raised px-4 py-1.5">{t.kept(integer(file.kept), integer(file.events))}</p>}
              {offline && (
                <div role="status" className="flex flex-wrap items-center gap-x-3 border-y border-line bg-raised px-4 py-1.5">
                  <span><strong className="font-semibold text-danger">{t.offline}.</strong> {t.offlineHelp}</span>
                  <Button className="btn text-tide" onPress={() => client.setSource({ connected: true })}>{t.reconnect}</Button>
                </div>
              )}
              {overloaded && frame && frame.skipped > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 border-y border-line bg-raised px-4 py-1.5">
                  <span className="text-warn">{t.overload(integer(frame.skipped))}</span>
                  <Button className="btn text-tide" onPress={() => client.setSource({ scenario: 'normal' })}>{t.backToNormal}</Button>
                </div>
              )}

              <div className="relative min-h-0 flex-1 overflow-hidden border-t border-line">
                {failed ? (
                  <Message title={t.failed} body={t.failedHelp} action={<Button className="btn border border-line" onPress={client.restart}>{t.restart}</Button>} />
                ) : loading ? (
                  <Message
                    title={t.reading(loading.name)}
                    body={percent(loading.done)}
                    action={<Button className="btn border border-line" onPress={backToDemo}>{t.cancel}</Button>}
                  />
                ) : waiting ? (
                  <Message title={frame ? t.waiting : t.loading} />
                ) : (
                  <>
                    <div className={`h-full ${detailOpen ? 'beside-detail' : ''}`}>
                    <LogTable
                      client={client}
                      frame={frame}
                      pages={pages}
                      paused={paused}
                      whole={own}
                      sort={sort}
                      compact={compact}
                      scale={scale}
                      layout={layout}
                      active={selection?.index ?? null}
                      scroller={scroller}
                      scrollTo={scrollTo}
                      onSort={(s) => { loseIndex(); client.setSort(s) }}
                      onOpen={(index, row) => { client.pause(); setSelection({ index, row }); setDetailOpen(true) }}
                    />
                    </div>
                    {count === 0 && (
                      <Message
                        title={t.empty}
                        body={file ? undefined : paused ? t.emptyPaused : t.emptyLive}
                        action={query ? <Button className="btn border border-line" onPress={() => changeQuery('')}>{t.clearFilter}</Button> : null}
                      />
                    )}
                  </>
                )}

                <AnimatePresence>
                  {paused && frame && !own && (
                    <m.div key="pill" className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }}>
                      <Button onPress={resume} className="pointer-events-auto h-10 rounded-full bg-mark px-5 font-semibold text-mark-fg shadow-lg">
                        <span aria-hidden>↓ </span>
                        {frame.fresh > 0 ? t.jump(frame.fresh) : t.jumpLabel}
                      </Button>
                    </m.div>
                  )}
                  {detailOpen && selection && (
                    <m.aside
                      key="detail"
                      aria-label={t.details}
                      className="detail absolute inset-y-0 end-0 z-30 border-s border-line bg-raised"
                      initial={{ x: i18n.dir === 'rtl' ? '-100%' : '100%' }}
                      animate={{ x: 0 }}
                      exit={{ x: i18n.dir === 'rtl' ? '-100%' : '100%' }}
                    >
                      <Detail
                        row={selection.row}
                        timed={file?.timed ?? true}
                        onClose={() => { setDetailOpen(false); scroller.current?.focus({ preventScroll: true }) }}
                        onFilter={(field: Field, value) => changeQuery(withTerm(query, field, value))}
                      />
                    </m.aside>
                  )}
                </AnimatePresence>
              </div>
            </main>
          </div>
          <p role="status" className="sr-only">{spoken}</p>
          <About isOpen={about} onOpenChange={setAbout} frame={own ? null : frame} onDemo={demo} />
          <OpenLogs
            isOpen={opening || problem !== null}
            problem={problem}
            onOpenChange={(open) => { setOpening(open); if (!open) client.clearProblem() }}
            onLogs={openLogs}
          />
          <DropAnywhere onLogs={openLogs} />
          <HelpDialog isOpen={help} onOpenChange={setHelp} />
        </MotionConfig>
        </LazyMotion>
      </I18nProvider>
    </I18nContext>
  )
}

function Message({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center p-6 text-center">
      <div className="max-w-sm">
        <p className="text-base font-semibold">{title}</p>
        {body && <p className="mt-1 mb-4 text-pretty text-muted">{body}</p>}
        {action}
      </div>
    </div>
  )
}
