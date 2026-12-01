import type { Appearance, SafeUser } from '@financeiro/shared';
import type { SaveAppearanceBodyDTO } from '../dtos/appearance.dtos.js';
import type { RequestContext } from '../../auth/models/request-context.js';

export abstract class IUsersController {
  public abstract list(): Promise<SafeUser[]>;

  public abstract getMe(context: RequestContext): Promise<SafeUser>;

  public abstract getMyAppearance(context: RequestContext): Promise<Appearance>;

  public abstract saveMyAppearance(
    context: RequestContext,
    body: SaveAppearanceBodyDTO,
  ): Promise<Appearance>;
}
