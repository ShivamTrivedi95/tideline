import { createContext, use } from 'react'
import type { Level } from '../engine/schema'
import type { QueryErrorCode } from '../engine/query'

export type Locale = 'en' | 'ar'

const plural = (locale: string, forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }) => {
  const rules = new Intl.PluralRules(locale)
  const number = new Intl.NumberFormat(locale)
  return (n: number) => (forms[rules.select(n)] ?? forms.other).replace('#', number.format(n))
}

const en = {
  tagline: 'Live log console',
  filterLabel: 'Filter logs',
  filterPlaceholder: 'Try level:error service:payments latency>300',
  clearFilter: 'Clear filter',
  suggestions: 'Suggestions',
  live: 'Live',
  paused: 'Paused',
  offline: 'Source disconnected',
  pause: 'Pause',
  resume: 'Resume',
  perSecond: (n: string) => `${n} events/s`,
  matching: plural('en', { one: '# matching event', other: '# matching events' }),
  jump: plural('en', { one: '# new', other: '# new' }),
  jumpLabel: 'Jump to newest',
  p95: 'p95 latency',
  errorRate: 'Errors',
  milliseconds: (n: string) => `${n} ms`,
  timeline: 'Events in the last minute',
  rangeStart: 'Range start',
  rangeEnd: 'Range end',
  clearRange: 'Show the whole minute',
  loading: 'Opening the stream',
  empty: 'Nothing matches this filter',
  emptyLive: 'New events will appear here as soon as one matches.',
  emptyPaused: 'The stream is paused. Widen the filter or the time range, or resume.',
  waiting: 'Waiting for the first event',
  failed: 'The log reader stopped',
  failedHelp: 'It ran into an error it could not recover from. Restarting reads the last minute again.',
  restart: 'Restart reader',
  offlineHelp: 'Showing the last events received.',
  reconnect: 'Reconnect',
  overload: (n: string) => `Events are arriving faster than they can be read. Skipped so far: ${n}.`,
  backToNormal: 'Slow the source down',
  source: 'Source',
  sourceNormal: 'Normal traffic',
  sourceIncident: 'Payments incident',
  sourceOverload: 'Too much traffic',
  sourceOffline: 'Disconnected',
  rate: 'Speed',
  columns: 'Columns',
  resetColumns: 'Reset columns',
  pin: 'Pin',
  moveEarlier: 'Move earlier',
  moveLater: 'Move later',
  resize: 'Resize',
  theme: 'Switch light or dark',
  help: 'Keyboard shortcuts',
  switchLanguage: 'العربية',
  logTable: 'Log events',
  details: 'Event details',
  close: 'Close',
  filterBy: 'Only show',
  copyLine: 'Copy as JSON',
  copied: 'Copied',
  sortedNote: 'Sorting pauses the stream.',
  col: {
    ts: 'Time', level: 'Level', service: 'Service', method: 'Method', path: 'Path',
    status: 'Status', latency: 'Latency', message: 'Message', region: 'Region', trace: 'Trace',
  },
  level: { debug: 'Debug', info: 'Info', warn: 'Warning', error: 'Error' } as Record<Level, string>,
  other: 'Info and debug',
  errors: {
    unknownField: (t) => `There is no field called “${t}”.`,
    unknownValue: (t) => `“${t}” isn't one of the known values.`,
    needsNumber: (t) => `“${t}” needs to be a number.`,
    needsValue: (t) => `Add a value after “${t}”.`,
    noCompare: (t) => `“${t}” only works with a colon.`,
    openQuote: () => 'Close the quotation mark.',
  } as Record<QueryErrorCode, (text: string) => string>,
  keys: {
    filter: 'Go to the filter', space: 'Pause or resume', move: 'Previous or next event', open: 'Open or close details',
    newest: 'Jump to newest', language: 'Switch language', theme: 'Switch light or dark', escape: 'Close or step back', help: 'Show this list',
  },
  announcePaused: 'Stream paused',
  announceLive: 'Stream live',
}

export type Strings = typeof en

const ar: Strings = {
  tagline: 'لوحة السجلات المباشرة',
  filterLabel: 'تصفية السجلات',
  filterPlaceholder: 'level:error service:payments latency>300',
  clearFilter: 'مسح التصفية',
  suggestions: 'اقتراحات',
  live: 'مباشر',
  paused: 'متوقف مؤقتًا',
  offline: 'المصدر غير متصل',
  pause: 'إيقاف مؤقت',
  resume: 'استئناف',
  perSecond: (n) => `${n} حدث/ث`,
  matching: plural('ar-EG', {
    zero: 'لا أحداث مطابقة', one: 'حدث واحد مطابق', two: 'حدثان مطابقان',
    few: '# أحداث مطابقة', many: '# حدثًا مطابقًا', other: '# حدث مطابق',
  }),
  jump: plural('ar-EG', {
    zero: 'لا جديد', one: 'حدث جديد', two: 'حدثان جديدان',
    few: '# أحداث جديدة', many: '# حدثًا جديدًا', other: '# حدث جديد',
  }),
  jumpLabel: 'الانتقال إلى الأحدث',
  p95: 'زمن الاستجابة p95',
  errorRate: 'الأخطاء',
  milliseconds: (n) => `${n} م.ث`,
  timeline: 'الأحداث في الدقيقة الأخيرة',
  rangeStart: 'بداية النطاق',
  rangeEnd: 'نهاية النطاق',
  clearRange: 'عرض الدقيقة كاملة',
  loading: 'جارٍ فتح البث',
  empty: 'لا شيء يطابق هذه التصفية',
  emptyLive: 'ستظهر الأحداث الجديدة هنا فور مطابقتها.',
  emptyPaused: 'البث متوقف مؤقتًا. وسّع التصفية أو النطاق الزمني، أو استأنف البث.',
  waiting: 'في انتظار أول حدث',
  failed: 'توقف قارئ السجلات',
  failedHelp: 'واجه خطأً لم يستطع تجاوزه. ستقرأ إعادة التشغيل الدقيقة الأخيرة من جديد.',
  restart: 'إعادة تشغيل القارئ',
  offlineHelp: 'تُعرض آخر الأحداث المستلمة.',
  reconnect: 'إعادة الاتصال',
  overload: (n) => `تصل الأحداث أسرع مما يمكن قراءته. عدد ما تم تخطيه: ${n}.`,
  backToNormal: 'إبطاء المصدر',
  source: 'المصدر',
  sourceNormal: 'حركة عادية',
  sourceIncident: 'عطل في المدفوعات',
  sourceOverload: 'حركة زائدة',
  sourceOffline: 'غير متصل',
  rate: 'السرعة',
  columns: 'الأعمدة',
  resetColumns: 'إعادة ضبط الأعمدة',
  pin: 'تثبيت',
  moveEarlier: 'تقديم',
  moveLater: 'تأخير',
  resize: 'تغيير العرض',
  theme: 'تبديل الفاتح والداكن',
  help: 'اختصارات لوحة المفاتيح',
  switchLanguage: 'English',
  logTable: 'أحداث السجل',
  details: 'تفاصيل الحدث',
  close: 'إغلاق',
  filterBy: 'عرض فقط',
  copyLine: 'نسخ بصيغة JSON',
  copied: 'تم النسخ',
  sortedNote: 'يؤدي الترتيب إلى إيقاف البث مؤقتًا.',
  col: {
    ts: 'الوقت', level: 'المستوى', service: 'الخدمة', method: 'الطريقة', path: 'المسار',
    status: 'الحالة', latency: 'زمن الاستجابة', message: 'الرسالة', region: 'المنطقة', trace: 'التتبع',
  },
  level: { debug: 'تصحيح', info: 'معلومة', warn: 'تحذير', error: 'خطأ' },
  other: 'معلومات وتصحيح',
  errors: {
    unknownField: (t) => `لا يوجد حقل باسم «${t}».`,
    unknownValue: (t) => `«${t}» ليست من القيم المعروفة.`,
    needsNumber: (t) => `يجب أن تكون «${t}» رقمًا.`,
    needsValue: (t) => `أضف قيمة بعد «${t}».`,
    noCompare: (t) => `يعمل «${t}» مع النقطتين فقط.`,
    openQuote: () => 'أغلق علامة الاقتباس.',
  },
  keys: {
    filter: 'الانتقال إلى التصفية', space: 'إيقاف أو استئناف', move: 'الحدث السابق أو التالي', open: 'فتح التفاصيل أو إغلاقها',
    newest: 'الانتقال إلى الأحدث', language: 'تبديل اللغة', theme: 'تبديل الفاتح والداكن', escape: 'إغلاق أو رجوع', help: 'عرض هذه القائمة',
  },
  announcePaused: 'توقف البث مؤقتًا',
  announceLive: 'البث مباشر',
}

function createI18n(locale: Locale) {
  // Arabic with Arabic-Indic digits; Latin digits stay inside identifiers such as paths and traces.
  const tag = locale === 'ar' ? 'ar-EG' : 'en-GB'
  const integer = new Intl.NumberFormat(tag)
  const plain = new Intl.NumberFormat(tag, { useGrouping: false })
  const compact = new Intl.NumberFormat(tag, { notation: 'compact', maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(tag, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const clock = { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' } as const
  const time = new Intl.DateTimeFormat(tag, clock)
  const timeMs = new Intl.DateTimeFormat(tag, { ...clock, fractionalSecondDigits: 3 })
  const date = new Intl.DateTimeFormat(tag, { dateStyle: 'long' })
  return {
    locale,
    dir: (locale === 'ar' ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
    t: locale === 'ar' ? ar : en,
    integer: (n: number) => integer.format(n),
    code: (n: number) => plain.format(n),
    compact: (n: number) => compact.format(n),
    percent: (n: number) => percent.format(n),
    time: (n: number) => time.format(n),
    timeMs: (n: number) => timeMs.format(n),
    date: (n: number) => date.format(n),
  }
}

export type I18n = ReturnType<typeof createI18n>
export const I18N: Record<Locale, I18n> = { en: createI18n('en'), ar: createI18n('ar') }
export const I18nContext = createContext<I18n>(I18N.en)
export const useI18n = () => use(I18nContext)
