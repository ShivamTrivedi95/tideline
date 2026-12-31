/* What changed in each version, newest first, in both languages. The first one is the version you're using. A test keeps package.json and the README in step. */

export type Kind = 'new' | 'better' | 'fixed'
type Words = { en: string; ar: string }
export type Version = { number: string; date: string; name: Words; changes: ({ kind: Kind } & Words)[] }

export const VERSIONS: Version[] = [
  { number: '0.5.1', date: '2026-12-31', name: { en: 'It asks you to scroll', ar: 'يدعوك إلى التمرير' }, changes: [
    { kind: 'better', en: 'The first line asks you to scroll up, then tells you what happened. The other things to try are under “What is this?”.', ar: 'يدعوك السطر الأول إلى التمرير للأعلى، ثم يخبرك بما حدث. وبقية التجارب في «ما هذا؟».' },
  ] },
  { number: '0.5.0', date: '2026-12-24', name: { en: 'Something to read while it opens', ar: 'شيء تقرؤه أثناء الفتح' }, changes: [
    { kind: 'new', en: 'On a slow connection you see what this is before the code has arrived.', ar: 'على اتصال بطيء ترى ما هذا قبل وصول الشيفرة.' },
    { kind: 'new', en: 'This version history.', ar: 'سجل الإصدارات هذا.' },
    { kind: 'better', en: 'The first rows come sooner, and there is less to download.', ar: 'تصل الصفوف الأولى أسرع، وحجم التنزيل أصغر.' },
  ] },
  { number: '0.4.0', date: '2026-12-22', name: { en: 'From phone to 4K', ar: 'من الهاتف إلى 4K' }, changes: [
    { kind: 'new', en: 'Layouts for phones, tablets, folding screens and 4K.', ar: 'تخطيطات للهواتف والأجهزة اللوحية والشاشات القابلة للطي وشاشات 4K.' },
    { kind: 'better', en: 'The chart glides to a new scale. What’s already drawn never changes shape.', ar: 'ينزلق الرسم إلى المقياس الجديد، وما رُسم لا يتغير شكله.' },
    { kind: 'better', en: 'Deep blue colours, with amber and red kept for trouble.', ar: 'ألوان زرقاء عميقة، والكهرماني والأحمر للمشكلات فقط.' },
  ] },
  { number: '0.3.0', date: '2026-12-22', name: { en: 'Open your own logs', ar: 'افتح سجلاتك' }, changes: [
    { kind: 'new', en: 'Paste lines or drop a file. It’s read in this tab, and nothing is uploaded.', ar: 'الصق سطورًا أو أفلت ملفًا. يُقرأ في هذه النافذة ولا يُرفع شيء.' },
    { kind: 'new', en: 'Reads JSON, logfmt, web server logs, syslog and plain text.', ar: 'يقرأ JSON و logfmt وسجلات خادم الويب و syslog والنص العادي.' },
  ] },
  { number: '0.2.0', date: '2026-12-22', name: { en: 'A header that keeps still', ar: 'رأس جدول ثابت' }, changes: [
    { kind: 'new', en: '“What is this?” explains everything in plain words, with live numbers.', ar: '«ما هذا؟» يشرح كل شيء بكلمات بسيطة وأرقام مباشرة.' },
    { kind: 'better', en: 'The timeline flows instead of jumping.', ar: 'ينساب الخط الزمني بدلًا من القفز.' },
    { kind: 'fixed', en: 'The table header shook on displays scaled to 150%.', ar: 'كان رأس الجدول يهتز على الشاشات المكبرة إلى 150%.' },
    { kind: 'fixed', en: 'A mistake in the filter pushed the table down.', ar: 'كان الخطأ في التصفية يدفع الجدول إلى الأسفل.' },
  ] },
  { number: '0.1.0', date: '2026-12-22', name: { en: 'A log that holds still', ar: 'سجل يثبت مكانه' }, changes: [
    { kind: 'new', en: 'About 10,000 events a second. Pause, and the rows you were reading stay where they are.', ar: 'نحو 10,000 حدث في الثانية. أوقف البث فتبقى الصفوف التي تقرؤها في مكانها.' },
    { kind: 'new', en: 'Filter, sort, and drag across the last minute.', ar: 'صفِّ ورتّب واسحب عبر الدقيقة الأخيرة.' },
    { kind: 'new', en: 'The whole screen in English or Arabic.', ar: 'الشاشة كلها بالإنجليزية أو العربية.' },
  ] },
]
export const VERSION = VERSIONS[0].number
