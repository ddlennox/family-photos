// The two entities in the whole app. See DESIGN.md §4.

export type AlbumSection = "holidays" | "events" | "general" | "random";

export interface Album {
  id: string;
  title: string;
  year: number;
  section: AlbumSection;
  coverMediaId: string | null;
  createdAt: string; // ISO timestamp
  updatedAt: string;
}

export type MediaType = "image" | "video";

export interface Media {
  id: string;
  albumId: string;
  type: MediaType;
  /** Storage key — in phase 2 this is the R2 object key. In the starter
   *  it's just a full URL to a placeholder image. */
  key: string;
  /** Optional thumbnail key/url. Falls back to `key` when absent. */
  thumbKey?: string;
  width: number;
  height: number;
  /** EXIF "date taken" when available, else upload time. ISO string. */
  takenAt: string;
  uploadedAt: string;
  durationSec?: number; // videos only
}

export const SECTION_LABELS: Record<AlbumSection, string> = {
  holidays: "Holidays",
  events: "Events",
  general: "General",
  random: "Videos & Random",
};

export const SECTION_ORDER: AlbumSection[] = [
  "holidays",
  "events",
  "general",
  "random",
];
