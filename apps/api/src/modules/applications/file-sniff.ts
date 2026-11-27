import type { ApplicationFileKind } from '@edu/shared';
import { sniffImage } from '../account/image-sniff';

export type FileType = { ext: string; mime: string };

/** Identify a file by its first bytes; the client's MIME type and file name are never trusted. */
export function sniffFile(buf: Buffer): FileType | null {
  const image = sniffImage(buf);
  if (image) return image;
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') return { ext: 'pdf', mime: 'application/pdf' };
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') {
    return buf.toString('ascii', 8, 10) === 'qt' ? { ext: 'mov', mime: 'video/quicktime' } : { ext: 'mp4', mime: 'video/mp4' };
  }
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0x1a45dfa3) return { ext: 'webm', mime: 'video/webm' };
  return null;
}

const ALLOWED: Record<ApplicationFileKind, readonly string[]> = {
  PHOTO: ['image/jpeg', 'image/png', 'image/webp'],
  CV: ['application/pdf'],
  CERTIFICATE: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
  PORTFOLIO: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
  SAMPLE_VIDEO: ['video/mp4', 'video/quicktime', 'video/webm'],
};

export const allowedFor = (kind: ApplicationFileKind, type: FileType | null) => !!type && ALLOWED[kind].includes(type.mime);

/** A display name only: no folders, control characters or very long names. */
export const safeFileName = (name: string | undefined, fallback: string) =>
  [...((name ?? '').split(/[\\/]/).pop() ?? '')]
    .filter((c) => c.charCodeAt(0) >= 0x20 && c.charCodeAt(0) !== 0x7f)
    .join('')
    .trim()
    .slice(0, 120) || fallback;
