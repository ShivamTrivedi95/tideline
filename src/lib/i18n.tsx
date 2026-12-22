import { createContext, use } from 'react'
import type { Level } from '../engine/schema'
import type { FileProblem } from '../engine/protocol'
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
  seconds: (n: string) => `${n} s`,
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
  copyOriginal: 'Copy the original line',
  copied: 'Copied',
  sortedNote: 'Sorting pauses the stream.',
  col: {
    ts: 'Time', level: 'Level', service: 'Service', method: 'Method', path: 'Path',
    status: 'Status', latency: 'Latency', message: 'Message', region: 'Region', trace: 'Trace',
  },
  level: { debug: 'Debug', info: 'Info', warn: 'Warning', error: 'Error' } as Record<Level, string>,
  other: 'Info and debug',
  events: 'Events',
  allTime: 'Events over time',
  showAll: 'Show everything',
  untimed: 'These lines have no times in them, so there is no timeline.',
  original: 'Original line',
  kept: (kept: string, all: string) => `Showing the last ${kept} of ${all} events.`,
  reading: (name: string) => `Reading ${name}`,
  cancel: 'Cancel',
  backToDemo: 'Back to the live demo',
  liveDemo: 'live demo',
  filterOwn: 'Try level:error, or any word',
  open: {
    title: 'Open your own logs',
    button: 'Open logs',
    privacy: 'They are read right here in this tab. Nothing is uploaded.',
    choose: 'Choose a file',
    drop: 'or drop one anywhere on this page',
    dropNow: 'Drop to read these logs',
    paste: 'Or paste some lines',
    sample: 'Fill in an example',
    formats: 'JSON, logfmt, web server logs, syslog, plain text, or a saved API response. Files can be zipped as .gz.',
    read: 'Read these lines',
    pasted: 'Pasted logs',
    problems: {
      empty: 'There were no log lines in that. Choose another file, or paste some lines.',
      binary: 'That file isn’t text, so it can’t be read as logs. Choose a text file, or one zipped as .gz.',
      large: 'That file is over 250 MB, more than a browser tab can safely hold. Try a smaller part of it.',
      unreadable: 'That file could not be read to the end. Check that it isn’t damaged, then try again.',
    } as Record<FileProblem, string>,
  },
  about: {
    title: 'What is this?',
    dismiss: 'Hide this introduction',
    headline: 'Ten thousand log lines a second, and nothing moves while you read.',
    story: [
      'Every app keeps a diary. Each time someone signs in, pays or hits an error, it writes a line. When something breaks, people read those lines to find out why.',
      'On a busy system, thousands of lines arrive every second, and the one you are reading is gone before you finish it. Tideline keeps up with the stream, and holds still the moment you want to look.',
      'The shop writing these logs is made up. The work of reading them is real, and all of it happens in this browser tab.',
    ],
    tryTitle: 'Try it',
    demos: {
      incident: { action: 'Break payments', text: 'Make the payment service fail, and watch the red tide rise in the chart.' },
      errors: { action: 'Show only errors', text: 'Cut hundreds of thousands of lines down to the ones that matter.' },
      language: { action: 'Read it in Arabic', text: 'Turn the whole screen around: layout, chart, numbers and dates.' },
      own: { action: 'Open your logs', text: 'Paste lines or drop a file. It stays in this tab, nothing is uploaded.' },
    } as Record<'incident' | 'errors' | 'language' | 'own', { action: string; text: string }>,
    journeyTitle: 'What happens to a line',
    journeyText: 'These are live numbers from your own device.',
    steps: {
      arrive: 'lines of plain text arrived in the last second.',
      read: 'to write and read them all, on a separate thread so the page stays free.',
      keep: (mb: string) => `events are kept in memory, in about ${mb} MB. The oldest make room for the newest.`,
      match: 'of them match your filter and time range.',
      draw: 'rows are really on the page. They are reused as you scroll.',
    },
    hardTitle: 'What was hard',
    hard: [
      ['Holding still', 'When you pause, about a thousand lines have arrived since the picture on your screen was drawn. The list freezes on exactly the rows you saw, not the ones that came after.'],
      ['Half a million rows', 'A browser can’t draw them all, so only the visible ones exist. Searching and sorting happen away from the page, so typing stays smooth.'],
      ['Being honest when flooded', 'Send too much traffic and Tideline skips lines and tells you how many. It doesn’t pretend to have read them all.'],
      ['Two directions', 'In Arabic, time runs right to left, but code still runs left to right. Every part had to know which one it was.'],
    ] as [string, string][],
    code: 'Read the source code on GitHub',
  },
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
    newest: 'Jump to newest', language: 'Switch language', theme: 'Switch light or dark', escape: 'Close or step back', own: 'Open your own logs', about: 'What is this?', help: 'Show this list',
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
  seconds: (n) => `${n} ث`,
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
  copyOriginal: 'نسخ السطر الأصلي',
  copied: 'تم النسخ',
  sortedNote: 'يؤدي الترتيب إلى إيقاف البث مؤقتًا.',
  col: {
    ts: 'الوقت', level: 'المستوى', service: 'الخدمة', method: 'الطريقة', path: 'المسار',
    status: 'الحالة', latency: 'زمن الاستجابة', message: 'الرسالة', region: 'المنطقة', trace: 'التتبع',
  },
  level: { debug: 'تصحيح', info: 'معلومة', warn: 'تحذير', error: 'خطأ' },
  other: 'معلومات وتصحيح',
  events: 'الأحداث',
  allTime: 'الأحداث عبر الزمن',
  showAll: 'عرض الكل',
  untimed: 'لا تحتوي هذه السطور على أوقات، لذلك لا يوجد خط زمني.',
  original: 'السطر الأصلي',
  kept: (kept, all) => `يُعرض آخر ${kept} من أصل ${all} حدث.`,
  reading: (name) => `جارٍ قراءة ${name}`,
  cancel: 'إلغاء',
  backToDemo: 'العودة إلى العرض المباشر',
  liveDemo: 'العرض المباشر',
  filterOwn: 'level:error',
  open: {
    title: 'افتح سجلاتك',
    button: 'فتح سجلات',
    privacy: 'تُقرأ هنا داخل هذه النافذة. لا يُرفع أي شيء.',
    choose: 'اختر ملفًا',
    drop: 'أو أفلته في أي مكان من الصفحة',
    dropNow: 'أفلت الملف لقراءة السجلات',
    paste: 'أو الصق بعض السطور',
    sample: 'املأ بمثال',
    formats: 'JSON أو logfmt أو سجلات خادم الويب أو syslog أو نص عادي أو رد API محفوظ. يمكن ضغط الملفات بصيغة gz.',
    read: 'اقرأ هذه السطور',
    pasted: 'سجلات ملصقة',
    problems: {
      empty: 'لا توجد سطور سجلات هنا. اختر ملفًا آخر أو الصق بعض السطور.',
      binary: 'هذا الملف ليس نصًا، لذلك لا يمكن قراءته كسجلات. اختر ملفًا نصيًا أو مضغوطًا بصيغة gz.',
      large: 'حجم هذا الملف أكبر من 250 م.ب، وهو أكثر مما تتحمله نافذة المتصفح بأمان. جرّب جزءًا أصغر منه.',
      unreadable: 'تعذرت قراءة الملف حتى نهايته. تأكد من أنه غير تالف ثم حاول مرة أخرى.',
    },
  },
  about: {
    title: 'ما هذا؟',
    dismiss: 'إخفاء هذه المقدمة',
    headline: 'عشرة آلاف سطر في الثانية، ولا شيء يتحرك وأنت تقرأ.',
    story: [
      'كل تطبيق يكتب يومياته. كلما سجّل أحدهم الدخول أو دفع أو واجه خطأً، يُكتب سطر جديد. وعندما يتعطل شيء ما، يقرأ الناس هذه السطور لمعرفة السبب.',
      'في الأنظمة المزدحمة تصل آلاف السطور كل ثانية، فيختفي السطر قبل أن تنتهي من قراءته. يواكب Tideline هذا التدفق، ويثبت مكانه لحظة تريد أن تنظر.',
      'المتجر الذي يكتب هذه السجلات خيالي. أما قراءتها فحقيقية، وتجري كلها داخل نافذة المتصفح هذه.',
    ],
    tryTitle: 'جرّب بنفسك',
    demos: {
      incident: { action: 'عطّل المدفوعات', text: 'اجعل خدمة المدفوعات تفشل، وشاهد المد الأحمر يرتفع في الرسم.' },
      errors: { action: 'أظهر الأخطاء فقط', text: 'اختصر مئات الآلاف من السطور إلى السطور المهمة.' },
      language: { action: 'اقرأها بالإنجليزية', text: 'اقلب الشاشة كلها: التخطيط والرسم والأرقام والتواريخ.' },
      own: { action: 'افتح سجلاتك', text: 'الصق سطورًا أو أفلت ملفًا. يبقى في هذه النافذة ولا يُرفع شيء.' },
    },
    journeyTitle: 'ماذا يحدث لكل سطر',
    journeyText: 'هذه أرقام مباشرة من جهازك.',
    steps: {
      arrive: 'سطر من النص العادي وصل في الثانية الأخيرة.',
      read: 'لكتابتها وقراءتها كلها، في مسار منفصل لتبقى الصفحة حرة.',
      keep: (mb) => `حدث محفوظ في الذاكرة، في نحو ${mb} م.ب. يفسح الأقدم المجال للأحدث.`,
      match: 'منها يطابق التصفية والنطاق الزمني.',
      draw: 'صف موجود فعلًا في الصفحة، ويُعاد استخدامه أثناء التمرير.',
    },
    hardTitle: 'أين كانت الصعوبة',
    hard: [
      ['الثبات', 'عندما توقف البث، يكون نحو ألف سطر قد وصل منذ رُسمت الصورة التي أمامك. تتجمد القائمة على الصفوف التي رأيتها بالضبط، لا على ما وصل بعدها.'],
      ['نصف مليون صف', 'لا يستطيع المتصفح رسمها كلها، لذلك لا يوجد إلا ما تراه. ويجري البحث والترتيب بعيدًا عن الصفحة، فتبقى الكتابة سلسة.'],
      ['الصدق عند الازدحام', 'إذا زادت الحركة كثيرًا، يتخطى Tideline بعض السطور ويخبرك بعددها. ولا يتظاهر بأنه قرأها كلها.'],
      ['اتجاهان', 'في العربية يجري الزمن من اليمين إلى اليسار، لكن الشيفرة تبقى من اليسار إلى اليمين. وكان على كل جزء أن يعرف اتجاهه.'],
    ],
    code: 'اقرأ الشيفرة المصدرية على GitHub',
  },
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
    newest: 'الانتقال إلى الأحدث', language: 'تبديل اللغة', theme: 'تبديل الفاتح والداكن', escape: 'إغلاق أو رجوع', own: 'افتح سجلاتك', about: 'ما هذا؟', help: 'عرض هذه القائمة',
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
  const day = { day: 'numeric', month: 'short' } as const
  const dayTime = new Intl.DateTimeFormat(tag, { ...day, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const dayTimeMs = new Intl.DateTimeFormat(tag, { ...day, ...clock, fractionalSecondDigits: 3 })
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
    /** The time in a table row. */
    stamp: (n: number) => timeMs.format(n),
    dayTime: (n: number) => dayTime.format(n),
    dayTimeMs: (n: number) => dayTimeMs.format(n),
    date: (n: number) => date.format(n),
  }
}

export type I18n = ReturnType<typeof createI18n>
export const I18N: Record<Locale, I18n> = { en: createI18n('en'), ar: createI18n('ar') }
const withDays = (i: I18n): I18n => ({ ...i, time: i.dayTime, stamp: i.dayTimeMs })
/** For logs longer than a day, where a time alone doesn't say which day. */
export const I18N_DAYS: Record<Locale, I18n> = { en: withDays(I18N.en), ar: withDays(I18N.ar) }
export const I18nContext = createContext<I18n>(I18N.en)
export const useI18n = () => use(I18nContext)
