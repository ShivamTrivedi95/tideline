# Tideline

**A live log console that stays readable at 10,000 events a second, in English and Arabic.**

Logs pour in, you spot something, you scroll up, and the thing you were reading runs away. In Tideline, scrolling up freezes the list on exactly the rows you were looking at. The stream carries on behind it, a pill counts what you've missed, and one press takes you back.

![Tideline in Arabic, with a payments incident and an open event](docs/arabic.png)

The log source is simulated. It writes plain text log lines, and everything after that point only ever sees text, so a real source could take its place.

## What it does

- **Rows never move while you read.** Pausing takes a photograph of the buffer, up to 500,000 events, that new events can't push around or delete.
- **A small filter language.** `level:error service:payments latency>300`, with suggestions, and with mistakes underlined and explained while the rest of the filter keeps working.
- **A timeline you can brush.** Drag across the last minute, or move its two handles from the keyboard.
- **A full table.** Sort, resize, reorder, pin and hide columns.
- **One key for Arabic.** Press `L` and the layout, timeline, resizing, digits, dates and plurals all switch. Paths, traces and the filter stay left to right, because they are code. Shortcuts work with an Arabic keyboard layout too.
- **Every state.** Loading, no matches, disconnected, too much traffic and a crashed reader. Use the Source menu to try them.

Press `?` for the shortcuts.

## Measured

Chrome, 1440 × 900, production build, Intel Core i7-1355U, 500,000 events in memory and about 10,000 arriving a second.

| | Average fps | 95% of frames within | Main thread blocks over 50 ms | Slowest input response |
|---|---|---|---|---|
| Live stream | 60 | 17 ms | 0 | |
| Typing a filter while live | 60 | 17 ms | 0 | 56 ms |
| Scrolling fast while paused | 55–60 | 17–33 ms | 0 | 24 ms |
| Sorting, then switching language four times | 59 | 17 ms | 0 | 72 ms |

With the CPU slowed four times, the live stream still holds 60 fps with no blocks over 50 ms. Fast scrolling drops to about 38 fps and typing to about 44, so those are the places to improve.

- JavaScript: 193 KB gzipped, plus a 5 KB worker. Most of it is React, React Aria and Motion.
- Lighthouse (desktop, local): Performance 100, Accessibility 100, Best Practices 100, SEO 91.
- axe: no violations in light and dark, English and Arabic.

Measure it yourself: `npm run build`, `npm run preview -- --port 4317`, then `npm run perf` (or `node tests/perf.mjs 4` for the slowed-down run).

## How it works

```
source ─ text lines ─▶ Web Worker: parse ▸ ring buffer ▸ filter ▸ sort ─ 5 frames/s ─▶ React: about 30 rows
```

- **Columns, not objects.** Events live in typed arrays, about 24 bytes each, and repeated text is stored once. There is almost nothing for the garbage collector to do. See `src/engine/columns.ts`.
- **Freezing is exact.** Every frame carries the number of its last event. Pausing sends that number back, so the frozen list ends on the row you saw, even if a thousand more arrived meanwhile. See `src/engine/engine.ts`.
- **Overload is honest.** The worker reads for at most 40 ms of every 100. Past that it skips events and tells you how many. It never builds a queue.
- **React Compiler, with two exceptions.** TanStack Virtual changes in place, and the table's resize and pinning methods hide what they read, so `useWindow.ts` and `LogTable.tsx` opt out. Everything else is compiled.
- **TanStack Table manages columns only.** It sees the rows on screen. Sorting and filtering half a million events happens in the worker.

## Limits

- The buffer holds 500,000 events, about 50 seconds at full speed. Phones hold about 300,000, because their rows are taller and browsers limit how tall a page element can be.
- Sorting and brushing pause the stream.

## Built with

React 19 and React Compiler, TypeScript, Vite, Tailwind CSS v4, TanStack Table v9 and Virtual, React Aria Components, Motion, Inter, and IBM Plex Sans Arabic.

## Run it

```bash
npm install
npm run dev
npm test            # engine and filter language
npm run test:e2e    # browser tests, needs Chrome and a build
```

Pushing to `main` deploys to GitHub Pages (Settings → Pages → Source: **GitHub Actions**).

## License

MIT
