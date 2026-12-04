import { Directory, Paths } from 'expo-file-system';

export function clearFinanceImageStorage(): void {
  for (const directoryName of ['transaction-images', 'account-icons']) {
    const directory = new Directory(Paths.document, directoryName);
    if (directory.exists) directory.delete();
  }
}
