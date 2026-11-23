/** Arquivos no bucket privado de comprovantes. Só os services de anexos usam. */
export abstract class IStorageService {
  public abstract upload(path: string, content: Buffer, contentType: string): Promise<void>;

  public abstract remove(path: string): Promise<void>;

  /** URL de download válida por `expiresInSeconds`; o navegador baixa com `downloadName`. */
  public abstract createSignedUrl(
    path: string,
    expiresInSeconds: number,
    downloadName: string,
  ): Promise<string>;
}
