<a href="https://shivamtrivedi95.github.io/tideline/"><img src="docs/banner.png" alt="Tideline, a live log console, with 500,000 events and a timeline" width="100%"></a>

# <img src="public/favicon.svg" alt="" width="28" height="28"> Tideline

**A live log console that stays readable at 10,000 events a second, in English and Arabic.**

Logs pour in, you spot something, you scroll up, and the thing you were reading runs away. In Tideline, scrolling up freezes the list on exactly the rows you were looking at. The stream carries on behind it, a pill counts what you've missed, and one press takes you back.

**[Try it live](https://shivamtrivedi95.github.io/tideline/)**

![Tideline during a payments incident, with errors rising in the timeline](docs/console.png)

The live stream is simulated, a small made-up shop. You can also **open your own logs**: paste some lines or drop a file, and it is read inside your browser tab. Nothing is uploaded.

## What it does

- **Rows never move while you read.** Pausing takes a photograph of the buffer, up to 500,000 events, that new events can't push around or delete.
- **A small filter language.** `level:error service:payments latency>300`, with suggestions, and with mistakes underlined and explained while the rest of the filter keeps working.
- **A timeline you can brush.** It flows instead of jumping, shows each second under the pointer, and filters the table when you drag across it. Its two handles work from the keyboard.
- **A full table.** Sort, resize, reorder, pin and hide columns.
- **One key for Arabic.** Press `L` and the layout, timeline, resizing, digits, dates and plurals all switch. Paths, traces and the filter stay left to right, because they are code. Shortcuts work with an Arabic keyboard layout too.
- **Every state.** Loading, no matches, disconnected, too much traffic and a crashed reader. Use the Source menu to try them.
- **Your own logs.** Paste, choose or drop a file: JSON lines, logfmt, web server access logs, syslog, plain text, or a saved API response, also as `.gz`. Different formats can be mixed. Stack traces stay with their event, and the original line is always one click away.
- **Phone to 4K.** Two-line rows and one menu on phones, dialogs that rise from the bottom edge, fewer columns on tablets and open foldables, and everything larger on 4K. On a foldable that reports its hinge, the rows take one half and the details the other.
- **An explanation for everyone.** “What is this?” tells the story in plain words, with live numbers from your own device.

Press `?` for the shortcuts.

![The same incident in Arabic, with an event open](docs/arabic.png)

## Measured

Chrome, 1440 × 900, production build, Intel Core i7-1355U, 500,000 events in memory and about 10,000 arriving a second.

| | Average fps | 95% of frames within | Main thread blocks over 50 ms | Slowest input response |
|---|---|---|---|---|
| Live stream | 60 | 17 ms | 0 | |
| Typing a filter while live | 60 | 17 ms | 0 | 56 to 96 ms |
| Scrolling fast while paused | 60 | 17 ms | 0 | 40 to 64 ms |
| Sorting, then switching language four times | 60 | 17 ms | 0 | 48 to 96 ms |

With the CPU slowed four times, the live stream still holds 60 fps with no blocks over 50 ms. Typing drops to about 45 fps and fast scrolling to about 43, with some blocks of up to 90 ms, so those are the places to improve.

- JavaScript: 215 KB gzipped, with the worker inside. Most of it is React, React Aria and TanStack.
- Opening it on a simulated slow 4G connection: the first words after 0.5 seconds, the first rows after 1.9.
- axe: no violations in light and dark, English and Arabic.
- A file with 700,000 JSON lines opens in about 5 seconds, without blocking the page for more than 50 ms, and scrolls at 60 fps.

Measure it yourself: `npm run build`, `npm run preview -- --port 4317`, then `npm run perf` (or `node tests/perf.mjs 4` for the slowed-down run).

## How it works

```
source ─ text lines ─▶ Web Worker: parse ▸ ring buffer ▸ filter ▸ sort ─ 5 frames/s ─▶ React: about 30 rows
```

- **The page opens before the code arrives.** `index.html` holds a still version of the top of the page, in the reader’s language, and React takes over without moving it. The worker is inside the main file, so the rows never wait for a second one. Tests hold the code back and check both.
- **Columns, not objects.** Events live in typed arrays, 33 bytes each, and repeated text is stored once. There is almost nothing for the garbage collector to do. See `src/engine/columns.ts`.
- **Freezing is exact.** Every frame carries the number of its last event. Pausing sends that number back, so the frozen list ends on the row you saw, even if a thousand more arrived meanwhile. See `src/engine/engine.ts`.
- **Overload is honest.** The worker reads for at most 40 ms of every 100. Past that it skips events and tells you how many. It never builds a queue.
- **Reading unknown logs without guessing.** Loggers name the same thing differently, so `src/engine/formats.ts` knows the common names. What a line doesn’t say stays empty: an event without a status is never “below 400”. A bare duration is taken as milliseconds.
- **The header is not sticky.** It used to be. But inside a scrolling area 15 million pixels tall, browsers round positions unevenly, and on displays scaled to 150% the header shook. It now lives outside that area and follows it sideways. A test compares its pixels while the rows scroll.
- **The chart draws once a second.** New data arrives five times a second, but finished seconds never change, so the drawing is reused and slides along on the compositor.
- **Nothing already drawn changes shape.** The end of a smooth curve bends when the next point arrives, so the live chart stops just before that part. When the scale or the filter changes, heights glide to their new values, and a struggling device draws fewer steps in between. A test follows the dot on the curve and fails if it ever jumps. See `src/ui/useTide.ts`.
- **Colours belong to the chart, not to the wave.** The chart library stretches a gradient over each shape, so every colour shifted when the tallest wave left the screen. Fixing them to the height of the chart keeps them still.
- **React Compiler, with two exceptions.** TanStack Virtual changes in place, and the table's resize and pinning methods hide what they read, so `useWindow.ts` and `LogTable.tsx` opt out. Everything else is compiled.
- **TanStack Table manages columns only.** It sees the rows on screen. Sorting and filtering half a million events happens in the worker.

## Limits

- The buffer holds 500,000 events, about 50 seconds at full speed. Phones hold about 300,000 and 4K screens about 380,000, because their rows are taller and browsers limit how tall a page element can be.
- On a slow device the made-up history is cut short, so the stream is live within a few seconds. The chart then starts with a gap.
- Screen sizes and the foldable hinge are tested in Chrome’s emulator, not on real devices.
- Sorting and brushing pause the stream.
- Your own files can be up to 250 MB. If there are more events than fit, the last 500,000 are shown. Times without a time zone are read in yours.
- There is no live connection to your own systems. A static page can’t safely hold the keys that would need.

## Built with

React 19 and React Compiler, TypeScript, Vite, Tailwind CSS v4, TanStack Table v9, Virtual and Charts, React Aria Components, Inter, and IBM Plex Sans Arabic.

## Versions

| | | What changed |
|---|---|---|
| 0.5.1 | 31 Dec 2026 | The first line asks you to scroll up, then tells you what happened |
| 0.5.0 | 24 Dec 2026 | The page shows before the code arrives, the first rows come sooner, and there is less to download. A version history in the app |
| 0.4.0 | 22 Dec 2026 | Layouts from phone to 4K and folding screens, a chart that glides, new colours |
| 0.3.0 | 22 Dec 2026 | Open your own logs: paste them or drop a file |
| 0.2.0 | 22 Dec 2026 | The table header stopped shaking. A flowing timeline and “What is this?” |
| 0.1.0 | 22 Dec 2026 | The live stream, pausing, the filter language, English and Arabic |

Press the version number in the header, or open the menu on a phone to read the full list in the app.

## Built with AI

**AI writes fast. I think first, check everything, and own the result.**

I use AI extensively, and I'm responsible for everything here. I decide what to build, review the code, check the architecture and what the tests cover, then use it myself, because passing tests don't tell you how something feels.

To check it yourself: 22 unit tests, 46 browser tests and `npm run perf`, which measures the numbers above.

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
