import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Button, Slider, SliderThumb, SliderTrack } from 'react-aria-components'
import { BIN_COUNT, BIN_MS, type Frame, type TimeRange } from '../engine/schema'
import { useI18n } from '../lib/i18n'
import { usePrefs } from '../lib/prefs'

type Props = { frame: Frame; range: TimeRange | null; onRange: (range: TimeRange | null) => void; onStart: () => void }

type Size = [width: number, height: number]

/** The size comes from the observer: asking the canvas for it here would force a layout on every frame. */
function draw(canvas: HTMLCanvasElement, { bins, oldest }: Frame, rtl: boolean, [w, h]: Size) {
  const ratio = devicePixelRatio
  canvas.width = Math.round(w * ratio)
  canvas.height = Math.round(h * ratio)
  const g = canvas.getContext('2d')!
  g.scale(ratio, ratio)
  // Time runs the way the reader reads, so mirror the whole drawing instead of each part of it.
  if (rtl) g.transform(-1, 0, 0, 1, w, 0)
  const css = getComputedStyle(canvas)
  const colour = (name: string) => css.getPropertyValue(name)
  const { counts, start } = bins
  const totals = Array.from({ length: BIN_COUNT }, (_, i) => counts[i * 3] + counts[i * 3 + 1] + counts[i * 3 + 2])
  const max = Math.max(1, ...totals)
  const step = w / BIN_COUNT
  const y = (n: number) => (n === 0 ? 0 : Math.max(2, (n / max) * (h - 6)))

  for (let i = 0; i < BIN_COUNT; i++) {
    // Bins whose events have already left the buffer are drawn faint: seen, but not readable any more.
    g.globalAlpha = start + (i + 1) * BIN_MS <= oldest ? 0.35 : 1
    const x = i * step
    const fill = (n: number, name: string) => {
      g.fillStyle = colour(name)
      g.fillRect(x, h - y(n), step + 0.5, y(n))
    }
    fill(totals[i], '--tide-soft')
    fill(counts[i * 3 + 1] + counts[i * 3 + 2], '--warn')
    fill(counts[i * 3 + 2], '--danger')
  }
  g.globalAlpha = 1
  // The waterline.
  g.strokeStyle = colour('--tide')
  g.lineWidth = 1.5
  g.beginPath()
  for (let i = 0; i < BIN_COUNT; i++) {
    const top = h - y(totals[i]) - 0.75
    g.lineTo(i * step, top)
    g.lineTo((i + 1) * step, top)
  }
  g.stroke()
}

export function Timeline({ frame, range, onRange, onStart }: Props) {
  const { t, dir, time, integer } = useI18n()
  const { theme } = usePrefs()
  const rtl = dir === 'rtl'
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<Size>([0, 0])
  const brushFrom = useRef<number | null>(null)
  const { start } = frame.bins

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize([entry.contentRect.width, entry.contentRect.height]))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (size[0]) draw(canvas.current!, frame, rtl, size)
  }, [frame, rtl, theme, size])

  const clamp = (n: number) => Math.min(BIN_COUNT, Math.max(0, n))
  const from = range ? clamp(Math.round((range.from - start) / BIN_MS)) : 0
  const to = range ? clamp(Math.round((range.to - start) / BIN_MS)) : BIN_COUNT
  const select = (a: number, b: number) => {
    if (a === b) return
    onRange(a === 0 && b === BIN_COUNT ? null : { from: start + a * BIN_MS, to: start + b * BIN_MS })
  }

  const binAt = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width
    return Math.min(BIN_COUNT - 1, Math.max(0, Math.floor((rtl ? 1 - x : x) * BIN_COUNT)))
  }
  const drag = (e: PointerEvent) => {
    if (brushFrom.current === null) return
    const at = binAt(e)
    select(Math.min(brushFrom.current, at), Math.max(brushFrom.current, at) + 1)
  }

  const percent = (n: number) => `${(n / BIN_COUNT) * 100}%`
  return (
    <section aria-label={t.timeline}>
      <Slider
        aria-label={t.timeline}
        value={[from, to]}
        minValue={0}
        maxValue={BIN_COUNT}
        onChange={(v) => select((v as number[])[0], (v as number[])[1])}
      >
        <SliderTrack className="relative h-16 border-b border-line sm:h-20">
          <canvas ref={canvas} className="absolute inset-0 size-full" />
          <div
            className="absolute inset-0 cursor-crosshair touch-pan-y"
            data-testid="brush"
            onPointerDown={(e) => {
              e.stopPropagation()
              e.currentTarget.setPointerCapture(e.pointerId)
              onStart()
              brushFrom.current = binAt(e)
              drag(e)
            }}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onPointerMove={drag}
            onPointerUp={() => (brushFrom.current = null)}
            onPointerCancel={() => (brushFrom.current = null)}
          />
          {range && (
            <>
              <div className="pointer-events-none absolute inset-y-0 start-0 bg-bg/70" style={{ width: percent(from) }} />
              <div className="pointer-events-none absolute inset-y-0 end-0 bg-bg/70" style={{ width: percent(BIN_COUNT - to) }} />
            </>
          )}
          {[t.rangeStart, t.rangeEnd].map((label, i) => (
            <SliderThumb
              key={i}
              index={i}
              aria-label={label}
              className="top-1/2 z-10 h-8 w-2 rounded-full border border-bg bg-fg data-[dragging]:bg-tide data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-tide"
            />
          ))}
        </SliderTrack>
      </Slider>
      <div className="relative h-6 text-xs text-muted">
        {[0, 15, 30, 45, 60].map((bin) => (
          <span
            key={bin}
            className={`absolute top-1 ${bin === 0 ? '' : bin === 60 ? '-translate-x-full rtl:translate-x-full' : '-translate-x-1/2 rtl:translate-x-1/2'} ${bin % 30 ? 'hidden sm:inline' : ''}`}
            style={{ insetInlineStart: percent(bin) }}
          >
            {time(start + bin * BIN_MS)}
          </span>
        ))}
      </div>
      {range && (
        <div className="flex flex-wrap items-center gap-x-3 pt-1">
          <span>{time(start + from * BIN_MS)} – {time(start + to * BIN_MS)} ({integer(to - from)} {rtl ? 'ث' : 's'})</span>
          <Button className="btn text-tide" onPress={() => onRange(null)}>{t.clearRange}</Button>
        </div>
      )}
    </section>
  )
}
