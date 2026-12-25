<p align="center">
  <img src="public/pwa-192.png" width="96" alt="Chytayko icon" />
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/header/transparent.svg?title=%D0%A7%D0%B8%D1%82%D0%B0%D0%B9%D0%BA%D0%BE+%C2%B7+Chytayko&subtitle=Reading+comprehension+trainer+for+kids+7%2B.+Read+against+the+clock,+then+prove+you+understood.&mode=dark&align=center" />
    <img alt="Chytayko" src="https://shieldcn.dev/header/transparent.svg?title=%D0%A7%D0%B8%D1%82%D0%B0%D0%B9%D0%BA%D0%BE+%C2%B7+Chytayko&subtitle=Reading+comprehension+trainer+for+kids+7%2B.+Read+against+the+clock,+then+prove+you+understood.&mode=light&align=center" />
  </picture>
</p>

<p align="center">
  <a href="https://github.com/SanekxArcs/reading-trening-for-kids-/stargazers"><img alt="GitHub stars" src="https://shieldcn.dev/github/stars/SanekxArcs/reading-trening-for-kids-.svg?variant=secondary" /></a>
  <a href="https://github.com/SanekxArcs/reading-trening-for-kids-/actions"><img alt="CI status" src="https://shieldcn.dev/github/ci/SanekxArcs/reading-trening-for-kids-.svg?variant=secondary" /></a>
  <a href="https://github.com/SanekxArcs/reading-trening-for-kids-/commits/main"><img alt="Last commit" src="https://shieldcn.dev/github/last-commit/SanekxArcs/reading-trening-for-kids-.svg?variant=secondary" /></a>
  <img alt="React 19" src="https://shieldcn.dev/badge/React-19-61DAFB.svg?variant=secondary&logo=react" />
  <img alt="End-to-end encrypted sync" src="https://shieldcn.dev/badge/sync-end--to--end%20encrypted-8B7CF0.svg?variant=secondary&logo=shield" />
  <img alt="Gemini bring your own key" src="https://shieldcn.dev/badge/Gemini-your%20own%20key-F59E0B.svg?variant=secondary&logo=googlegemini" />
  <img alt="Languages UK PL EN" src="https://shieldcn.dev/badge/languages-UK%20%E2%80%A2%20PL%20%E2%80%A2%20EN-16A34A.svg?variant=secondary" />
</p>

<p align="center">
  A parent adds a text. The child reads it on a timer, the text disappears, and the questions begin.<br/>
  The score is <b>comprehension × speed</b>, so reading fast without understanding earns nothing.
</p>

---

## How a lesson goes

1. **Add a text.** Ask for a made-up story at the child's level, photograph a book page and let it be read by OCR, or paste one. It can be corrected or deleted later.
2. **Review the questions.** Five kinds are generated: literal, sequence, vocabulary, inference, main idea. Each one cites the sentence that proves it, and the parent approves the set before the child sees it.
3. **Warm up.** Four hard words, or words the child stumbled on last time, before the clock starts. They are split into syllables and said out loud on a tap, when the device has a voice for the language.
4. **Read.** Silently, or aloud with the microphone on. A finger-under-the-line highlighter can be drawn over the text; the ink is never saved or measured.
5. **Answer.** One question at a time with the text hidden. Pick from options, type, or speak through the browser's own speech recognition; the last question may ask to put events in order. "I don't know" is an answer too. After a wrong one the right answer and its sentence stay on screen until the child moves on.
6. **See the result.** Comprehension in percent, words per minute, and the effective speed that multiplies the two. Reading aloud adds oral speed, accuracy and the stumbled words.

Points that are only ever earned, combo streaks, a goal that is a share of what the round can pay, player levels that only go up, a day streak, confetti and sounds keep a seven-year-old coming back. A round left through the home button is marked abandoned and never scored.

## What makes it different

- **No accounts, and no server unless you link devices.** The whole app is a PWA that lives in the browser. Texts, questions, sessions and stats sit in IndexedDB on the device.
- **A phone and a tablet, linked.** A parent prepares a text on the phone and gives it to a child to read; it appears on the tablet by itself, and the answers come back to the phone. What passes between them is encrypted on the device, so the server in the middle cannot read it.
- **AI with the parent's own key.** Google Gemini is called straight from the browser. The key is pasted in Settings behind the parent PIN, stored only on the device, shown masked, and deletable. The app lists the key's models, prefers the cheapest flash-lite, and lets the parent pick another.
- **Honest usage meter.** Every call passes through one queue with a daily budget. Usage is measured against whichever limit comes first, the parent's own daily cap or the model's estimated allowance, and the estimate is replaced by the real number the moment the API reports a quota.
- **Never breaks for the child.** With no key or no network, questions come from an offline generator, answers are graded by a local fuzzy matcher, and cached question sets are replayed. The child never sees a message about keys, quotas or errors.
- **Lessons travel between families.** A lesson exports as a gzipped pack in a link or a file. The link carries the payload in the URL fragment, so no host ever sees it. The receiving family needs no key. A pack never contains the key, the PIN or any child data, and imported questions are re-validated against their citations.
- **Several children, one library.** Each child has their own progress, level and settings. Texts and questions are shared.
- **A backup the family holds.** There is no second copy on a server, so Settings saves everything to a file and restores it. The API key and the PIN stay out of it.
- **Built for small readers.** Font scale up to 3×, line height up to 3, a dyslexia-font toggle that uses OpenDyslexic, Lexend or Atkinson Hyperlegible when installed, touch targets of 56 px for what a child uses and never under 44 px, pastel lilac, mint and peach themes with buttons kept at 5:1 contrast, a dim dark theme that follows the OS, and reduced motion respected everywhere.

## Phone and tablet

1. On the phone: Settings → Phone and tablet → "The parent's phone" → get a family code.
2. On the tablet: scan the QR code, or open the same screen and type the 16 characters. Pick "The child's tablet".
3. On the phone, tap "Give to read" on any text. Choose the child, silent or aloud, and how to answer.
4. The tablet shows it on its first screen. When the round is finished the phone gets the score, the time and every answer. Answers the app could not judge are judged on the phone, and the points go to the child who read it.

Both sides work offline and catch up later. A tablet needs no Gemini key: the questions travel with the text. Only a phone linked as the parent's receives results, and rounds from before the link are not sent.

The family code is the only secret. The encryption key (AES-GCM) and the server's lookup token are both derived from it on the device, and the code itself is never sent. Whoever has it can read the results. "Delete everything from the server" removes the family's data for all devices.

## Languages

The interface is in Ukrainian, Polish and English. Texts can be in any of the three, chosen separately from the interface, and questions always follow the language of the text.

## Privacy

What leaves the device, and only when a Gemini key is set: the text, photographed pages, the child's typed answers, and the read-aloud recording. They go directly to Google's Gemini API under the parent's key. The service worker never caches those calls. When devices are linked, texts given to read, children's names and finished rounds also pass through a [Convex](https://convex.dev) server, encrypted with a key it does not have. It sees sizes, times and random ids.

Everything else stays local: the Dexie database `read-master` with texts, question sets, sessions, answers, mastery stats and the daily usage ledger, plus settings, the hashed PIN and the player level in localStorage.

A backup file holds texts, questions, children's names and results in plain text, and goes only where the parent puts it.

The parent PIN is a salted SHA-256 hash with a 15-minute unlock. It is meant to stop a child, not an adult. With no PIN set, or a forgotten one, a multiplication question stands in for it, so that a child cannot be the first to choose the PIN. The whole app, parent screens included, is precached and opens offline.

## Run it

Requirements: Node 22, pnpm 10.

```sh
pnpm install
pnpm dev
```

```sh
pnpm check           # typecheck + lint (oxlint, warnings denied) + tests
pnpm test            # Vitest; pure engine tests run without a DOM
pnpm format          # Prettier
pnpm build           # tsc -b && vite build
pnpm icons           # redraws the PWA icons from code
```

CI runs the same sequence on every push and pull request. `vercel.json` serves the single-page app, caches `/assets` for a year and never caches the service worker, the manifest or `index.html`.

Linking devices needs a free Convex project. Without `VITE_CONVEX_URL` the app is built without that feature.

```sh
pnpm convex            # local or cloud dev backend; writes .env.local
npx convex deploy      # production backend, before the frontend
```

Then set `VITE_CONVEX_URL` to the production URL in the Vercel project and redeploy. It is the only environment variable.

One test, `src/engine/purity.test.ts`, fails the build if the engine or the AI core ever imports React or does I/O. The logic stays testable on its own.

## Routes

| Route                | Screen                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/`                  | Library of texts                                                                                                 |
| `/add`               | Generate, photograph, or paste a text                                                                            |
| `/edit/:textId`      | Correct or delete a text, behind the PIN                                                                         |
| `/review/:textId`    | Parent approves the questions                                                                                    |
| `/share/:textId`     | Export a lesson pack as a link or file                                                                           |
| `/send/:textId`      | Give a text to a child on the linked tablet                                                                      |
| `/family`            | Link devices, texts waiting to be read, results                                                                  |
| `/family/result/:id` | One round from the tablet                                                                                        |
| `/import`            | Import a pack                                                                                                    |
| `/read/:textId`      | Timed reading with the highlighter                                                                               |
| `/quiz/:sessionId`   | Questions, one at a time                                                                                         |
| `/result/:sessionId` | Results                                                                                                          |
| `/progress`          | Speed over time, comprehension, per-skill and per-word mastery                                                   |
| `/settings`          | Behind the PIN: children, levels, goal, questions per round, reading and answer modes, fonts, key, usage, backup |

Bottom tabs for Texts, Add, Progress and Settings appear on the screens you navigate between and disappear during reading, the quiz and adding a text.

## Project layout

```
src/engine/     Pure logic: question types, levels, warm-up, grading, mastery, fallback questions
src/ai/         Gemini client, model discovery, budget and usage ledger, pipelines for story, OCR, questions, grading, transcription
src/read/       Reading screen and the highlighter canvas
src/quiz/ src/result/ src/progress/
src/library/    Texts and question review
src/share/      Lesson pack codec, export and import screens
src/family/     Linked phone and tablet: code, encryption, sync, screens
convex/         The mailbox the linked devices sync through
src/settings/   PIN, API key, usage, children, backup, reading options
src/voice/      Web Speech API answers, recording, words said out loud
src/data/       Dexie database
src/i18n/       Ukrainian, Polish, English strings
scripts/        Icon generator
```

## Stack

React 19, React Router 7, Vite 8, TypeScript 7, Tailwind 4, Radix UI, motion, Dexie 4, Convex, vite-plugin-pwa, Vitest with Testing Library, oxlint, Prettier. Package manager pnpm.
