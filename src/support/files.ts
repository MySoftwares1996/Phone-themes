import { Directory, File } from 'expo-file-system';

/** A tree address ends in "primary%3ADocuments": the folder's own name is the last part of it. */
function folderName(uri: string) {
  try {
    return decodeURIComponent(uri.replace(/\/+$/, '')).split(/[/:]/).filter(Boolean).pop() ?? 'your folder';
  } catch {
    return 'your folder';
  }
}

/** The phone's Documents. Android begins at the top of its memory by itself, where its "Use this folder" stays grey. */
const DOCUMENTS = 'content://com.android.externalstorage.documents/document/primary%3ADocuments';

/**
 * Android asks for a folder and the text is written there. Null when the person backed out. `first`: nothing was ever saved, so
 * it begins in Documents; after that Android begins where the last one went.
 */
export async function saveTextFile(name: string, text: string, first = false): Promise<{ folder: string } | null> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync(first ? DOCUMENTS : undefined);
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
