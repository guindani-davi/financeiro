/** Criptografia simétrica de segredos de terceiros (Client Secret do Pluggy). 04, 16.3. */
export abstract class ICipher {
  /** Devolve `v1:<iv>:<tag>:<cifrado>` (base64url). */
  public abstract encrypt(plaintext: string): string;

  public abstract decrypt(encrypted: string): string;
}
