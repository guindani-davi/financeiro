import { ATTACHMENT_MAX_BYTES } from '@financeiro/shared';

/** Maior lado de uma foto depois de reduzida: legível para um comprovante e bem abaixo de 4 MB. */
const MAX_DIMENSION = 2048;
const QUALITIES = [0.85, 0.7, 0.55];

export class UploadTooLargeError extends Error {
  public constructor() {
    super('O arquivo passa de 4 MB. Reduza a foto ou envie um PDF menor.');
    this.name = 'UploadTooLargeError';
  }
}

/**
 * Prepara um comprovante para envio: fotos JPEG/PNG grandes viram JPEG de no máximo 2048 px
 * (o envio passa pela API, que aceita até 4 MB). PDF e HEIC vão como estão (o navegador não
 * decodifica HEIC); acima do limite, `UploadTooLargeError`.
 */
export async function prepareUpload(file: File): Promise<File> {
  const isResizable = file.type === 'image/jpeg' || file.type === 'image/png';
  if (!isResizable || file.size <= ATTACHMENT_MAX_BYTES / 2) {
    if (file.size > ATTACHMENT_MAX_BYTES) throw new UploadTooLargeError();
    return file;
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) {
    if (file.size > ATTACHMENT_MAX_BYTES) throw new UploadTooLargeError();
    return file;
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (const quality of QUALITIES) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    );
    if (blob && blob.size <= ATTACHMENT_MAX_BYTES) {
      const name = file.name.replace(/\.(png|jpe?g)$/i, '') + '.jpg';
      return new File([blob], name, { type: 'image/jpeg' });
    }
  }
  throw new UploadTooLargeError();
}
