// Video thumbnail helper. After a video lands in R2 we still have it on disk
// in /tmp (the upload handler writes a local copy first); ffmpeg pulls a
// single frame out at the 1-second mark and writes a JPEG next to it.
//
// Uses the statically-linked ffmpeg binary bundled by `ffmpeg-static` so the
// Render build doesn't need a separate apt-get install.

import ffmpegPath from "ffmpeg-static";
import ffmpeg from "fluent-ffmpeg";
import { stat } from "fs/promises";
import { dirname, basename } from "path";

if (ffmpegPath) ffmpeg.setFfmpegPath(ffmpegPath as unknown as string);

export interface ThumbnailResult {
  path: string;
  width: number;
  height: number;
}

/**
 * Extract a 1280px-wide JPEG thumbnail from a video. Returns the local path
 * + actual thumbnail dimensions (so the grid can size tiles correctly).
 */
export async function extractVideoThumbnail(
  videoPath: string
): Promise<ThumbnailResult> {
  // Confirm the input exists before handing it to ffmpeg — the error it
  // throws otherwise is cryptic ("ffmpeg exited with code 1").
  await stat(videoPath);

  const thumbName = basename(videoPath, /\.[^.]+$/.exec(videoPath)?.[0] ?? "") + ".thumb.jpg";
  const thumbPath = `${dirname(videoPath)}/${thumbName}`;

  await new Promise<void>((resolve, reject) => {
    ffmpeg(videoPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      // -ss 1 : seek to 1s in
      // -frames:v 1 : grab exactly one frame
      // scale=1280:-2 : resize to 1280 wide, keep AR (even height)
      .outputOptions([
        "-ss",
        "1",
        "-frames:v",
        "1",
        "-vf",
        "scale=1280:-2",
        "-q:v",
        "3", // mjpeg quality ~85
      ])
      .output(thumbPath)
      .run();
  });

  // Probe the thumb for its actual dimensions — -2 rounding means we don't
  // know the height ahead of time.
  const meta = await probe(thumbPath);
  return { path: thumbPath, width: meta.width, height: meta.height };
}

/** Probe a local media file and return width/height/duration. */
export function probe(
  filePath: string
): Promise<{ width: number; height: number; durationSec: number }> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, data) => {
      if (err) return reject(err);
      const v = data.streams.find((s) => s.codec_type === "video");
      if (!v || !v.width || !v.height) {
        return reject(new Error("no video stream"));
      }
      resolve({
        width: v.width,
        height: v.height,
        durationSec: Math.round(Number(data.format.duration ?? 0)),
      });
    });
  });
}
