import { useLayoutEffect, useRef, useState } from 'react'
import { BIN_COUNT, BIN_MS } from '../engine/schema'

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const GLIDE = 450
/** Time between drawings when the device is struggling. Typing and scrolling matter more than the glide. */
const EASY = 110
let struggling = false

/** What the chart is drawing right now, which may be on its way to something else. */
type Shape = { start: number; ms: number; max: number; counts: number[] }

/**
 * Heights glide to their new values when the scale or the filter changes.
 * An ordinary new second changes no heights, so it costs one drawing and no animation here.
 */
export function useGlide(start: number, ms: number, max: number, data: string) {
  const [shown, setShown] = useState<Shape>(() => ({ start, ms, max, counts: data.split(',').map(Number) }))
  const latest = useRef(shown)
  useLayoutEffect(() => {
    const show = (shape: Shape) => {
      latest.current = shape
      setShown(shape)
    }
    const counts = data.split(',').map(Number)
    const { current } = latest
    const shift = (start - current.start) / ms
    // Follow each second as it moves along. After a long pause there is nothing to follow, so change in place.
    const by = shift > 0 && shift <= 3 ? Math.round(shift) * 3 : 0
    const from = counts.map((n, i) => current.counts[i + by] ?? n)
    if (calm || (current.max === max && from.every((n, i) => n === counts[i]))) {
      show({ start, ms, max, counts })
      return
    }
    let id = 0
    const began = performance.now()
    let seen = began
    let drawn = began
    let late = 0
    const step = (now: number) => {
      if (now - seen > 28) late++
      seen = now
      if (late > 1) struggling = true
      const p = Math.min(1, Math.max(0, (now - began) / GLIDE))
      if (p < 1 && now > began && struggling && now - drawn < EASY) {
        id = requestAnimationFrame(step)
        return
      }
      drawn = now
      const eased = 1 - (1 - p) ** 3
      const mix = (a: number, b: number) => a + (b - a) * eased
      show({ start, ms, max: mix(current.max, max), counts: counts.map((n, i) => mix(from[i], n)) })
      if (p < 1) id = requestAnimationFrame(step)
      // A glide without a single late frame means the device has caught up.
      else if (late === 0) struggling = false
    }
    step(began)
    return () => cancelAnimationFrame(id)
  }, [start, ms, max, data])
  return shown
}

/** The height of the drawn curve between two seconds. The same maths as d3's curveMonotoneX. */
export function heightAt(y: number[], x: number) {
  const i = Math.min(y.length - 2, Math.max(0, Math.floor(x - 0.5)))
  const u = Math.min(1, Math.max(0, x - 0.5 - i))
  const slope = (k: number) => {
    const a = y[k] - (y[k - 1] ?? y[k])
    const b = (y[k + 1] ?? y[k]) - y[k]
    return (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), Math.abs(a + b) / 4)
  }
  const [a, b, m, n] = [y[i], y[i + 1], slope(i), slope(i + 1)]
  return a + u * (m + u * (3 * (b - a) - 2 * m - n + u * (2 * (a - b) + m + n)))
}

/**
 * The curve near the newest second still bends when the next one arrives.
 * Ending the live chart just before that part means nothing on screen is ever redrawn differently.
 */
export const LIVE_EDGE = BIN_COUNT - 2.5

/** Slides each new second in, and keeps the dot riding on the curve. Both run without the main thread. */
export function useFlow({ start, max, counts }: Shape, live: boolean, rtl: boolean, height: number) {
  const layer = useRef<HTMLDivElement>(null)
  const dot = useRef<HTMLSpanElement>(null)
  const flow = useRef<{ from: number; animation: Animation } | null>(null)
  const left = () => {
    const { from = 0, animation } = flow.current ?? {}
    return animation?.playState === 'running' ? from - Number(animation.currentTime) / BIN_MS : 0
  }
  useLayoutEffect(() => {
    if (!live || calm) return
    // Frames are not exactly a second apart, so begin wherever the last slide had got to.
    const from = Math.min(1.5, left() + 1)
    flow.current?.animation.cancel()
    flow.current = {
      from,
      animation: layer.current!.animate(
        [{ transform: `translateX(${(rtl ? -from : from) * (100 / BIN_COUNT)}%)` }, { transform: 'none' }],
        { duration: from * BIN_MS },
      ),
    }
  }, [start, live, rtl])
  useLayoutEffect(() => {
    if (!live || !dot.current) return
    const total = Array.from({ length: counts.length / 3 }, (_, i) => counts[i * 3] + counts[i * 3 + 1] + counts[i * 3 + 2])
    const place = (offset: number) => `translateY(${(1 - heightAt(total, LIVE_EDGE - offset) / max) * height}px)`
    dot.current.style.transform = place(0)
    const from = left()
    if (from <= 0) return
    const steps = Array.from({ length: 17 }, (_, i) => ({ transform: place(from * (1 - i / 16)) }))
    const animation = dot.current.animate(steps, { duration: from * BIN_MS })
    return () => animation.cancel()
  }, [start, max, counts, live, height])
  return { layer, dot }
}
