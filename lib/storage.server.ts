// Server-only storage writes. Imports fs + the AWS SDK, which must not
// leak into the client bundle — that's why this is a separate file from
// `lib/storage.ts`. The `server-only` import throws loudly if a client
// component ever pulls this in.

import "server-only";

import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createReadStream } from "fs";
import type { Readable } from "stream";

interface R2Env {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

let cachedClient: S3Client | null = null;
let cachedEnv: R2Env | null = null;

function env(): R2Env {
  if (cachedEnv) return cachedEnv;
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error(
      "R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, " +
        "R2_SECRET_ACCESS_KEY, R2_BUCKET."
    );
  }
  cachedEnv = { accountId, accessKeyId, secretAccessKey, bucket };
  return cachedEnv;
}

function client(): S3Client {
  if (cachedClient) return cachedClient;
  const e = env();
  cachedClient = new S3Client({
    region: "auto",
    endpoint: `https://${e.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: e.accessKeyId,
      secretAccessKey: e.secretAccessKey,
    },
  });
  return cachedClient;
}

/** Stream any Readable to R2 under the given key. */
export async function putStream(
  key: string,
  body: Readable,
  contentType: string
): Promise<void> {
  const e = env();
  const upload = new Upload({
    client: client(),
    params: {
      Bucket: e.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    },
    // 8MB parts, up to 4 in flight — conservative for Render Starter RAM.
    partSize: 8 * 1024 * 1024,
    queueSize: 4,
  });
  await upload.done();
}

/** Upload a local file (used for ffmpeg-produced thumbnails). */
export async function putFile(
  key: string,
  localPath: string,
  contentType: string
): Promise<void> {
  await putStream(key, createReadStream(localPath), contentType);
}

// ---------------------------------------------------------------------------
// Phase 3: direct-to-R2 multipart uploads.
//
// These helpers let the browser PUT bytes straight to R2 using short-lived
// presigned URLs, bypassing the Render proxy entirely. The flow is:
//
//   client                   server                R2
//   ──────                   ──────                ──
//   /upload-init     ─▶     CreateMultipart     ─▶  (returns UploadId)
//                           presign all parts
//                    ◀─     {uploadId, partUrls[]}
//   PUT part1 ─────────────────────────────────▶  (returns ETag)
//   PUT part2 ─────────────────────────────────▶  …parallel
//   …
//   /upload-complete ─▶     CompleteMultipart   ─▶  (assembles object)
//                           createMedia()
//
// Why 16MB parts: R2/S3 require ≥5MB per part (except last) and cap total
// parts at 10,000. 16MB gives ~160 parts for a 2.5GB video — small enough
// for fast retries, large enough to amortize HTTPS overhead.
// ---------------------------------------------------------------------------

export const MULTIPART_PART_SIZE = 16 * 1024 * 1024;
export const MULTIPART_MAX_PARTS = 10_000;

/** Begin a multipart upload. Returns the R2-assigned UploadId. */
export async function createMultipartUpload(
  key: string,
  contentType: string
): Promise<string> {
  const e = env();
  const res = await client().send(
    new CreateMultipartUploadCommand({
      Bucket: e.bucket,
      Key: key,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );
  if (!res.UploadId) throw new Error("R2 did not return an UploadId");
  return res.UploadId;
}

/** Presign a single UploadPart URL (browser does a PUT to it). */
export async function presignUploadPart(
  key: string,
  uploadId: string,
  partNumber: number,
  expiresInSec = 6 * 60 * 60 // 6h — enough for a slow 5GB upload
): Promise<string> {
  const cmd = new UploadPartCommand({
    Bucket: env().bucket,
    Key: key,
    UploadId: uploadId,
    PartNumber: partNumber,
  });
  return getSignedUrl(client(), cmd, { expiresIn: expiresInSec });
}

/** Presign a single PutObject URL (used for the tiny client-side thumbnail). */
export async function presignPut(
  key: string,
  contentType: string,
  expiresInSec = 30 * 60
): Promise<string> {
  const cmd = new PutObjectCommand({
    Bucket: env().bucket,
    Key: key,
    ContentType: contentType,
    CacheControl: "public, max-age=31536000, immutable",
  });
  return getSignedUrl(client(), cmd, { expiresIn: expiresInSec });
}

/** Complete the multipart upload — R2 assembles the parts into the final object. */
export async function completeMultipartUpload(
  key: string,
  uploadId: string,
  parts: { PartNumber: number; ETag: string }[]
): Promise<void> {
  await client().send(
    new CompleteMultipartUploadCommand({
      Bucket: env().bucket,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: {
        Parts: [...parts].sort((a, b) => a.PartNumber - b.PartNumber),
      },
    })
  );
}

/** Abort a multipart upload — call on client cancel/failure to free R2 storage. */
export async function abortMultipartUpload(
  key: string,
  uploadId: string
): Promise<void> {
  await client().send(
    new AbortMultipartUploadCommand({
      Bucket: env().bucket,
      Key: key,
      UploadId: uploadId,
    })
  );
}

// ---------------------------------------------------------------------------
// Deletes
//
// Used by /api/media/[id] (DELETE) and the album-delete flow. We treat R2
// failures as non-fatal: the DB row is the source of truth, so an orphaned
// object is annoying-but-recoverable, whereas a stuck DB row would actively
// confuse the UI. Callers should still log failures so we can sweep them up.
// ---------------------------------------------------------------------------

/** Delete a single object. Resolves even if the key didn't exist. */
export async function deleteObject(key: string): Promise<void> {
  await client().send(
    new DeleteObjectCommand({
      Bucket: env().bucket,
      Key: key,
    })
  );
}

/**
 * Delete many objects in a single round-trip. R2 caps DeleteObjects at 1000
 * keys per call — we chunk to be safe. Returns nothing; check server logs if
 * something goes wrong. Used by album delete to clean up all media at once.
 */
export async function deleteObjects(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const e = env();
  const c = client();
  for (let i = 0; i < keys.length; i += 1000) {
    const chunk = keys.slice(i, i + 1000);
    await c.send(
      new DeleteObjectsCommand({
        Bucket: e.bucket,
        Delete: {
          Objects: chunk.map((Key) => ({ Key })),
          Quiet: true,
        },
      })
    );
  }
}
