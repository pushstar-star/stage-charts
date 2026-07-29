"use client";

import { useMemo, useRef, useState } from "react";
import { isChordLine, isSectionLabel, isTabLine, parseImport } from "@/lib/chart.mjs";
import type { Song } from "@/lib/library";

type SongEditorProps = {
  song: Song | null;
  onSave: (draft: Omit<Song, "id"> & { id?: string }) => void;
  onDelete: (id: string) => void;
  onCancel: () => void;
};

const FILE_TYPES = ".txt,.text,.chordpro,.cho,.crd,.pro,.chopro,.md,text/plain";

export default function SongEditor({ song, onSave, onDelete, onCancel }: SongEditorProps) {
  const [title, setTitle] = useState(song?.title ?? "");
  const [artist, setArtist] = useState(song?.artist ?? "");
  const [meta, setMeta] = useState(song?.meta ?? "");
  const [content, setContent] = useState(song?.content ?? "");
  const [notice, setNotice] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const isNew = !song;

  /** Fill in whatever the chart itself tells us, without overwriting the user. */
  const applyParsed = (text: string, { force = false } = {}) => {
    const parsed = parseImport(text);
    if (parsed.title && (force || !title)) setTitle(parsed.title);
    if (parsed.artist && (force || !artist)) setArtist(parsed.artist);
    if (parsed.meta && (force || !meta)) setMeta(parsed.meta);
    setContent(parsed.content);
    return parsed;
  };

  const onPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const text = event.clipboardData.getData("text/plain");
    // Only take over a paste that is clearly a whole chart into an empty box —
    // otherwise ordinary editing pastes would get mangled.
    if (!text || content.trim() || text.split("\n").length < 4) return;
    event.preventDefault();
    const parsed = applyParsed(text);
    setNotice(
      parsed.title
        ? `Imported “${parsed.title}”. Check the details below.`
        : "Chart imported. Add a title and you're set.",
    );
  };

  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (!text.trim()) {
        setNotice("That file is empty.");
        return;
      }
      const parsed = applyParsed(text, { force: true });
      if (!parsed.title) {
        // Fall back to the filename, which is usually the song name.
        setTitle(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim());
      }
      setNotice(`Loaded ${file.name}.`);
    } catch {
      setNotice("Couldn't read that file.");
    } finally {
      event.target.value = "";
    }
  };

  const save = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setNotice("Give the song a title first.");
      return;
    }
    if (!content.trim()) {
      setNotice("Add some chords or lyrics first.");
      return;
    }
    onSave({
      id: song?.id,
      title: cleanTitle,
      artist: artist.trim(),
      meta: meta.trim(),
      content: content.replace(/\r\n?/g, "\n").replace(/\s+$/, ""),
      addedAt: song?.addedAt ?? Date.now(),
    });
  };

  const previewLines = useMemo(() => content.split("\n"), [content]);

  return (
    <main className="editor">
      <nav className="editor-nav">
        <button onClick={onCancel}>Cancel</button>
        <strong>{isNew ? "ADD SONG" : "EDIT SONG"}</strong>
        <button className="save" onClick={save}>
          Save
        </button>
      </nav>

      <div className="editor-body">
        {isNew ? (
          <section className="import-row">
            <button className="import-button" onClick={() => fileInput.current?.click()}>
              <span aria-hidden="true">↥</span> Import a file
            </button>
            <p>
              Or paste a chart straight into the box below — chord sheets from the web, ChordPro
              files, and plain text all work.
            </p>
            <input ref={fileInput} type="file" accept={FILE_TYPES} onChange={onFile} hidden />
          </section>
        ) : null}

        {notice ? <p className="notice">{notice}</p> : null}

        <label className="field">
          <span>TITLE</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Song title" />
        </label>

        <label className="field">
          <span>ARTIST</span>
          <input value={artist} onChange={(event) => setArtist(event.target.value)} placeholder="Artist" />
        </label>

        <label className="field">
          <span>CAPO / KEY</span>
          <input
            value={meta}
            onChange={(event) => setMeta(event.target.value)}
            placeholder="Capo 2 · Key G"
          />
        </label>

        <label className="field chart-field">
          <span>
            CHORDS &amp; LYRICS
            <button
              type="button"
              className="link-button"
              onClick={() => setShowPreview((value) => !value)}
            >
              {showPreview ? "Edit" : "Preview"}
            </button>
          </span>
          {showPreview ? (
            <div className="chart-preview lyrics" aria-label="Chart preview">
              {previewLines.map((line, index) => {
                const trimmed = line.trim();
                const section = isSectionLabel(trimmed);
                const tab = !section && isTabLine(trimmed);
                const chord = !section && !tab && isChordLine(trimmed);
                return (
                  <div
                    key={`${index}-${line}`}
                    className={`${section ? "section-label" : ""} ${chord ? "chord-line" : ""} ${tab ? "tab-line" : ""}`}
                  >
                    {line || " "}
                  </div>
                );
              })}
            </div>
          ) : (
            <textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              onPaste={onPaste}
              spellCheck={false}
              placeholder={"[Verse]\nG            C\nPaste or type your chart here"}
            />
          )}
        </label>

        {content.trim() ? (
          <button className="link-button reparse" onClick={() => applyParsed(content, { force: true })}>
            Re-detect formatting
          </button>
        ) : null}

        {!isNew && song ? (
          <div className="danger-zone">
            {confirmDelete ? (
              <>
                <p>Delete “{song.title}” from this device?</p>
                <div>
                  <button className="danger" onClick={() => onDelete(song.id)}>
                    Delete
                  </button>
                  <button className="link-button" onClick={() => setConfirmDelete(false)}>
                    Keep it
                  </button>
                </div>
              </>
            ) : (
              <button className="link-button danger-link" onClick={() => setConfirmDelete(true)}>
                Delete song
              </button>
            )}
          </div>
        ) : null}
      </div>
    </main>
  );
}
