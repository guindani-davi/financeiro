import type { AttachmentMimeType } from '@financeiro/shared';

/** Marcas do contêiner HEIF que indicam HEIC (fotos do iPhone). */
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']);

const EXTENSIONS: Readonly<Record<AttachmentMimeType, string>> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
};

/**
 * Tipo do arquivo pelo **conteúdo** (assinatura nos primeiros bytes), nunca pelo nome ou pelo
 * cabeçalho do upload, que o navegador ou um atacante controlam. `null` = tipo não permitido.
 */
export function detectFileType(content: Buffer): AttachmentMimeType | null {
  if (content.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'application/pdf';
  }
  if (content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (
    content.subarray(4, 8).toString('latin1') === 'ftyp' &&
    HEIC_BRANDS.has(content.subarray(8, 12).toString('latin1'))
  ) {
    return 'image/heic';
  }
  return null;
}

export function extensionOf(mimeType: AttachmentMimeType): string {
  return EXTENSIONS[mimeType];
}
