/** Tipos de aviso (UC-38). */
export enum NotificationType {
  /** Conta da casa prevista a N dias do vencimento. */
  COMMITMENT_DUE_SOON = 'commitment_due_soon',
  COMMITMENT_OVERDUE = 'commitment_overdue',
  /** Conta "informada a cada mês" ainda sem valor, perto do vencimento. */
  COMMITMENT_INPUT_NEEDED = 'commitment_input_needed',
  /** Fatura fechada e não paga a 3 dias do vencimento. */
  CARD_BILL_DUE_SOON = 'card_bill_due_soon',
  /** Último dia do mês: caixinha sem retrato no mês (UC-64). */
  INVESTMENT_SNAPSHOT_MISSING = 'investment_snapshot_missing',
}

/** Se cada tipo vai por e-mail quando a pessoa não escolheu (UC-38). */
export const NOTIFICATION_EMAIL_DEFAULTS: Readonly<Record<NotificationType, boolean>> = {
  [NotificationType.COMMITMENT_DUE_SOON]: true,
  [NotificationType.COMMITMENT_OVERDUE]: true,
  [NotificationType.COMMITMENT_INPUT_NEEDED]: true,
  [NotificationType.CARD_BILL_DUE_SOON]: true,
  [NotificationType.INVESTMENT_SNAPSHOT_MISSING]: true,
};

/** Aviso da central (nunca cita conteúdo privado, G20). */
export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  /** Rota do app sobre o assunto (ex.: `/planning/commitments`). */
  link: string;
  createdAt: string;
  readAt: string | null;
  /** O assunto se resolveu (conta paga, fatura paga...). */
  resolvedAt: string | null;
}

export interface NotificationList {
  /** Os mais recentes primeiro. */
  items: AppNotification[];
  /** Não lidos e ainda não resolvidos. */
  unreadCount: number;
}

export interface NotificationPreference {
  type: NotificationType;
  email: boolean;
}
