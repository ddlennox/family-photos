// Server-only storage writes. Imports fs + the AWS SDK, which must not
// leak into the client bundle — that's why this is a separate file from
// `lib/storage.ts`. The `server-only` import throws loudly if a client
// component ever pulls this in.

import "server-only";

import { S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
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
