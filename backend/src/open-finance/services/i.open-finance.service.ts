import type {
  CreateConnectionBody,
  OpenFinanceConnection,
  PluggyCredentialsStatus,
  ProviderAccount,
  SaveConnectionLinksBody,
  SavePluggyCredentialsBody,
  UpdateConnectionBody,
} from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

/**
 * Credenciais e conexões do Open Finance (UC-20). Cada usuário só vê e altera as próprias (G8):
 * a conexão de outra pessoa responde 404.
 */
export abstract class IOpenFinanceService {
  public abstract getCredentials(context: RequestContext): Promise<PluggyCredentialsStatus>;

  /** Testa no Pluggy antes de gravar; o secret é cifrado e nunca volta. */
  public abstract saveCredentials(
    body: SavePluggyCredentialsBody,
    context: RequestContext,
  ): Promise<PluggyCredentialsStatus>;

  public abstract listConnections(context: RequestContext): Promise<OpenFinanceConnection[]>;

  public abstract createConnection(
    body: CreateConnectionBody,
    context: RequestContext,
  ): Promise<OpenFinanceConnection>;

  public abstract updateConnection(
    id: string,
    body: UpdateConnectionBody,
    context: RequestContext,
  ): Promise<OpenFinanceConnection>;

  /** Lidas na hora do Pluggy, com o vínculo atual de cada uma. */
  public abstract listProviderAccounts(
    id: string,
    context: RequestContext,
  ): Promise<ProviderAccount[]>;

  /** Grava os vínculos (G9) e devolve as contas do banco já com eles. */
  public abstract saveLinks(
    id: string,
    body: SaveConnectionLinksBody,
    context: RequestContext,
  ): Promise<ProviderAccount[]>;
}
