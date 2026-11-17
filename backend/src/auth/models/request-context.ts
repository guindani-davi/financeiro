/** Quem está fazendo a requisição. Criado pelo `JwtGuard` e entregue pelo `@CurrentUser()`. */
export class RequestContext {
  public constructor(public readonly userId: string) {}
}
