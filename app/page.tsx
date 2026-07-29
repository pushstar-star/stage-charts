"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Library from "./Library";
import Player from "./Player";
import SongEditor from "./SongEditor";
import {
  exportLibrary,
  fetchStarterSongs,
  hasSeeded,
  markSeeded,
  mergeStarters,
  parseBackup,
  readLibrary,
  uniqueId,
  writeLibrary,
  type Song,
} from "@/lib/library";

type View = "library" | "player" | "editor";

export default function Home() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [view, setView] = useState<View>("library");
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [offlineReady, setOfflineReady] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  // Where to return after the editor closes: the set list, or the song itself.
  const editorReturn = useRef<View>("library");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const saved = readLibrary();
      if (saved.length || hasSeeded()) {
        if (!cancelled) {
          setSongs(saved);
          setReady(true);
        }
        return;
      }

      // First launch on this device: seed from the bundled starter songs.
      try {
        const starters = await fetchStarterSongs();
        if (cancelled) return;
        setSongs(starters);
        writeLibrary(starters);
        markSeeded();
      } catch {
        if (!cancelled) setSongs([]);
      } finally {
        if (!cancelled) setReady(true);
      }
    };

    load();

    setIsOnline(navigator.onLine);
    const online = () => setIsOnline(true);
    const offline = () => setIsOnline(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => setOfflineReady(true))
        .catch(() => setOfflineReady(false));
    }

    return () => {
      cancelled = true;
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);

  /** Single writer for the library, so storage and state never drift apart. */
  const commit = useCallback((next: Song[], message = "") => {
    setSongs(next);
    if (!writeLibrary(next)) {
      setNotice("Couldn't save to this device — storage is full or blocked.");
      return false;
    }
    setNotice(message);
    return true;
  }, []);

  const currentIndex = songs.findIndex((song) => song.id === currentId);
  const currentSong = currentIndex >= 0 ? songs[currentIndex] : null;
  const editingSong = songs.find((song) => song.id === editingId) ?? null;

  const openSong = (id: string) => {
    setCurrentId(id);
    setView("player");
    setNotice("");
    window.scrollTo({ top: 0 });
  };

  const stepSong = (offset: number) => {
    if (!songs.length || currentIndex < 0) return;
    const next = (currentIndex + offset + songs.length) % songs.length;
    setCurrentId(songs[next].id);
  };

  const openEditor = (id: string | null, from: View) => {
    editorReturn.current = from;
    setEditingId(id);
    setView("editor");
    setNotice("");
    window.scrollTo({ top: 0 });
  };

  const closeEditor = () => {
    setEditingId(null);
    setView(editorReturn.current === "player" && currentId ? "player" : "library");
  };

  const saveSong = (draft: Omit<Song, "id"> & { id?: string }) => {
    if (draft.id) {
      const next = songs.map((song) => (song.id === draft.id ? { ...song, ...draft, id: draft.id } : song));
      if (!commit(next, "Saved.")) return;
      setEditingId(null);
      setView(editorReturn.current === "player" ? "player" : "library");
      return;
    }

    const song: Song = { ...draft, id: uniqueId(draft.title, songs) };
    if (!commit(songs.concat(song), `Added “${song.title}”.`)) return;
    setEditingId(null);
    setCurrentId(song.id);
    setView("player");
  };

  const deleteSong = (id: string) => {
    const removed = songs.find((song) => song.id === id);
    const next = songs.filter((song) => song.id !== id);
    if (!commit(next, removed ? `Deleted “${removed.title}”.` : "")) return;
    if (currentId === id) setCurrentId(null);
    setEditingId(null);
    setView("library");
  };

  const downloadBackup = () => {
    const blob = new Blob([exportLibrary(songs)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `stage-chords-${stamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice(`Backed up ${songs.length} ${songs.length === 1 ? "song" : "songs"}.`);
  };

  const importBackup = async (file: File) => {
    try {
      const restored = parseBackup(await file.text());
      // Restoring adds what's missing rather than replacing what's here, so a
      // backup can never wipe out songs added since it was made.
      const merged = mergeStarters(songs, restored);
      const added = merged.length - songs.length;
      commit(merged, added ? `Restored ${added} ${added === 1 ? "song" : "songs"}.` : "Those songs are already here.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn't read that backup.");
    }
  };

  const restoreStarters = async () => {
    try {
      const starters = await fetchStarterSongs();
      const merged = mergeStarters(songs, starters);
      const added = merged.length - songs.length;
      commit(merged, added ? `Added back ${added} starter ${added === 1 ? "song" : "songs"}.` : "All starter songs are already here.");
    } catch {
      setNotice("Couldn't load the starter songs — try again when you're online.");
    }
  };

  if (!ready) {
    return (
      <main className="library">
        <div className="library-hero">
          <div className="brand-mark">SC</div>
          <p className="eyebrow">LOADING YOUR SONGBOOK</p>
        </div>
      </main>
    );
  }

  if (view === "editor") {
    return (
      <SongEditor song={editingSong} onSave={saveSong} onDelete={deleteSong} onCancel={closeEditor} />
    );
  }

  if (view === "player" && currentSong) {
    return (
      <Player
        song={currentSong}
        index={currentIndex}
        total={songs.length}
        onBack={() => {
          setView("library");
          window.scrollTo({ top: 0 });
        }}
        onStep={stepSong}
        onEdit={() => openEditor(currentSong.id, "player")}
      />
    );
  }

  return (
    <Library
      songs={songs}
      offlineReady={offlineReady}
      isOnline={isOnline}
      notice={notice}
      onOpen={openSong}
      onAdd={() => openEditor(null, "library")}
      onEdit={(id) => openEditor(id, "library")}
      onExport={downloadBackup}
      onImportBackup={importBackup}
      onRestoreStarters={restoreStarters}
    />
  );
}
