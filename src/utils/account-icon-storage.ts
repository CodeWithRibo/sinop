import { Directory, File, Paths } from 'expo-file-system';

export async function persistAccountIcon(
  uri: string,
  _base64?: string | null,
  _mimeType?: string | null
): Promise<string> {
  const directory = new Directory(Paths.document, 'account-icons');
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });

  const source = new File(uri);
  const extension = source.extension || '.jpg';
  const destination = new File(directory, `account-icon-${Date.now()}${extension}`);
  await source.copy(destination);
  return destination.uri;
}
