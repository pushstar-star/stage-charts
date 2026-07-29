"use client";

import { useMemo, useRef, useState } from "react";
import type { Song } from "@/lib/library";

type LibraryProps = {
  songs: Song[];
  offlineReady: boolean;
  isOnline: boolean;
  notice: string;
  onOpen: (id: string) => void;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onExport: () => void;
  onImportBackup: (file: File) => void;
  onRestoreStarters: () => void;
};

export default function Library({
  songs,
  offlineReady,
  isOnline,
  notice,
  onOpen,
  onAdd,
  onEdit,
  onExport,
  onImportBackup,
  onRestoreStarters,
}: LibraryProps) {
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const backupInput = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return songs;
    return songs.filter((song) =>
      `${song.title} ${song.artist} ${song.meta}`.toLowerCase().includes(needle),
    );
  }, [songs, query]);

  return (
    <main className="library">
      <header className="library-hero">
        <div className="hero-top">
          <div className="brand-mark">SC</div>
          <button className="menu-button" onClick={() => setMenuOpen((value) => !value)} aria-label="Library options">
            ⋯
          </button>
        </div>
        <p className="eyebrow">YOUR STAGE SONGBOOK</p>
        <h1>Stage Chords</h1>
        <p className="intro">Pick a song, clip in, and let the page move with you.</p>

        {menuOpen ? (
          <div className="menu-sheet">
            <button
              onClick={() => {
                onExport();
                setMenuOpen(false);
              }}
            >
              Back up my songs
            </button>
            <button onClick={() => backupInput.current?.click()}>Restore from a backup</button>
            <button
              onClick={() => {
                onRestoreStarters();
                setMenuOpen(false);
              }}
            >
              Add back the starter songs
            </button>
            <input
              ref={backupInput}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onImportBackup(file);
                event.target.value = "";
                setMenuOpen(false);
              }}
            />
          </div>
        ) : null}
      </header>

      <section className="song-list" aria-label="Songs">
        <div className="library-actions">
          <input
            className="search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search songs"
            aria-label="Search songs"
          />
          <button className="add-button" onClick={onAdd}>
            <span aria-hidden="true">+</span> Add
          </button>
        </div>

        {notice ? <p className="notice">{notice}</p> : null}

        <div className="list-heading">
          <span>SET LIST</span>
          <span>
            {filtered.length || "—"} {filtered.length === 1 ? "SONG" : "SONGS"}
          </span>
        </div>

        {filtered.map((song, index) => (
          <div className="song-card" key={song.id}>
            <button className="song-open" onClick={() => onOpen(song.id)}>
              <span className="track-number">{String(index + 1).padStart(2, "0")}</span>
              <span className="track-copy">
                <strong>{song.title}</strong>
                {song.artist ? <small>{song.artist}</small> : null}
                {song.meta ? <em>{song.meta}</em> : null}
              </span>
              <span className="arrow" aria-hidden="true">
                →
              </span>
            </button>
            <button className="song-edit" onClick={() => onEdit(song.id)} aria-label={`Edit ${song.title}`}>
              Edit
            </button>
          </div>
        ))}

        {!filtered.length ? (
          <p className="empty">
            {songs.length
              ? "No songs match that search."
              : "Your songbook is empty. Tap Add to paste in your first chart."}
          </p>
        ) : null}
      </section>

      <footer className="library-footer">
        <span className={`status-dot ${offlineReady ? "saved" : ""}`} />
        {!isOnline ? "Working offline" : offlineReady ? "Saved for offline use" : "Saving for offline use…"}
      </footer>
    </main>
  );
}
