// Storage adapter. Phase 2 replaces the `LocalStorageAdapter` with an R2
// implementation. Pages and API routes import only the interface, so the
// swap is invisible to the rest of the app.

export interface StorageAdapter {
  /** Turn an internal key into a URL the browser can load. */
  urlFor(key: string): string;
  /**
   * In phase 2: produce a presigned PUT URL so the browser can upload
   * directly to R2. For now this throws, and `/api/upload` returns a friendly
   * "not implemented yet" response.
   */
  presignUpload(key: string, contentType: string): Promise<string>;
}

class LocalStorageAdapter implements StorageAdapter {
  urlFor(key: string): string {
    // The seed stores full URLs in `key` for convenience; once real uploads
    // land, `key` becomes an object path and we'll prepend the bucket URL.
    if (key.startsWith("http://") || key.startsWith("https://")) return key;
    return `/media/${key}`;
  }
  async presignUpload(): Promise<string> {
    throw new Error("Uploads land in phase 2. See DESIGN.md §6.");
  }
}

export const storage: StorageAdapter = new LocalStorageAdapter();
