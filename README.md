# Stage Chords

An offline, auto-scrolling chord and lyric book for playing live. Built to sit on
a phone clipped to a mic stand: big type, hands-free scrolling, screen stays
awake, and it keeps working when the venue wifi doesn't.

## Running it

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm test` | Chart-parser tests |
| `npm run icons` | Regenerate the PWA icons from `scripts/make-icons.mjs` |

## Installing it on a phone

It's a PWA, so there's no app store involved.

- **iPhone:** open the site in Safari → Share → *Add to Home Screen*.
- **Android:** open in Chrome → menu → *Install app*.

After that it launches full screen from the home-screen icon and runs with no
network. Everything is cached on first visit; songs live on the device itself.

## Where songs live

The songbook is stored in `localStorage` on each device — no accounts, no
server, nothing to sign into before a set. The thirteen charts in
`public/songs.json` seed the library the first time the app is opened, and from
then on every song is editable and deletable like any other.

That means the songbook does not follow you between devices. Use **Back up my
songs** in the library menu to write a JSON file, and **Restore from a backup**
on the other device. Restoring merges rather than replaces, so it can't wipe out
songs added since the backup was taken.

## Importing charts

The **Add** screen takes a chart three ways: paste it, load a file
(`.txt`, `.chordpro`, `.cho`, `.crd`, `.pro`), or type it by hand.

`lib/chart.mjs` works out the rest:

- **Chords-over-lyrics text** is kept exactly as-is — the alignment is the format.
- **ChordPro** (`[G]inline [C]chords`, `{title:}`, `{capo:}`, `{start_of_chorus}`)
  is converted to chords-over-lyrics, and its metadata fills in the form.
- **Ultimate Guitar markup** (`[ch]G[/ch]`, `[tab]…[/tab]`) is stripped on paste.
- Non-breaking spaces and smart quotes are normalised, because a stray U+00A0
  from a web copy silently knocks a chord off the word it belongs to.

Title, artist, and capo/key are detected where possible and are always editable.

### Chord detection

Chord lines are found by tokenising, not by matching a character class: every
token has to parse as a chord or a bar marker, and at least one has to be a real
chord. A character-class test reads "Be a good man" as the chords B, e, a — and
it also can't match `Cadd9`, which is why that detail matters. Guitar tablature
is detected separately (`isTabLine`) and styled down so it doesn't compete with
the chord row.

`npm test` covers this against all thirteen bundled charts.

## Deploying

Hosted on Vercel as a static-rendered Next.js app; there is no backend, no
database, and no user data on any server.

```bash
npx vercel --prod
```

`public/sw.js` is served with `no-store` (see `next.config.ts`) so a deploy can't
leave phones pinned to an old shell. Bump `CACHE_NAME` in the service worker
when the cached shell needs to be replaced.
