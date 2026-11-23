import { detectFileType } from './file-signature.js';

describe('detectFileType', () => {
  it('reconhece PDF, JPEG, PNG e HEIC pelos primeiros bytes', () => {
    expect(detectFileType(Buffer.from('%PDF-1.7\n...'))).toBe('application/pdf');
    expect(detectFileType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]))).toBe('image/jpeg');
    expect(
      detectFileType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])),
    ).toBe('image/png');
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic0000')]);
    expect(detectFileType(heic)).toBe('image/heic');
  });

  it('recusa o que não é comprovante, mesmo com nome ou tipo enganosos', () => {
    expect(detectFileType(Buffer.from('<html><script>alert(1)</script>'))).toBeNull();
    expect(detectFileType(Buffer.from('GIF89a'))).toBeNull();
    expect(detectFileType(Buffer.from('PK\u0003\u0004'))).toBeNull();
    expect(detectFileType(Buffer.alloc(0))).toBeNull();
  });
});
