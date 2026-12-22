import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

const MAX_BYTES = 20 * 1024 * 1024; // chapter 13: 20 MB per file

export const isVideo = (uri: string) => /\.(mp4|mov|m4v)$/i.test(uri);

/** Lets the user pick a photo or video and keeps a copy inside the app, so it works offline. */
export async function pickExerciseMedia(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.8 });
  const asset = res.canceled ? null : res.assets[0];
  if (!asset) return null;
  if (asset.fileSize && asset.fileSize > MAX_BYTES) {
    Alert.alert('Plik jest za duży', 'Wybierz zdjęcie lub film do 20 MB. Krótszy film zwykle się mieści.');
    return null;
  }
  const dir = new Directory(Paths.document, 'media');
  dir.create({ idempotent: true });
  const ext = asset.uri.split('.').pop()?.toLowerCase() ?? (asset.type === 'video' ? 'mp4' : 'jpg');
  const dest = new File(dir, `${randomUUID()}.${ext}`);
  await new File(asset.uri).copy(dest);
  return dest.uri;
}
