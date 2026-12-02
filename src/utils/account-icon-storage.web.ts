export async function persistAccountIcon(
  _uri: string,
  base64?: string | null,
  mimeType?: string | null
): Promise<string> {
  if (!base64) throw new Error('The selected image could not be saved for web use.');
  return `data:${mimeType ?? 'image/jpeg'};base64,${base64}`;
}
