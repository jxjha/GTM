export type Media = 'text' | 'image' | 'video';
export const MEDIA_LABEL: Record<Media, string> = { text: 'Text', image: 'Image', video: 'Video' };
export const ALL_MEDIA: Media[] = ['text', 'image', 'video'];

/** Platform-native formats collapse into the three buckets marketers actually compare. */
export function mediaOf(format: string): Media {
  const f = format.toUpperCase();
  if (['REEL', 'VIDEO', 'SHORT', 'AD_VIDEO'].includes(f)) return 'video';
  if (['IMAGE', 'CAROUSEL', 'CAROUSEL_ALBUM', 'DOCUMENT', 'PHOTO'].includes(f)) return 'image';
  return 'text';
}

/** Active media from the current format filter (empty filter = everything). */
export function activeMedia(formats: string[], allFormats: string[]): Set<Media> {
  if (formats.length === 0) return new Set(ALL_MEDIA);
  return new Set(allFormats.filter((f) => formats.includes(f)).map(mediaOf));
}

/** Toggle one bucket. Never leaves zero buckets; returns the formats filter ([] when all are on). */
export function toggleMedia(formats: string[], allFormats: string[], m: Media): string[] {
  const cur = activeMedia(formats, allFormats);
  if (cur.has(m)) cur.delete(m);
  else cur.add(m);
  if (cur.size === 0) return formats;
  if (ALL_MEDIA.every((x) => cur.has(x))) return [];
  return allFormats.filter((f) => cur.has(mediaOf(f)));
}
