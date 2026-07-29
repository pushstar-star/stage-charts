import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isChordLine,
  isSectionLabel,
  isTabLine,
  looksLikeChordPro,
  parseImport,
  slugify,
} from "../lib/chart.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const songs = JSON.parse(readFileSync(join(here, "..", "public", "songs.json"), "utf8"));

test("recognises chord lines", () => {
  for (const line of [
    "B B Bsus2",
    "E E B/E",
    "F# F# F# F#",
    "G  Cadd9  D  Em7",
    "Am7 Dsus4 Fmaj7",
    "C#m Bb Ab/C",
    "N.C.  G",
    "| G | C | D | x2",
    "Bm7b5 E7 Am",
  ]) {
    assert.equal(isChordLine(line), true, `expected chords: ${line}`);
  }
});

test("does not mistake lyrics for chords", () => {
  for (const line of [
    "Be a good man and dance",
    "I got my toes in the water",
    "a cold beer in my hand",
    "Adios and vaya con dios",
    "and if it weren't for tequila",
    "Bad decisions, deep breaths",
    "Cab me home",
    "Feed a fed dog",
    "Ed and Abe added a bed",
  ]) {
    assert.equal(isChordLine(line), false, `expected lyrics: ${line}`);
  }
});

test("reads joined-up progressions as chords", () => {
  assert.equal(isChordLine("F-C-Bb7-Bb-F-C-Bb7-Bb"), true);
  assert.equal(isChordLine("G-D-Em-C"), true);
  assert.equal(isChordLine("Pre-Chorus"), false);
  assert.equal(isChordLine("well-worn and well-loved"), false);
});

test("tells tablature apart from chords and lyrics", () => {
  for (const line of [
    "E|-0----------------------|-3----------------------|",
    "B|------------------------|------------------------|",
    "G|--2--0-----2h4----------|",
  ]) {
    assert.equal(isTabLine(line), true, `expected tab: ${line}`);
    assert.equal(isChordLine(line), false, `tab should not be chords: ${line}`);
  }
  assert.equal(isTabLine("G    C    D"), false);
  assert.equal(isTabLine("I'll turn right back around"), false);
});

test("separates section labels from bracketed chords", () => {
  assert.equal(isSectionLabel("[Verse]"), true);
  assert.equal(isSectionLabel("[Pre-Chorus]"), true);
  assert.equal(isSectionLabel("*Bridge*"), true);
  assert.equal(isSectionLabel("[G]"), false);
  assert.equal(isSectionLabel("[Am7]"), false);
});

test("every bundled song still parses into chord and lyric lines", () => {
  assert.ok(songs.length >= 13);
  let withSections = 0;

  for (const song of songs) {
    const lines = song.content.split("\n").filter((line) => line.trim());
    const chords = lines.filter((line) => isChordLine(line)).length;
    const sections = lines.filter((line) => isSectionLabel(line)).length;
    const lyrics = lines.length - chords - sections;

    // A real chart is a mix; all-chords or all-lyrics means detection broke.
    assert.ok(chords > 3, `${song.id}: only ${chords} chord lines`);
    assert.ok(lyrics > 3, `${song.id}: only ${lyrics} lyric lines`);
    if (sections) withSections += 1;
  }

  // Not every chart uses [Verse]/[Chorus] markers, but most of these do.
  assert.ok(withSections >= songs.length - 2, `only ${withSections} songs had section labels`);
});

test("converts ChordPro into chords over lyrics", () => {
  const source = [
    "{title: Test Song}",
    "{artist: The Testers}",
    "{capo: 2}",
    "{start_of_chorus}",
    "[G]Here comes the [C]sun",
    "{end_of_chorus}",
  ].join("\n");

  const result = parseImport(source);
  assert.equal(result.title, "Test Song");
  assert.equal(result.artist, "The Testers");
  assert.equal(result.meta, "Capo 2");

  const lines = result.content.split("\n");
  const lyricIndex = lines.findIndex((line) => line.includes("Here comes the"));
  assert.ok(lyricIndex > 0, "expected a lyric line");

  const chordRow = lines[lyricIndex - 1];
  assert.equal(isChordLine(chordRow), true);
  // The C must sit above the word it belongs to.
  assert.equal(chordRow.indexOf("C"), lines[lyricIndex].indexOf("sun"));
  assert.ok(lines.includes("[Chorus]"));
});

test("strips Ultimate Guitar markup on paste", () => {
  const source = "[tab][ch]G[/ch]      [ch]D/F#[/ch][/tab]\nSomething in the way she moves";
  const result = parseImport(source);
  assert.ok(!result.content.includes("[ch]"));
  assert.ok(!result.content.includes("[tab]"));
  assert.equal(isChordLine(result.content.split("\n")[0]), true);
});

test("keeps a plain chords-over-lyrics chart intact", () => {
  const source = ["Wagon Wheel - Old Crow Medicine Show", "", "[Verse]", "G           D", "Headed down south"].join("\n");
  const result = parseImport(source);
  assert.equal(result.title, "Wagon Wheel");
  assert.equal(result.artist, "Old Crow Medicine Show");
  assert.ok(result.content.startsWith("[Verse]"));
  assert.ok(result.content.includes("G           D"));
});

test("finds capo and key notes in the header", () => {
  assert.equal(parseImport("Capo 3\n\nG C D\nla la la").meta, "Capo 3");
  assert.match(parseImport("Key of G, capo 2\n\nG C D\nla la la").meta, /Capo 2/);
});

test("normalises non-breaking spaces so alignment survives a copy-paste", () => {
  const result = parseImport("Song\n\nG    C\nla la la la");
  assert.ok(!result.content.includes(" "));
});

test("makes safe unique-ish ids", () => {
  assert.equal(slugify("6th Avenue Heartache"), "6th-avenue-heartache");
  assert.equal(slugify("Cold Beer Calling My Name → Take It Easy"), "cold-beer-calling-my-name-take-it-easy");
  assert.equal(slugify("Salt & Pepper"), "salt-and-pepper");
  assert.equal(slugify("***"), "song");
});

test("only treats real ChordPro as ChordPro", () => {
  assert.equal(looksLikeChordPro("[G]Here comes the sun"), true);
  assert.equal(looksLikeChordPro("{title: X}\nG C D"), true);
  assert.equal(looksLikeChordPro("[Verse]\nG    C\nHere comes the sun"), false);
});
