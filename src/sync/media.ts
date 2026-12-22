import { Directory, File, Paths } from 'expo-file-system';

import { localSql } from './local';
import { supabase } from './supabase';

const BUCKET = 'exercise-media';
const PREFIX = 'storage:';

const contentType = (name: string) =>
  /\.(mp4|m4v)$/i.test(name) ? 'video/mp4' : /\.mov$/i.test(name) ? 'video/quicktime' : /\.png$/i.test(name) ? 'image/png' : 'image/jpeg';

/** Own photos and films live here under their file name; iOS may move the whole container on an update, so no full paths are kept. */
export function mediaFile(uri: string) {
  const dir = new Directory(Paths.document, 'media');
  dir.create({ idempotent: true });
  return new File(dir, uri.split(/[/:]/).pop()!);
}

/** A displayable uri if this phone has the file. Takes "local:<file>", "storage:<household>/<file>" and older "file:///…" values. */
export function localMedia(uri: string): string | null {
  const file = mediaFile(uri);
  return file.exists ? file.uri : null;
}

/**
 * Before a push: own photos and films not uploaded yet go to the household's private folder,
 * and the exercise then points at "storage:<household>/<file>". This phone keeps using its local copy.
 */
export async function uploadPendingMedia(householdId: string) {
  if (!supabase) return;
  const rows = await localSql.all<{ id: string; media_uri: string }>("SELECT id, media_uri FROM exercises WHERE media_uri LIKE 'local:%' OR media_uri LIKE 'file:%'");
  for (const r of rows) {
    const file = mediaFile(r.media_uri);
    if (!file.exists) {
      // Nothing left to show or send; clearing it lets the exercise itself sync.
      await localSql.run('UPDATE exercises SET media_uri = NULL, client_updated_at = ? WHERE id = ? AND media_uri = ?', [Date.now(), r.id, r.media_uri]);
      continue;
    }
    const path = `${householdId}/${file.name}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, await file.bytes(), { contentType: contentType(path), upsert: true });
    if (error) throw error;
    await localSql.run('UPDATE exercises SET media_uri = ?, client_updated_at = ? WHERE id = ? AND media_uri = ?', [PREFIX + path, Date.now(), r.id, r.media_uri]);
  }
}

/** A displayable local uri for an exercise's media; downloads a file shared by the other phone once. */
export async function resolveMedia(uri: string): Promise<string | null> {
  const local = localMedia(uri);
  if (local || !supabase || !uri.startsWith(PREFIX)) return local;
  const path = uri.slice(PREFIX.length);
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
  if (error || !data) return null;
  // Downloaded aside first, so an interrupted download never passes for the finished file.
  const dest = mediaFile(uri);
  const part = new File(Paths.cache, dest.name);
  if (part.exists) part.delete();
  await (await File.downloadFileAsync(data.signedUrl, part)).copy(dest);
  return dest.uri;
}
