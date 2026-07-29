/**
 * Chart parsing for Stage Chords.
 *
 * Everything here is pure and DOM-free so it can run in the browser and under
 * `node --test`. The job: take whatever a musician pastes in — Ultimate Guitar
 * markup, a ChordPro file, a plain chords-over-lyrics text file — and turn it
 * into the one format the player renders, which is plain monospace text with
 * chord lines sitting above lyric lines.
 */

/** A single chord token: root, optional accidental, quality, extension, bass. */
const CHORD_TOKEN =
  /^[A-G](#{1,2}|b{1,2})?(maj|min|m|M|aug|dim|sus|add|alt)?\d{0,2}(?:(maj|min|m|M|aug|dim|sus|add|alt|no)\d{0,2})*(\(?(?:[b#]\d{1,2}|omit\d|no\d)\)?)*(\/[A-G](#{1,2}|b{1,2})?)?$/;

/** Things that legitimately share a line with chords but aren't chords. */
const CHORD_LINE_EXTRAS = /^(\||\|\||:\||\|:|x\d+|\(x\d+\)|\d+x|-+|~+|N\.?C\.?|%|\/+|\(\)|\(|\))$/i;

/**
 * True for a line of guitar tablature, e.g. `E|--0---2---|`.
 *
 * Tab is neither chords nor lyrics and needs its own treatment: run through
 * the chord test it would come out highlighted, which fights with the chord
 * row for attention on a dark stage.
 */
export function isTabLine(line) {
  const trimmed = line.trim();
  if (trimmed.length < 6) return false;
  if (!/-{3,}/.test(trimmed)) return false;
  return /^[eEADGBb]?\s*[|:]?[-0-9|:hpbrsxv/\\~^*().\s]+$/.test(trimmed);
}

/**
 * True when a line is chords rather than lyrics.
 *
 * Token-based rather than character-based: every token must look like a chord
 * or a bar marker, and at least one must be a real chord. That keeps lyrics
 * like "Be a good man" (which a looser character-class test reads as B, e, a…)
 * on the lyric side where they belong.
 */
export function isChordLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (trimmed.length > 90) return false;
  if (isTabLine(trimmed)) return false;

  const tokens = trimmed.split(/\s+/);
  let chords = 0;

  for (const raw of tokens) {
    const token = raw.replace(/^\(+|[),.]+$/g, "");
    if (!token) continue;
    if (CHORD_LINE_EXTRAS.test(token)) continue;
    if (CHORD_TOKEN.test(token)) {
      chords += 1;
      continue;
    }
    // Progressions are often written joined up: "F-C-Bb7-Bb".
    if (token.includes("-")) {
      const parts = token.split("-").filter(Boolean);
      if (parts.length > 1 && parts.every((part) => CHORD_TOKEN.test(part))) {
        chords += parts.length;
        continue;
      }
    }
    return false;
  }

  return chords > 0;
}

/** True for a standalone section marker such as `[Chorus]` or `*Bridge*`. */
export function isSectionLabel(line) {
  const trimmed = line.trim();
  if (/^\[.+\]$/.test(trimmed)) return !isChordLine(trimmed.slice(1, -1));
  return /^\*.+\*$/.test(trimmed);
}

export function slugify(value) {
  return (
    String(value)
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "song"
  );
}

/**
 * Normalise the invisible junk that rides along with copied text: CRLF,
 * non-breaking spaces, smart quotes, and tabs. Alignment is done in a
 * monospace font, so a stray U+00A0 silently shifts a chord off its word.
 */
function cleanWhitespace(text) {
  return String(text)
    .replace(/\r\n?/g, "\n")
    .replace(/[   ]/g, " ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\t/g, "    ")
    .replace(/[ ]+$/gm, "");
}

/**
 * Strip Ultimate Guitar's wrapper markup. Copying a chart from UG brings
 * `[ch]G[/ch]` and `[tab]…[/tab]` along with it, which would otherwise render
 * literally on stage.
 */
function stripUltimateGuitar(text) {
  return text
    .replace(/\[\/?ch\]/gi, "")
    .replace(/\[\/?tab\]/gi, "")
    .replace(/\[\/?syllable[^\]]*\]/gi, "");
}

/** Is this bracket group an inline ChordPro chord, i.e. `[G]` not `[Chorus]`? */
function isInlineChord(body) {
  return CHORD_TOKEN.test(body.trim()) || body.trim() === "";
}

function hasInlineChords(line) {
  const matches = [...line.matchAll(/\[([^\]]*)\]/g)];
  if (!matches.length) return false;
  if (!matches.some((match) => isInlineChord(match[1]))) return false;
  return line.replace(/\[[^\]]*\]/g, "").trim().length > 0;
}

export function looksLikeChordPro(text) {
  const cleaned = cleanWhitespace(text);
  if (/^\s*\{\s*(title|t|artist|st|subtitle|key|capo|soc|start_of_chorus|sov|start_of_verse)\s*[:}]/im.test(cleaned)) {
    return true;
  }
  return cleaned.split("\n").some(hasInlineChords);
}

/**
 * Convert one ChordPro line into a chord row and a lyric row.
 *
 * Where a chord would collide with the previous one, the lyric is padded so the
 * chords stay readable — the usual trade in ChordPro-to-text conversion, and
 * the right one here because a squashed chord row is unreadable at a mic stand.
 */
function expandInlineChords(line) {
  let lyric = "";
  let chords = "";
  let last = 0;

  for (const match of line.matchAll(/\[([^\]]*)\]/g)) {
    lyric += line.slice(last, match.index);
    const name = match[1].trim();
    last = match.index + match[0].length;
    if (!name) continue;

    if (chords.length && chords.length >= lyric.length) {
      lyric += " ".repeat(chords.length - lyric.length + 1);
    }
    chords = chords.padEnd(lyric.length, " ") + name;
  }

  lyric += line.slice(last);
  return { chords: chords.trimEnd(), lyric: lyric.trimEnd() };
}

const DIRECTIVE_SECTIONS = {
  soc: "Chorus",
  start_of_chorus: "Chorus",
  sov: "Verse",
  start_of_verse: "Verse",
  sob: "Bridge",
  start_of_bridge: "Bridge",
  sot: "Tab",
  start_of_tab: "Tab",
};

/**
 * Parse ChordPro into the app's plain-text chart format, pulling any metadata
 * the file declares.
 */
export function parseChordPro(text) {
  const lines = cleanWhitespace(stripUltimateGuitar(text)).split("\n");
  const out = [];
  const meta = { title: "", artist: "", key: "", capo: "" };

  for (const line of lines) {
    const directive = line.trim().match(/^\{\s*([a-z_]+)\s*(?::\s*([^}]*))?\}$/i);

    if (directive) {
      const name = directive[1].toLowerCase();
      const value = (directive[2] || "").trim();

      if (name === "title" || name === "t") meta.title ||= value;
      else if (name === "artist" || name === "st" || name === "subtitle") meta.artist ||= value;
      else if (name === "key") meta.key ||= value;
      else if (name === "capo") meta.capo ||= value;
      else if (name === "comment" || name === "c" || name === "ci" || name === "comment_italic") {
        out.push("", `[${value}]`, "");
      } else if (DIRECTIVE_SECTIONS[name]) {
        out.push("", `[${value || DIRECTIVE_SECTIONS[name]}]`, "");
      }
      // end_of_* and anything unrecognised is dropped rather than printed.
      continue;
    }

    if (hasInlineChords(line)) {
      const { chords, lyric } = expandInlineChords(line);
      if (chords) out.push(chords);
      out.push(lyric);
      continue;
    }

    // A line that is only bracketed chords, e.g. "[G] [C] [D]".
    if (/\[[^\]]*\]/.test(line) && !line.replace(/\[[^\]]*\]/g, "").trim()) {
      const bare = line.replace(/\[([^\]]*)\]/g, "$1 ").trimEnd();
      if (isChordLine(bare)) {
        out.push(bare);
        continue;
      }
    }

    out.push(line);
  }

  return { content: tidy(out.join("\n")), ...meta };
}

/** Collapse runs of blank lines and trim the ends. */
function tidy(text) {
  return text.replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
}

/**
 * Best-effort title/artist detection for a plain text chart, for the common
 * shapes: a `Title - Artist` first line, or a title line followed by an
 * artist line. Anything it gets wrong is editable in the form.
 */
function sniffPlainTextMeta(lines) {
  const meta = { title: "", artist: "" };
  const first = lines.find((line) => line.trim());
  if (!first) return { meta, consumed: 0 };

  const index = lines.indexOf(first);
  const trimmed = first.trim();
  if (isChordLine(trimmed) || isSectionLabel(trimmed) || trimmed.length > 80) {
    return { meta, consumed: 0 };
  }

  const dashed = trimmed.match(/^(.{2,60}?)\s+[-–—]\s+(.{2,60})$/);
  if (dashed) {
    meta.title = dashed[1].trim();
    meta.artist = dashed[2].replace(/^by\s+/i, "").trim();
    return { meta, consumed: index + 1 };
  }

  meta.title = trimmed;
  let consumed = index + 1;

  const next = lines[index + 1]?.trim();
  if (next && /^by\s+/i.test(next)) {
    meta.artist = next.replace(/^by\s+/i, "").trim();
    consumed = index + 2;
  }

  return { meta, consumed };
}

/** Pull "Capo 2" / "Key of G" out of the body so it can live in the meta line. */
function sniffPerformanceMeta(text) {
  const parts = [];
  const key = text.match(/\bkey\s*(?:of|:)?\s*([A-G](?:#|b)?m?)\b/i);
  const capo = text.match(/\bcapo\s*:?\s*(?:on\s*)?(?:fret\s*)?(\d{1,2}|none|no)\b/i);

  if (key) parts.push(`Key ${key[1].toUpperCase().replace("B", "b").replace(/^([a-g])/i, (m) => m.toUpperCase())}`);
  if (capo) {
    const value = capo[1].toLowerCase();
    parts.push(value === "none" || value === "no" || value === "0" ? "No capo" : `Capo ${value}`);
  }
  return parts.join(" · ");
}

/**
 * The single entry point used by the import screen. Accepts any supported
 * paste or file and returns a song ready to save.
 */
export function parseImport(rawText) {
  const source = cleanWhitespace(stripUltimateGuitar(String(rawText || "")));

  if (looksLikeChordPro(source)) {
    const parsed = parseChordPro(source);
    const performance = [
      parsed.key ? `Key ${parsed.key}` : "",
      parsed.capo ? (/^0|none$/i.test(parsed.capo) ? "No capo" : `Capo ${parsed.capo}`) : "",
    ]
      .filter(Boolean)
      .join(" · ");

    return {
      title: parsed.title,
      artist: parsed.artist,
      meta: performance || sniffPerformanceMeta(source),
      content: parsed.content,
    };
  }

  const lines = source.split("\n");
  const { meta, consumed } = sniffPlainTextMeta(lines);

  return {
    title: meta.title,
    artist: meta.artist,
    meta: sniffPerformanceMeta(lines.slice(0, 8).join("\n")),
    content: tidy(lines.slice(consumed).join("\n")),
  };
}
