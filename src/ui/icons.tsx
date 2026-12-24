import type { ReactNode } from 'react'

const icon = (body: ReactNode, flips = false) =>
  function Icon() {
    return (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`size-4 shrink-0 ${flips ? 'rtl:-scale-x-100' : ''}`}>
        {body}
      </svg>
    )
  }

export const PauseIcon = icon(<path d="M5.5 3.500v9M10.500 3.500v9" />)
// Play and resume mean "onwards", so the triangle follows the reading direction.
export const PlayIcon = icon(<path d="M5 3.500v9l7.500-4.500z" />, true)
export const ThemeIcon = icon(<><circle cx="8" cy="8" r="5.500" /><path d="M8 2.500a5.500 5.500 0 0 1 0 11z" fill="currentColor" /></>)
export const HelpIcon = icon(<><path d="M6 6.200a2 2 0 1 1 2.800 1.800c-.6.300-.8.700-.8 1.300" /><path d="M8 11.800v.01" /><circle cx="8" cy="8" r="6.200" /></>)
export const CloseIcon = icon(<path d="M4 4l8 8M12 4l-8 8" />)
export const ColumnsIcon = icon(<path d="M2.500 3h11v10h-11zM6.200 3v10M9.800 3v10" />)
export const SourceIcon = icon(<path d="M2 8h2.500l2-4.500 3 9 2-4.500H14" />)
export const FileIcon = icon(<path d="M9 2H4v12h8V5zM9 2v3h3M6.500 8.500h3M6.500 11h3" />)
export const MoreIcon = icon(<path d="M3.500 8v.01M8 8v.01M12.500 8v.01" strokeWidth="2" />)
export const LanguageIcon = icon(<><circle cx="8" cy="8" r="6" /><path d="M2 8h12M8 2c4 4 4 8 0 12M8 2c-4 4-4 8 0 12" /></>)
export const HistoryIcon = icon(<><circle cx="8" cy="8" r="6" /><path d="M8 4.500V8l2.500 1.500" /></>)
export const PinIcon = icon(<path d="M6 2.500h4M6.500 2.500v4L4.500 9h7l-2-2.500v-4M8 9v4.500" />)
export const UpIcon = icon(<path d="M8 12.500v-9M4.500 7L8 3.500 11.500 7" />)
export const DownIcon = icon(<path d="M8 3.500v9M4.500 9L8 12.500 11.500 9" />)
export const CheckIcon = icon(<path d="M3.500 8.500l3 3 6-7" />)
export const SearchIcon = icon(<><circle cx="7" cy="7" r="4" /><path d="M10 10l3.500 3.500" /></>)
