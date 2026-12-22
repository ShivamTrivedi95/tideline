import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { Button } from 'react-aria-components'
import { parseQuery, suggest } from '../engine/query'
import type { Names } from '../engine/schema'
import { useI18n } from '../lib/i18n'
import { CloseIcon, SearchIcon } from './icons'

type Props = { value: string; names: Names; placeholder: string; onChange: (value: string) => void; inputRef: RefObject<HTMLInputElement | null> }

/** Colours the query behind a see-through input, so it stays a real input with a real caret. */
function Painted({ value, names }: { value: string; names: Names }) {
  const { errors } = parseQuery(value, names)
  const parts = [...value.matchAll(/\s+|[^\s"]*"[^"]*"?[^\s]*|\S+/g)]
  return parts.map((m) => {
    const text = m[0]
    if (errors.some((e) => e.from <= m.index && e.to > m.index)) {
      return <span key={m.index} className="underline decoration-danger decoration-wavy underline-offset-4">{text}</span>
    }
    const op = /^(-?[a-z]+(?::|>=|<=|>|<))(.*)$/i.exec(text)
    return op ? <span key={m.index}><span className="text-tide">{op[1]}</span>{op[2]}</span> : <span key={m.index}>{text}</span>
  })
}

export function FilterBar({ value, names, placeholder, onChange, inputRef }: Props) {
  const { t } = useI18n()
  const id = useId()
  const paint = useRef<HTMLDivElement>(null)
  const [caret, setCaret] = useState(0)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  // The caret moves with the new text, before paint. Any later and it would land behind a fast typist.
  const moveCaret = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (moveCaret.current === null) return
    inputRef.current?.setSelectionRange(moveCaret.current, moveCaret.current)
    moveCaret.current = null
  }, [value, inputRef])

  const found = suggest(value, caret, names)
  const items = open ? found.items : []
  const { errors } = parseQuery(value, names)
  // While a word is still being typed it isn't wrong yet.
  const error = errors.find((e) => !(open && caret === e.to))

  const accept = (index: number) => {
    const item = items[index]
    const done = item.kind === 'value'
    const next = value.slice(0, found.from) + item.insert + (done ? ' ' : '') + value.slice(found.to).trimStart()
    const at = found.from + item.insert.length + (done ? 1 : 0)
    moveCaret.current = at
    onChange(next)
    setCaret(at)
    setActive(-1)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && !open) {
      setOpen(true)
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((active + step + items.length + (active < 0 && step < 0 ? 1 : 0)) % items.length)
    } else if (e.key === 'Enter' && active >= 0 && items[active]) {
      accept(active)
    } else if (e.key === 'Enter') {
      setOpen(false)
    } else if (e.key === 'Tab' && active >= 0 && items[active] && !e.shiftKey) {
      accept(active)
    } else if (e.key === 'Escape') {
      if (items.length) setOpen(false)
      else e.currentTarget.blur()
    } else return
    e.preventDefault()
  }

  return (
    <div className="relative">
      {/* The language is Latin words and operators, so the field reads left to right in Arabic too. */}
      <div dir="ltr" className="flex h-11 items-center rounded-lg border border-line bg-raised ps-3 focus-within:outline-2 focus-within:outline-tide">
        <span className="text-muted"><SearchIcon /></span>
        <div className="relative h-full min-w-0 flex-1">
          <div ref={paint} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden px-3 text-base leading-[2.625rem] whitespace-pre sm:text-[0.9375rem]">
            <Painted value={value} names={names} />
          </div>
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => {
              onChange(e.target.value)
              setCaret(e.target.selectionStart ?? e.target.value.length)
              setOpen(true)
              setActive(-1)
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
            onScroll={(e) => paint.current && (paint.current.scrollLeft = e.currentTarget.scrollLeft)}
            onClick={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-label={t.filterLabel}
            aria-expanded={items.length > 0}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 && items[active] ? `${id}-${active}` : undefined}
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-error`}
            placeholder={placeholder}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="absolute inset-0 w-full bg-transparent px-3 text-base text-transparent caret-fg outline-none placeholder:text-muted sm:text-[0.9375rem]"
          />
        </div>
        {value && (
          <Button className="btn me-1.5" aria-label={t.clearFilter} onPress={() => { onChange(''); inputRef.current?.focus() }}>
            <CloseIcon />
          </Button>
        )}
      </div>
      <ul
        id={`${id}-list`}
        role="listbox"
        dir="ltr"
        aria-label={t.suggestions}
        hidden={!items.length}
        className="popover absolute top-full left-0 z-30 mt-1.5 max-h-72 min-w-52 overflow-auto p-1"
      >
        {items.map((item, i) => (
          <li
            key={item.insert}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            // Keep focus in the input: a blur would close the list before the click lands.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => accept(i)}
            className="rounded-md px-2.5 py-1.5 hover:bg-line aria-selected:bg-tide aria-selected:text-tide-fg"
          >
            {item.insert}
          </li>
        ))}
      </ul>
      {/* Floats, so a mistake never pushes the table down. */}
      <p id={`${id}-error`} role="status" className="popover pointer-events-none absolute end-0 top-full z-20 mt-1.5 px-3 py-1.5 text-danger empty:hidden">
        {error && t.errors[error.code](error.text)}
      </p>
    </div>
  )
}
