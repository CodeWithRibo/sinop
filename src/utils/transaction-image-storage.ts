import { Directory, File, Paths } from 'expo-file-system';

export async function persistTransactionImage(uri: string): Promise<string> {
  const directory = new Directory(Paths.document, 'transaction-images');
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });

  const source = new File(uri);
  const extension = source.extension || '.jpg';
  const destination = new File(directory, `transaction-image-${Date.now()}${extension}`);
  await source.copy(destination);
  return destination.uri;
}
