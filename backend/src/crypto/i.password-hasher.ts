import type { PlainPassword } from '@financeiro/shared';

/** Hash e verificação de senhas. */
export abstract class IPasswordHasher {
  public abstract hash(password: PlainPassword): Promise<string>;

  public abstract compare(password: PlainPassword, hashedPassword: string): Promise<boolean>;

  /**
   * Gasta o mesmo tempo de uma verificação real. Usado quando o e-mail não existe,
   * para que o tempo de resposta não revele quais e-mails estão cadastrados.
   */
  public abstract simulateCompare(password: PlainPassword): Promise<void>;
}
