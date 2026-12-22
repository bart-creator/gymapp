import { Directory, File, Paths } from 'expo-file-system';

import { getMeta, setMeta } from './engine';
import { localSql } from './local';
import { supabase } from './supabase';

const BUCKET = 'exercise-media';
const PREFIX = 'storage:';

const contentType = (name: string) =>
  /\.(mp4|m4v)$/i.test(name) ? 'video/mp4' : /\.mov$/i.test(name) ? 'video/quicktime' : /\.png$/i.test(name) ? 'image/png' : 'image/jpeg';

/**
 * Before a push: own photos and films still pointing at a local file go to the household's private folder,
 * and the exercise then points at "storage:<household>/<file>". This phone keeps using its local copy.
 */
export async function uploadPendingMedia(householdId: string) {
  if (!supabase) return;
  const rows = await localSql.all<{ id: string; media_uri: string }>("SELECT id, media_uri FROM exercises WHERE media_uri LIKE 'file:%'");
  for (const r of rows) {
    const file = new File(r.media_uri);
    if (!file.exists) continue;
    const path = `${householdId}/${r.media_uri.split('/').pop()}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, await file.bytes(), { contentType: contentType(path), upsert: true });
    if (error) throw error;
    await setMeta(localSql, `media:${path}`, r.media_uri);
    await localSql.run('UPDATE exercises SET media_uri = ?, client_updated_at = ? WHERE id = ? AND media_uri = ?', [PREFIX + path, Date.now(), r.id, r.media_uri]);
  }
}

/** A displayable local uri for an exercise's media; downloads a file shared by the other phone once. */
export async function resolveMedia(uri: string): Promise<string | null> {
  if (!uri.startsWith(PREFIX)) return uri;
  const path = uri.slice(PREFIX.length);
  const cached = await getMeta(localSql, `media:${path}`);
  if (cached && new File(cached).exists) return cached;
  if (!supabase) return null;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
  if (error || !data) return null;
  const dir = new Directory(Paths.document, 'media');
  dir.create({ idempotent: true });
  const dest = new File(dir, path.split('/').pop()!);
  if (dest.exists) dest.delete();
  const file = await File.downloadFileAsync(data.signedUrl, dest);
  await setMeta(localSql, `media:${path}`, file.uri);
  return file.uri;
}
