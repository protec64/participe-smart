// Rules for the payment proof a customer attaches. The server checks them again.
export const PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
export const MAX_PROOF_BYTES = 10 * 1024 * 1024;
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';

/** Returns the reason a file cannot be used as a proof, or null when it can. */
export function proofProblem(file: { type: string; size: number }): string | null {
  if (!(PROOF_TYPES as readonly string[]).includes(file.type)) return 'Formato não aceite. Envie uma imagem JPG, PNG, WEBP ou um ficheiro PDF.';
  if (file.size <= 0) return 'O ficheiro está vazio. Escolha outro.';
  if (file.size > MAX_PROOF_BYTES) return 'O ficheiro tem mais de 10 MB. Escolha um ficheiro mais pequeno.';
  return null;
}

/** The exact amount as typed into a wallet, e.g. 39439 → "394.39". */
export function amountToType(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Large photos are reduced before upload so they travel quickly on slow mobile connections. */
export async function prepareProof(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= 1_500_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob && blob.size < file.size ? new File([blob], 'comprovativo.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}
