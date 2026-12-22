import type { Level } from '../engine/schema'
import { useI18n } from '../lib/i18n'

const LEVEL_STYLE: Record<Level, string> = {
  debug: 'text-muted',
  info: 'text-fg',
  warn: 'text-warn font-semibold',
  error: 'text-danger font-semibold',
}

export function LevelText({ level }: { level: Level }) {
  const { t } = useI18n()
  return <span className={LEVEL_STYLE[level]}>{t.level[level]}</span>
}
export function Time({ value }: { value: number }) {
  return <bdi className="text-muted">{useI18n().stamp(value)}</bdi>
}
/** Paths, regions and traces are identifiers: they never mirror or translate. */
export function Code({ children }: { children: string }) {
  return <span dir="ltr" className="inline-block max-w-full truncate align-bottom">{children}</span>
}
export function Status({ value }: { value: number }) {
  const { code } = useI18n()
  return value > 0 && <span className={value >= 500 ? 'text-danger' : value >= 400 ? 'text-warn' : ''}>{code(value)}</span>
}
export function Latency({ value }: { value: number }) {
  const { t, integer } = useI18n()
  return value >= 0 && <span className={value >= 1000 ? 'text-warn' : ''}>{t.milliseconds(integer(value))}</span>
}
