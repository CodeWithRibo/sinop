import { Directory, File, Paths } from 'expo-file-system';

const QR_DIRECTORY_NAME = 'qr-codes';

function getQrDirectory(): Directory {
  const directory = new Directory(Paths.document, QR_DIRECTORY_NAME);
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
  return directory;
}

export async function persistReceiveQrImage(
  accountId: string,
  sourceUri: string,
  previousUri?: string | null
): Promise<string> {
  const directory = getQrDirectory();
  const source = new File(sourceUri);
  const rawExtension = source.extension || '.png';
  const extension = rawExtension.startsWith('.') ? rawExtension : `.${rawExtension}`;
  const destination = new File(directory, `wallet-${accountId}-${Date.now()}${extension}`);

  await source.copy(destination);

  if (previousUri && previousUri !== destination.uri) {
    await deleteReceiveQrFile(previousUri);
  }

  return destination.uri;
}

export async function deleteReceiveQrFile(uri: string | null | undefined): Promise<void> {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore cleanup errors for missing/external URIs
  }
}
