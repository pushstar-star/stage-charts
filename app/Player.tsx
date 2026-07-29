"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isChordLine, isSectionLabel, isTabLine } from "@/lib/chart.mjs";
import type { Song } from "@/lib/library";

type PlayerProps = {
  song: Song;
  index: number;
  total: number;
  onBack: () => void;
  onStep: (offset: number) => void;
  onEdit: () => void;
};

function PlayIcon({ playing }: { playing: boolean }) {
  return playing ? (
    <span className="pause-icon" aria-hidden="true">
      <i />
      <i />
    </span>
  ) : (
    <span className="play-icon" aria-hidden="true" />
  );
}

export default function Player({ song, index, total, onBack, onStep, onEdit }: PlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(28);
  const [fontSize, setFontSize] = useState(18);
  const [showChords, setShowChords] = useState(true);
  const [controlsHidden, setControlsHidden] = useState(false);
  const [wakeActive, setWakeActive] = useState(false);

  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const frame = useRef<number | null>(null);
  const previousTime = useRef<number | null>(null);

  useEffect(() => {
    const savedSpeed = Number(localStorage.getItem("stage-scroll-speed"));
    const savedFont = Number(localStorage.getItem("stage-font-size"));
    const savedChords = localStorage.getItem("stage-show-chords");
    if (savedSpeed) setSpeed(savedSpeed);
    if (savedFont) setFontSize(savedFont);
    if (savedChords !== null) setShowChords(savedChords === "true");
  }, []);

  useEffect(() => localStorage.setItem("stage-scroll-speed", String(speed)), [speed]);
  useEffect(() => localStorage.setItem("stage-font-size", String(fontSize)), [fontSize]);
  useEffect(() => localStorage.setItem("stage-show-chords", String(showChords)), [showChords]);

  const stop = useCallback(() => {
    setPlaying(false);
    setControlsHidden(false);
    previousTime.current = null;
    if (frame.current) cancelAnimationFrame(frame.current);
  }, []);

  // Changing song should never leave the page scrolling on its own.
  useEffect(() => {
    stop();
    window.scrollTo({ top: 0 });
  }, [song.id, stop]);

  useEffect(() => {
    if (!playing) setControlsHidden(false);
  }, [playing]);

  useEffect(() => {
    if (!playing) return;
    const tick = (now: number) => {
      if (previousTime.current !== null) {
        const delta = Math.min((now - previousTime.current) / 1000, 0.1);
        window.scrollBy(0, speed * delta);
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
          stop();
          return;
        }
      }
      previousTime.current = now;
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
      previousTime.current = null;
    };
  }, [playing, speed, stop]);

  // Hold the screen awake while scrolling, and take it back after the phone
  // has been locked and reopened mid-set.
  useEffect(() => {
    let cancelled = false;

    const acquire = async () => {
      if (!playing || wakeLock.current || !("wakeLock" in navigator)) return;
      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          sentinel.release().catch(() => undefined);
          return;
        }
        wakeLock.current = sentinel;
        setWakeActive(true);
        sentinel.addEventListener("release", () => {
          wakeLock.current = null;
          setWakeActive(false);
        });
      } catch {
        setWakeActive(false);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") acquire();
    };

    acquire();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (!playing && wakeLock.current) {
        wakeLock.current.release().catch(() => undefined);
        wakeLock.current = null;
        setWakeActive(false);
      }
    };
  }, [playing]);

  const lines = useMemo(
    () => song.content.split("\n").filter((line) => showChords || !isChordLine(line)),
    [song.content, showChords],
  );

  return (
    <main
      className={`player ${controlsHidden ? "controls-hidden" : ""}`}
      style={{ "--song-font": `${fontSize}px` } as React.CSSProperties}
    >
      <nav className="player-nav">
        <button onClick={onBack} aria-label="Back to set list">
          ←
        </button>
        <div>
          <span>
            {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
          </span>
          <strong>STAGE CHORDS</strong>
        </div>
        <button onClick={onEdit} aria-label={`Edit ${song.title}`} className="nav-edit">
          Edit
        </button>
      </nav>

      <article className="song-sheet">
        <header className="song-header">
          {song.meta ? <p>{song.meta}</p> : null}
          <h1>{song.title}</h1>
          {song.artist ? <h2>{song.artist}</h2> : null}
        </header>
        <div className="rule" />
        <div className="lyrics" aria-label={`Chords and lyrics for ${song.title}`}>
          {lines.map((line, lineIndex) => {
            const trimmed = line.trim();
            const section = isSectionLabel(trimmed);
            const medley = trimmed.includes("MEDLEY CHANGE");
            if (/^━+$/.test(trimmed)) return null;
            const tab = !section && isTabLine(trimmed);
            const chord = !section && !tab && isChordLine(trimmed);
            return (
              <div
                key={`${lineIndex}-${line}`}
                className={`${section ? "section-label" : ""} ${medley ? "medley-change" : ""} ${chord ? "chord-line" : ""} ${tab ? "tab-line" : ""}`}
              >
                {line || " "}
              </div>
            );
          })}
        </div>
        <div className="end-mark">
          <span>END</span>
          <div />
        </div>
      </article>

      {!controlsHidden ? (
        <section className="control-dock" aria-label="Performance controls">
          <div className="control-row">
            <button className="side-button" onClick={() => onStep(-1)} aria-label="Previous song">
              ‹
            </button>
            <button
              className={`main-button ${playing ? "is-playing" : ""}`}
              onClick={() => setPlaying((value) => !value)}
            >
              <PlayIcon playing={playing} />
              <span>{playing ? "PAUSE" : "AUTO-SCROLL"}</span>
            </button>
            <button className="side-button" onClick={() => onStep(1)} aria-label="Next song">
              ›
            </button>
          </div>
          <div className="sliders">
            <label>
              <span>SCROLL SPEED</span>
              <output>{speed}</output>
              <input
                type="range"
                min="6"
                max="80"
                value={speed}
                onChange={(event) => setSpeed(Number(event.target.value))}
              />
              <small>
                <i>SLOW</i>
                <i>FAST</i>
              </small>
            </label>
            <label>
              <span>TEXT SIZE</span>
              <output>{fontSize}</output>
              <input
                type="range"
                min="14"
                max="34"
                value={fontSize}
                onChange={(event) => setFontSize(Number(event.target.value))}
              />
              <small>
                <i>A</i>
                <i className="large-a">A</i>
              </small>
            </label>
          </div>
          <div className="dock-footer">
            <button onClick={() => setShowChords((value) => !value)}>
              <span className={showChords ? "toggle on" : "toggle"}>
                <i />
              </span>
              Chords
            </button>
            {playing ? (
              <button className="hide-controls" onClick={() => setControlsHidden(true)}>
                <span aria-hidden="true">⌄</span> Hide controls
              </button>
            ) : null}
            <span className={wakeActive ? "awake active" : "awake"}>
              <i /> {wakeActive ? "Screen awake" : "Screen wakes when playing"}
            </span>
          </div>
        </section>
      ) : (
        <button className="show-controls" onClick={() => setControlsHidden(false)}>
          <span aria-hidden="true">⌃</span> Show controls
        </button>
      )}
    </main>
  );
}
