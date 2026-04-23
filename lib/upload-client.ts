// Client-side upload pipeline. Pairs with /api/upload-init,
// /api/upload-complete, /api/upload-abort.
//
// Flow per file:
//   1. Probe locally — pull dimensions, duration (for video), and
//      generate a JPEG thumbnail if we can. All browser-only APIs
//      (createImageBitmap / <video> + canvas); no server round-trip.
//   2. POST /api/upload-init to get a multipart uploadId + presigned PUT
//      URLs for every part (and a presigned PUT for the thumb, if any).
//   3. PUT each chunk of the file directly to R2, in parallel (4 at a
//      time). Collect the ETag from each response header.
//   4. PUT the thumb blob to its own presigned URL (runs in parallel
//      with the main upload).
//   5. POST /api/upload-complete with the parts list + metadata —
//      the server finalizes and inserts the media row.
//
// Thumbnails: generated client-side so the server never has to download
// the video to extract a frame. Falls back to "no thumb" if the browser
// can't decode the file (e.g. HEVC on Firefox). The grid has a reasonable
// fallback (gradient + play icon), so a missing thumb isn't fatal.

export interface UploadResult {
  /** Throws on failure — either returns void on success or rejects. */
}

export interface ProbeResult {
  width: number;
  height: number;
  durationSec?: number;
  thumbBlob?: Blob;
}

export interface InitResponse {
  key: string;
  uploadId: string;
  totalParts: number;
  partSize: number;
  partUrls: string[];
  thumbKey: string | null;
  thumbPutUrl: string | null;
}

// ---------------------------------------------------------------------------
// Probing
// ---------------------------------------------------------------------------

/**
 * Return width/height/duration + a client-generated JPEG thumbnail for a file.
 * All fields are best-effort — on decode failure we return 0×0 with no thumb.
 */
export async function probe(file: File): Promise<ProbeResult> {
  if (file.type.startsWith("image/")) {
    try {
      return await probeImage(file);
    } catch {
      return { width: 0, height: 0 };
    }
  }
  if (file.type.startsWith("video/")) {
    try {
      return await probeVideo(file);
    } catch {
      return { width: 0, height: 0 };
    }
  }
  return { width: 0, height: 0 };
}

async function probeImage(file: File): Promise<ProbeResult> {
  // createImageBitmap works for JPEG/PNG/WebP/GIF on all modern browsers.
  // HEIC/HEIF are hit-or-miss: Safari supports it, Chrome/Firefox don't.
  // When it fails we just return 0×0 and no thumb — the main upload still
  // succeeds, the grid just falls back to no-thumb display.
  const bitmap = await createImageBitmap(file);
  const thumbBlob = await bitmapToJpeg(bitmap, 1280, 0.85);
  const out: ProbeResult = {
    width: bitmap.width,
    height: bitmap.height,
    thumbBlob,
  };
  bitmap.close();
  return out;
}

function probeVideo(file: File): Promise<ProbeResult> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    const url = URL.createObjectURL(file);
    video.src = url;

    let settled = false;
    const cleanup = () => URL.revokeObjectURL(url);
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    video.onerror = () => fail(new Error("video decode failed"));
    video.onloadedmetadata = () => {
      // Seek to ~1s in, or the halfway point for sub-1s clips.
      const target = Math.min(1, (video.duration || 0) / 2 || 0);
      // Assigning currentTime triggers the "seeked" event below.
      try {
        video.currentTime = target;
      } catch {
        fail(new Error("video seek failed"));
      }
    };
    video.onseeked = () => {
      if (settled) return;
      try {
        const canvas = document.createElement("canvas");
        const maxSide = 1280;
        const scale = Math.min(
          1,
          maxSide / Math.max(video.videoWidth || 1, video.videoHeight || 1)
        );
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return fail(new Error("no 2d context"));
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (settled) return;
            settled = true;
            cleanup();
            if (!blob) return reject(new Error("toBlob failed"));
            resolve({
              width: video.videoWidth,
              height: video.videoHeight,
              durationSec: Math.round(video.duration || 0),
              thumbBlob: blob,
            });
          },
          "image/jpeg",
          0.85
        );
      } catch (err) {
        fail(err instanceof Error ? err : new Error("thumbnail draw failed"));
      }
    };
  });
}

async function bitmapToJpeg(
  bitmap: ImageBitmap,
  maxSide: number,
  quality: number
): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.drawImage(bitmap, 0, 0, w, h);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      "image/jpeg",
      quality
    );
  });
}

// ---------------------------------------------------------------------------
// Direct-to-R2 PUT helpers
// ---------------------------------------------------------------------------

/** PUT a single chunk to a presigned URL. Returns the ETag R2 gives back.
 *  Throws if the response didn't include an ETag (usually means CORS
 *  ExposeHeaders isn't configured — see r2-cors.json). */
function putPart(
  url: string,
  blob: Blob,
  onProgressDelta: (deltaBytes: number) => void,
  signal?: AbortSignal
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    let lastLoaded = 0;
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      onProgressDelta(e.loaded - lastLoaded);
      lastLoaded = e.loaded;
    };
    xhr.onload = () => {
      // Flush any remaining bytes in case progress skipped the final event.
      if (lastLoaded < blob.size) onProgressDelta(blob.size - lastLoaded);
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(`Part upload failed (${xhr.status})`));
        return;
      }
      const etag =
        xhr.getResponseHeader("etag") || xhr.getResponseHeader("ETag");
      if (!etag) {
        reject(
          new Error(
            "R2 did not expose the ETag header. Check bucket CORS: ExposeHeaders must include ETag."
          )
        );
        return;
      }
      resolve(etag);
    };
    xhr.onerror = () => reject(new Error("Network error uploading part"));
    xhr.onabort = () => reject(new Error("Upload aborted"));
    if (signal) {
      if (signal.aborted) {
        xhr.abort();
        return;
      }
      signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }
    xhr.send(blob);
  });
}

function putBlob(
  url: string,
  blob: Blob,
  contentType: string,
  onProgressDelta: (deltaBytes: number) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    let lastLoaded = 0;
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      onProgressDelta(e.loaded - lastLoaded);
      lastLoaded = e.loaded;
    };
    xhr.onload = () => {
      if (lastLoaded < blob.size) onProgressDelta(blob.size - lastLoaded);
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`PUT failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.onabort = () => reject(new Error("Aborted"));
    if (signal) {
      if (signal.aborted) {
        xhr.abort();
        return;
      }
      signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }
    xhr.send(blob);
  });
}

// ---------------------------------------------------------------------------
// Top-level orchestrator
// ---------------------------------------------------------------------------

/**
 * Upload one file end-to-end: probe → init → parallel PUTs → complete.
 * `onProgressDelta` is called with incremental byte counts during the
 * upload (including the thumbnail) — the caller sums these across files.
 */
export async function uploadFile(opts: {
  file: File;
  albumId: string;
  onProgressDelta: (deltaBytes: number) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const { file, albumId, onProgressDelta, signal } = opts;

  // 1. Probe
  const { width, height, durationSec, thumbBlob } = await probe(file);

  // 2. Init
  const initRes = await fetch("/api/upload-init", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      albumId,
      filename: file.name,
      contentType: file.type || "application/octet-stream",
      size: file.size,
      hasThumbnail: !!thumbBlob,
    }),
    signal,
  });
  if (!initRes.ok) {
    const err = await initRes.json().catch(() => ({}));
    throw new Error(err.error || `Init failed (${initRes.status})`);
  }
  const init = (await initRes.json()) as InitResponse;

  // 3+4. Thumb upload runs in parallel with part uploads.
  const thumbPromise =
    thumbBlob && init.thumbPutUrl
      ? putBlob(init.thumbPutUrl, thumbBlob, "image/jpeg", onProgressDelta, signal).catch(
          (err) => {
            // Thumb failure shouldn't lose the main upload. Log for future
            // debugging but let the finalize still run.
            console.warn("thumb upload failed", err);
          }
        )
      : Promise.resolve();

  // Part uploads — 4 in flight at a time. More than ~6 and browsers start
  // queueing anyway (per-origin HTTPS connection cap).
  const parts: { PartNumber: number; ETag: string }[] = [];
  const concurrency = 4;
  let nextPartIndex = 0;
  let firstError: Error | null = null;

  async function worker() {
    while (true) {
      if (firstError) return;
      const i = nextPartIndex++;
      if (i >= init.partUrls.length) return;
      const start = i * init.partSize;
      const end = Math.min(file.size, start + init.partSize);
      const chunk = file.slice(start, end);
      try {
        const etag = await putPart(init.partUrls[i], chunk, onProgressDelta, signal);
        parts.push({ PartNumber: i + 1, ETag: etag });
      } catch (err) {
        firstError ??= err instanceof Error ? err : new Error(String(err));
        return;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  await thumbPromise;

  if (firstError) {
    // Client-side abort so R2 releases the partial parts right away.
    abortUpload(init.key, init.uploadId).catch(() => {});
    throw firstError;
  }

  // 5. Complete
  const takenAt = file.lastModified
    ? new Date(file.lastModified).toISOString()
    : undefined;

  const completeRes = await fetch("/api/upload-complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      albumId,
      key: init.key,
      uploadId: init.uploadId,
      parts,
      filename: file.name,
      contentType: file.type || "application/octet-stream",
      width,
      height,
      durationSec,
      thumbKey: init.thumbKey,
      takenAt,
    }),
    signal,
  });
  if (!completeRes.ok) {
    const err = await completeRes.json().catch(() => ({}));
    abortUpload(init.key, init.uploadId).catch(() => {});
    throw new Error(err.error || `Complete failed (${completeRes.status})`);
  }
}

async function abortUpload(key: string, uploadId: string): Promise<void> {
  await fetch("/api/upload-abort", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, uploadId }),
    keepalive: true, // survives page-unload
  });
}
