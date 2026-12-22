import { areaY, defineChart, lineY } from '@tanstack/charts'
import { d3Curve } from '@tanstack/charts/d3/shape'
import { focusDisabled } from '@tanstack/charts/focus/disabled'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { Chart } from '@tanstack/react-charts'
import { curveMonotoneX } from 'd3-shape'
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Slider, SliderThumb, SliderTrack } from 'react-aria-components'
import { BIN_COUNT, BIN_MS, type Bins, type Frame, type TimeRange } from '../engine/schema'
import { useI18n } from '../lib/i18n'

type Props = { frame: Frame; /** A finished file, not the last minute of a stream. */ whole: boolean; range: TimeRange | null; onRange: (range: TimeRange | null) => void; onStart: () => void }

/** The newest second is still filling up, so the line stops before it instead of plunging to zero. */
const DRAWN = BIN_COUNT - 1
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const percent = (bin: number) => `${(bin / BIN_COUNT) * 100}%`

/** A round number with some headroom. Coarse steps on purpose, so the scale rarely changes under the reader. */
function roundUp(n: number) {
  // Half of the scale gets a label too, and there is no such thing as one and a half events.
  if (n < 9) return Math.max(2, 2 * Math.ceil((n * 1.1) / 2))
  const unit = 10 ** Math.floor(Math.log10(Math.max(1, n * 1.1)))
  return unit * [1, 1.5, 2, 3, 4, 6, 8, 10].find((s) => s * unit >= n * 1.1)!
}

/** Counts for one second: everything, warnings, errors. */
const at = ({ counts }: Pick<Bins, 'counts'>, bin: number) => {
  const [other, warn, error] = counts.slice(bin * 3, bin * 3 + 3)
  return { total: other + warn + error, warn, error }
}

/** On a short screen the rows need the space more than the chart does. */
const HEIGHT = innerHeight < 760 ? 80 : 128
/** The chart with its axis, so the page can hold its place while loading. */
export const TIMELINE_HEIGHT = HEIGHT + 41

const curve = d3Curve(curveMonotoneX)
const fade = (id: string, colour: string, top: number, bottom: number) => ({
  id, x1: 0, y1: 0, x2: 0, y2: 1,
  stops: [{ offset: 0, color: `var(--${colour})`, opacity: top }, { offset: 1, color: `var(--${colour})`, opacity: bottom }],
})

/** Takes its data as text: the finished seconds only change once a second, and equal text means no new drawing. */
function Waves({ data, drawn, max, rtl }: { data: string; drawn: number; max: number; rtl: boolean }) {
  const definition = useMemo(() => {
    const counts = data.split(',').map(Number)
    const seconds = Array.from({ length: drawn }, (_, i) => ({ x: i + 0.5, ...at({ counts }, i) }))
    const rows = [{ ...seconds[0], x: 0 }, ...seconds, { ...seconds[drawn - 1], x: drawn }]
      .map(({ x, total, warn, error }) => ({ x, total, error, trouble: error + warn }))
    return defineChart({
      guides: false,
      margin: 0,
      marks: [
        areaY(rows, { x: 'x', y1: 'trouble', y2: 'total', fill: 'url(#calm)', fillOpacity: 1, curve }),
        areaY(rows, { x: 'x', y1: 'error', y2: 'trouble', fill: 'url(#warn)', fillOpacity: 1, curve }),
        areaY(rows, { x: 'x', y1: 0, y2: 'error', fill: 'url(#error)', fillOpacity: 1, curve }),
        lineY(rows, { x: 'x', y: 'error', stroke: 'var(--danger)', strokeWidth: 1.25, curve }),
        lineY(rows, { x: 'x', y: 'total', stroke: 'var(--tide)', strokeWidth: 1.75, curve }),
      ],
      gradients: [fade('calm', 'tide', 0.5, 0.02), fade('warn', 'warn', 0.8, 0.5), fade('error', 'danger', 0.75, 0.35)],
      scales: {
        x: { scale: scaleLinear([0, BIN_COUNT], [0, 1]), reverse: rtl },
        y: { scale: scaleLinear([0, max], [0, 1]) },
      },
      focus: focusDisabled,
      keyboard: false,
    })
  }, [data, drawn, max, rtl])
  return <Chart definition={definition} ariaLabel="" className="!h-full" height={HEIGHT} tabIndex={-1} />
}

/** Data arrives a second at a time. Sliding each new second in makes the minute flow instead of jump. */
function useFlow(start: number, live: boolean, rtl: boolean) {
  const layer = useRef<HTMLDivElement>(null)
  const flow = useRef<{ from: number; animation: Animation } | null>(null)
  useLayoutEffect(() => {
    if (!live || calm) return
    const { from = 0, animation } = flow.current ?? {}
    // Frames are not exactly a second apart, so begin wherever the last slide had got to.
    const left = animation?.playState === 'running' ? from - Number(animation.currentTime) / BIN_MS : 0
    const next = Math.min(1.5, left + 1)
    animation?.cancel()
    flow.current = {
      from: next,
      animation: layer.current!.animate(
        [{ transform: `translateX(${(rtl ? -next : next) * (100 / BIN_COUNT)}%)` }, { transform: 'none' }],
        { duration: next * BIN_MS },
      ),
    }
  }, [start, live, rtl])
  return layer
}

export function Timeline({ frame, whole, range, onRange, onStart }: Props) {
  const { t, dir, time: clock, timeMs, integer, compact } = useI18n()
  const rtl = dir === 'rtl'
  const brushFrom = useRef<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const { bins, live, oldest } = frame
  const { start, ms, counts } = bins
  const time = ms < BIN_MS ? timeMs : clock
  const drawn = whole ? BIN_COUNT : DRAWN
  const label = whole ? t.allTime : t.timeline
  const layer = useFlow(start, live, rtl)

  let peak = 0
  for (let i = 0; i < drawn; i++) peak = Math.max(peak, at(bins, i).total)
  const max = roundUp(peak)

  const clamp = (n: number) => Math.min(BIN_COUNT, Math.max(0, n))
  const from = range ? clamp(Math.round((range.from - start) / ms)) : 0
  const to = range ? clamp(Math.round((range.to - start) / ms)) : BIN_COUNT
  const gone = whole ? 0 : clamp((oldest - start) / ms)
  const select = (a: number, b: number) => {
    if (a === b) return
    onRange(a === 0 && b === BIN_COUNT ? null : { from: start + a * ms, to: start + b * ms })
  }

  const binAt = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width
    return Math.min(BIN_COUNT - 1, Math.max(0, Math.floor((rtl ? 1 - x : x) * BIN_COUNT)))
  }
  const move = (e: PointerEvent) => {
    const bin = binAt(e)
    if (e.pointerType === 'mouse') setHover(bin)
    if (brushFrom.current !== null) select(Math.min(brushFrom.current, bin), Math.max(brushFrom.current, bin) + 1)
  }
  const seen = hover === null ? null : at(bins, hover)

  return (
    <section aria-label={label} className="relative ps-10">
      {[max, max / 2].map((n, i) => (
        <div key={i} aria-hidden className="absolute inset-x-0 flex h-0 items-center gap-2 text-xs text-muted" style={{ top: 12 + (i * HEIGHT) / 2 }}>
          <span className="w-8 text-end">{compact(n)}</span>
          <span className="h-px flex-1 bg-line/70" />
        </div>
      ))}
      <Slider
        aria-label={label}
        value={[from, to]}
        minValue={0}
        maxValue={BIN_COUNT}
        onChange={(v) => select((v as number[])[0], (v as number[])[1])}
      >
        <SliderTrack className="group relative border-b border-line pt-3">
          <div aria-hidden className={`overflow-hidden ${whole ? '' : 'tide-edge'}`} style={{ height: HEIGHT }}>
            <div ref={layer} className="relative h-full">
              <Waves data={counts.slice(0, drawn * 3).join()} drawn={drawn} max={max} rtl={rtl} />
              {live && (
                <span
                  className="absolute -ms-1 size-2 -translate-y-1/2 rounded-full bg-tide ring-4 ring-tide/25"
                  style={{ insetInlineStart: percent(DRAWN), top: `${(1 - at(bins, DRAWN - 1).total / max) * 100}%` }}
                />
              )}
            </div>
          </div>
          {/* Seconds that have left the buffer: counted, but no longer readable. */}
          {gone > 0 && <div className="pointer-events-none absolute inset-y-0 start-0 bg-bg/60" style={{ width: percent(gone) }} />}
          <div
            className="absolute inset-0 cursor-crosshair touch-pan-y"
            data-testid="brush"
            onPointerDown={(e) => {
              e.stopPropagation()
              e.currentTarget.setPointerCapture(e.pointerId)
              onStart()
              brushFrom.current = binAt(e)
              move(e)
            }}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onPointerMove={move}
            onPointerUp={() => (brushFrom.current = null)}
            onPointerCancel={() => (brushFrom.current = null)}
            onPointerLeave={() => setHover(null)}
          />
          {range && (
            <>
              <div className="pointer-events-none absolute inset-y-0 start-0 bg-bg/75" style={{ width: percent(from) }} />
              <div className="pointer-events-none absolute inset-y-0 end-0 bg-bg/75" style={{ width: percent(BIN_COUNT - to) }} />
            </>
          )}
          {seen && (
            <div aria-hidden className="pointer-events-none absolute inset-y-0 z-20 w-px bg-fg/40" style={{ insetInlineStart: percent(hover! + 0.5) }}>
              <dl className={`popover absolute top-1 grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 px-3 py-2 text-xs whitespace-nowrap ${hover! > BIN_COUNT / 2 ? 'end-2' : 'start-2'}`}>
                <dt className="col-span-2 font-semibold">{time(start + hover! * ms)}</dt>
                <dt className="text-muted">{t.events}</dt><dd className="text-end">{integer(seen.total)}</dd>
                <dt className="text-warn">{t.level.warn}</dt><dd className="text-end">{integer(seen.warn)}</dd>
                <dt className="text-danger">{t.level.error}</dt><dd className="text-end">{integer(seen.error)}</dd>
              </dl>
            </div>
          )}
          {[t.rangeStart, t.rangeEnd].map((label, i) => (
            <SliderThumb
              key={i}
              index={i}
              aria-label={label}
              className={`top-1/2 z-10 h-9 w-1.5 rounded-full bg-muted ring-2 ring-bg transition-[opacity,background-color] ${range ? '' : 'opacity-0 group-hover:opacity-100 data-[focus-visible]:opacity-100'} data-[dragging]:bg-tide data-[focus-visible]:bg-tide data-[hovered]:bg-fg data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-3 data-[focus-visible]:outline-tide`}
            />
          ))}
        </SliderTrack>
      </Slider>
      <div className="relative h-7 text-xs text-muted">
        {[0, 15, 30, 45, 60].map((bin) => (
          <span
            key={bin}
            className={`absolute top-1.5 whitespace-nowrap ${bin === 0 ? '' : bin === 60 ? '-translate-x-full rtl:translate-x-full' : '-translate-x-1/2 rtl:translate-x-1/2'} ${bin % 30 ? 'hidden sm:inline' : ''}`}
            style={{ insetInlineStart: percent(bin) }}
          >
            {time(start + bin * ms)}
          </span>
        ))}
      </div>
    </section>
  )
}
