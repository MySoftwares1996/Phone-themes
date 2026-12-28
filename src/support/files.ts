// expo-file-system comes inside expo itself, so it is already in the installed APK. Listing it in package.json would
// move it, change the native fingerprint and cut the phone off from over-the-air updates: import it where it is.
import { Directory, File } from 'expo/node_modules/expo-file-system';

/** A tree address ends in "primary%3ADocuments": the folder's own name is the last part of it. */
function folderName(uri: string) {
  try {
    return decodeURIComponent(uri.replace(/\/+$/, '')).split(/[/:]/).filter(Boolean).pop() ?? 'your folder';
  } catch {
    return 'your folder';
  }
}

/** Android asks for a folder and the text is written there. Null when the person backed out. */
export async function saveTextFile(name: string, text: string): Promise<{ folder: string } | null> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (/cancel/i.test(String((e as Error)?.message ?? e))) return null;
    throw e;
  }
  folder.createFile(name, 'application/json').write(text);
  return { folder: folderName(folder.uri) };
}

/** Android's own file picker; the chosen file's text, or null when nothing was chosen. */
export async function pickTextFile(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain', 'application/octet-stream'] });
  return picked.canceled ? null : await picked.result.text();
}
