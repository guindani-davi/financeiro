import type { SafeUser } from '@financeiro/shared';
import type { RequestContext } from '../../auth/models/request-context.js';

export abstract class IUsersController {
  public abstract getMe(context: RequestContext): Promise<SafeUser>;
}
