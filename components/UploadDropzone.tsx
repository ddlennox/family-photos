"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Album, SECTION_LABELS } from "@/lib/types";

interface Props {
  albums: Album[];
  preselectedAlbumId: string | null;
}

type Status = "idle" | "uploading" | "success" | "error";

export default function UploadDropzone({ albums, preselectedAlbumId }: Props) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [albumId, setAlbumId] = useState<string>(
    preselectedAlbumId ?? albums[0]?.id ?? ""
  );
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState(0); // 0..1
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Group albums by year for a cleaner <select>.
  const grouped = useMemo(() => {
    const byYear = new Map<number, Album[]>();
    for (const a of albums) {
      if (!byYear.has(a.year)) byYear.set(a.year, []);
      byYear.get(a.year)!.push(a);
    }
    return Array.from(byYear.entries()).sort(([a], [b]) => b - a);
  }, [albums]);

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const list = e.target.files;
    if (!list) return;
    setFiles(Array.from(list));
    setStatus("idle");
    setErrorMsg(null);
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    setFiles(Array.from(e.dataTransfer.files));
    setStatus("idle");
    setErrorMsg(null);
  }

  function removeFile(idx: number) {
    setFiles((f) => f.filter((_, i) => i !== idx));
  }

  async function submit() {
    if (!albumId) {
      setErrorMsg("Pick an album first.");
      setStatus("error");
      return;
    }
    if (files.length === 0) return;

    const form = new FormData();
    form.append("albumId", albumId);
    for (const f of files) form.append("file", f, f.name);

    setStatus("uploading");
    setProgress(0);
    setErrorMsg(null);

    // XHR (not fetch) because it's the only way to get upload progress on
    // the request body. Fetch's ReadableStream upload progress isn't
    // widely supported yet (esp. on iOS Safari).
    await new Promise<void>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/upload");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setProgress(e.loaded / e.total);
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          setStatus("success");
          const selected = albums.find((a) => a.id === albumId);
          // Redirect to the album so the new photos show up immediately.
          if (selected) {
            router.push(`/years/${selected.year}/${selected.id}`);
            router.refresh();
          } else {
            router.refresh();
          }
        } else {
          try {
            const data = JSON.parse(xhr.responseText);
            setErrorMsg(data.error || "Upload failed");
          } catch {
            setErrorMsg(`Upload failed (${xhr.status})`);
          }
          setStatus("error");
        }
        resolve();
      };
      xhr.onerror = () => {
        setErrorMsg("Network error — try again");
        setStatus("error");
        resolve();
      };
      xhr.send(form);
    });
  }

  const hasAlbums = albums.length > 0;
  const totalMB = files.reduce((acc, f) => acc + f.size, 0) / 1024 / 1024;
  const disabled = status === "uploading";

  return (
    <div>
      {/* Album picker */}
      {hasAlbums ? (
        <label className="block mb-6">
          <span className="text-sm text-ink-500 block mb-2">Album</span>
          <select
            value={albumId}
            onChange={(e) => setAlbumId(e.target.value)}
            disabled={disabled}
            className="w-full rounded-xl border border-ink-200 bg-paper px-4 py-3 text-base text-ink-900 focus:outline-none focus:ring-2 focus:ring-accent/40 disabled:opacity-50"
          >
            {grouped.map(([year, yearAlbums]) => (
              <optgroup key={year} label={String(year)}>
                {yearAlbums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} — {SECTION_LABELS[a.section]}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      ) : (
        <div className="mb-6 rounded-2xl bg-paper-soft p-5 text-sm text-ink-700">
          No albums yet. <a href="/years" className="underline">Create one</a> first, then come back.
        </div>
      )}

      {/* Dropzone */}
      <label
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => !disabled && onDrop(e)}
        className={
          "block border-2 border-dashed rounded-3xl p-10 md:p-16 text-center transition " +
          (disabled
            ? "border-ink-200 bg-paper-soft cursor-not-allowed"
            : dragOver
            ? "border-accent bg-paper-soft cursor-pointer"
            : "border-ink-300 hover:border-ink-500 bg-paper cursor-pointer")
        }
      >
        <input
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={onChange}
          disabled={disabled}
          className="sr-only"
        />
        <div className="text-lg md:text-xl font-medium text-ink-900">
          Drag photos & videos here
        </div>
        <div className="text-sm text-ink-500 mt-2">
          or tap to pick from your phone
        </div>
      </label>

      {/* Selected files list */}
      {files.length > 0 && (
        <div className="mt-8">
          <div className="text-sm text-ink-500 mb-3">
            {files.length} {files.length === 1 ? "file" : "files"} selected ·{" "}
            {totalMB.toFixed(1)} MB
          </div>
          <ul className="space-y-2">
            {files.map((f, i) => (
              <li
                key={f.name + f.size + i}
                className="flex items-center justify-between rounded-xl bg-paper-soft px-4 py-3 text-sm"
              >
                <span className="truncate pr-3">{f.name}</span>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-ink-500 tabular-nums">
                    {(f.size / 1024 / 1024).toFixed(1)} MB
                  </span>
                  {!disabled && (
                    <button
                      type="button"
                      onClick={() => removeFile(i)}
                      aria-label="Remove"
                      className="text-ink-500 hover:text-ink-900"
                    >
                      ×
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {/* Progress / action */}
          {status === "uploading" ? (
            <div className="mt-6">
              <div className="h-2 rounded-full bg-paper-soft overflow-hidden">
                <div
                  className="h-full bg-accent transition-[width] duration-200"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
              <div className="mt-2 text-sm text-ink-500 text-center">
                Uploading… {Math.round(progress * 100)}%
                {progress >= 1 && " · processing on server"}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={!hasAlbums || !albumId}
              className="mt-6 w-full md:w-auto md:px-10 py-4 rounded-2xl bg-ink-900 text-paper text-base font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-ink-700 transition"
            >
              Upload {files.length} {files.length === 1 ? "file" : "files"}
            </button>
          )}

          {status === "error" && errorMsg && (
            <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-900">
              {errorMsg}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
