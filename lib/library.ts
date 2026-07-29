import { slugify } from "./chart.mjs";

export type Song = {
  id: string;
  title: string;
  artist: string;
  meta: string;
  content: string;
  /** Epoch ms, used to keep newly added songs findable at the top of a sort. */
  addedAt?: number;
};

const STORAGE_KEY = "stage-chords-library-v1";
const SEEDED_KEY = "stage-chords-seeded-v1";

/**
 * The library lives entirely in localStorage on the musician's own device.
 * The bundled songs seed it once on first run, after which every song —
 * starter or added — is equally editable and works with no network.
 */
export function readLibrary(): Song[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isSong) : [];
  } catch {
    return [];
  }
}

export function writeLibrary(songs: Song[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(songs));
    return true;
  } catch {
    // Quota exceeded, or Safari private mode. The caller surfaces this.
    return false;
  }
}

function isSong(value: unknown): value is Song {
  const song = value as Song;
  return Boolean(song && typeof song.id === "string" && typeof song.content === "string");
}

export function hasSeeded(): boolean {
  try {
    return window.localStorage.getItem(SEEDED_KEY) === "true";
  } catch {
    return false;
  }
}

export function markSeeded(): void {
  try {
    window.localStorage.setItem(SEEDED_KEY, "true");
  } catch {
    // Non-fatal: worst case the starter songs are offered again next launch.
  }
}

/** Give a song an id that is unique within the library. */
export function uniqueId(title: string, songs: Song[]): string {
  const base = slugify(title || "song");
  if (!songs.some((song) => song.id === base)) return base;
  let n = 2;
  while (songs.some((song) => song.id === `${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/** Fetch the bundled starter songs. */
export async function fetchStarterSongs(): Promise<Song[]> {
  const response = await fetch("/songs.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`songs.json ${response.status}`);
  const data = await response.json();
  return Array.isArray(data) ? data.filter(isSong) : [];
}

/** Merge starter songs in without clobbering anything already saved. */
export function mergeStarters(existing: Song[], starters: Song[]): Song[] {
  const known = new Set(existing.map((song) => song.id));
  const additions = starters.filter((song) => !known.has(song.id));
  return existing.concat(additions);
}

export function exportLibrary(songs: Song[]): string {
  return JSON.stringify({ app: "stage-chords", version: 1, exportedAt: new Date().toISOString(), songs }, null, 2);
}

/** Read a backup file produced by exportLibrary, or a bare array of songs. */
export function parseBackup(text: string): Song[] {
  const parsed = JSON.parse(text);
  const songs = Array.isArray(parsed) ? parsed : parsed?.songs;
  if (!Array.isArray(songs)) throw new Error("That file doesn't contain a Stage Chords library.");
  const valid = songs.filter(isSong);
  if (!valid.length) throw new Error("No songs found in that file.");
  return valid;
}
