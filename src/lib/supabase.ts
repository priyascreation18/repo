import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const configured = Boolean(url && key);
export const supabase = createClient(url || 'http://localhost:54321', key || 'missing');

export const ART_BUCKET = 'artwork-images';
export const REF_BUCKET = 'custom-art-references';
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_BYTES = 5 * 1024 * 1024;

export function checkImage(f: File): string | null {
  if (!TYPES[f.type]) return `${f.name}: use a JPG, PNG or WEBP image.`;
  if (f.size > MAX_BYTES) return `${f.name}: must be 5 MB or smaller.`;
  return null;
}

/** Uploads all files or none. Returns storage paths. */
export async function uploadImages(bucket: string, folder: string, files: File[]): Promise<string[]> {
  const done: string[] = [];
  for (const f of files) {
    const path = `${folder}/${uid()}.${TYPES[f.type]}`;
    const { error } = await supabase.storage.from(bucket).upload(path, f, { contentType: f.type, upsert: false });
    if (error) {
      if (done.length) await supabase.storage.from(bucket).remove(done);
      throw new Error(`Could not upload ${f.name}: ${error.message}`);
    }
    done.push(path);
  }
  return done;
}

export const artUrl = (path: string) => supabase.storage.from(ART_BUCKET).getPublicUrl(path).data.publicUrl;

/** Unique name for files and channels. Unlike crypto.randomUUID, this also works over plain http on a local network. */
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
