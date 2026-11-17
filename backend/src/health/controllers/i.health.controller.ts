export interface HealthStatus {
  status: 'ok';
}

export abstract class IHealthController {
  public abstract check(): HealthStatus;
}
