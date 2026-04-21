"use client";

import { useState } from "react";

export default function UploadDropzone() {
  const [files, setFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const list = e.target.files;
    if (!list) return;
    setFiles(Array.from(list));
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    setFiles(Array.from(e.dataTransfer.files));
  }

  return (
    <div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={
          "block border-2 border-dashed rounded-3xl p-10 md:p-16 text-center cursor-pointer transition " +
          (dragOver
            ? "border-accent bg-paper-soft"
            : "border-ink-300 hover:border-ink-500 bg-paper")
        }
      >
        <input
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={onChange}
          className="sr-only"
        />
        <div className="text-lg md:text-xl font-medium text-ink-900">
          Drag photos & videos here
        </div>
        <div className="text-sm text-ink-500 mt-2">
          or tap to pick from your phone
        </div>
      </label>

      {files.length > 0 && (
        <div className="mt-8">
          <div className="text-sm text-ink-500 mb-3">
            {files.length} {files.length === 1 ? "file" : "files"} selected
          </div>
          <ul className="space-y-2">
            {files.map((f) => (
              <li
                key={f.name + f.size}
                className="flex items-center justify-between rounded-xl bg-paper-soft px-4 py-3 text-sm"
              >
                <span className="truncate pr-3">{f.name}</span>
                <span className="text-ink-500 tabular-nums shrink-0">
                  {(f.size / 1024 / 1024).toFixed(1)} MB
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-6 rounded-2xl bg-paper-soft p-4 text-sm text-ink-500 leading-relaxed">
            Uploads aren&rsquo;t wired up in the starter — that&rsquo;s phase 2
            of the build plan. Once Cloudflare R2 is connected, these files
            will upload directly from the browser.
          </div>
        </div>
      )}
    </div>
  );
}
