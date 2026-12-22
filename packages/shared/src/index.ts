export type {
  ApiErrorResponse,
  ApiResponse,
  PaginatedResponse,
} from './common/api/api-response.js';
export { DomainExceptionCode } from './common/api/domain-exception-code.enum.js';
export { Money } from './common/value-objects/money.js';
export { ReferenceMonth } from './common/value-objects/reference-month.js';

export {
  CLIENT_HEADER_NAME,
  CLIENT_HEADER_VALUE,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from './auth/dtos/auth.dto.js';
export type {
  CompletePasswordResetBody,
  LoginBody,
  PlainPassword,
  SessionResponse,
  StartPasswordResetBody,
} from './auth/dtos/auth.dto.js';

export { SafeUser } from './users/models/safe-user.model.js';

export { Institution } from './institutions/models/institution.model.js';
export { INSTITUTION_NAME_MAX_LENGTH } from './institutions/dtos/institution.dto.js';
export type {
  CreateInstitutionBody,
  UpdateInstitutionBody,
} from './institutions/dtos/institution.dto.js';

export { AccountType } from './accounts/enums/account-type.enum.js';
export { Account } from './accounts/models/account.model.js';
export { ACCOUNT_NICKNAME_MAX_LENGTH } from './accounts/dtos/account.dto.js';
export type { CreateAccountBody, UpdateAccountBody } from './accounts/dtos/account.dto.js';

export { CategoryKind } from './categories/enums/category-kind.enum.js';
export { Category } from './categories/models/category.model.js';
export { Subcategory } from './categories/models/subcategory.model.js';
export { CATEGORY_NAME_MAX_LENGTH } from './categories/dtos/category.dto.js';
export type {
  CreateCategoryBody,
  CreateSubcategoryBody,
  ReorderCategoriesBody,
  ReorderSubcategoriesBody,
  UpdateCategoryBody,
  UpdateSubcategoryBody,
} from './categories/dtos/category.dto.js';

export {
  AdjustmentDirection,
  TransactionType,
} from './transactions/enums/transaction-type.enum.js';
export type { ManualTransactionType } from './transactions/enums/transaction-type.enum.js';
export { Transaction, TransactionItem } from './transactions/models/transaction.model.js';
export {
  INSTALLMENTS_MAX,
  TRANSACTION_DESCRIPTION_MAX_LENGTH,
  TRANSACTION_ITEM_NOTES_MAX_LENGTH,
  TRANSACTION_ITEMS_MAX,
  TRANSACTIONS_PAGE_LIMIT_MAX,
} from './transactions/dtos/transaction.dto.js';
export type {
  CreateTransactionBody,
  ListTransactionsQuery,
  TransactionListResponse,
  ReclassifySubcategoryBody,
  ReclassifySubcategoryResponse,
  TransactionItemBody,
  UpdateTransactionBody,
} from './transactions/dtos/transaction.dto.js';

export { Transfer } from './transfers/models/transfer.model.js';
export type { CreateTransferBody, UpdateTransferBody } from './transfers/dtos/transfer.dto.js';

export {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_MIME_TYPES,
  Attachment,
} from './attachments/models/attachment.model.js';
export type {
  AttachmentDownload,
  AttachmentMimeType,
} from './attachments/models/attachment.model.js';

export type {
  CategoryTotal,
  DashboardReceivables,
  MonthDashboard,
  SubcategoryTotal,
} from './dashboard/models/month-dashboard.model.js';

export { CardBillStatus } from './cards/models/card-summary.model.js';
export type { CardBill, CardSummary, InstallmentPlan } from './cards/models/card-summary.model.js';
export { addMonthsToDate, cardBillDates, cardBillMonth } from './cards/card-cycle.js';
export {
  CardCompetence,
  type CardCompetenceSetting,
  cardCompetenceMonth,
  type SaveCardCompetenceBody,
} from './cards/card-competence.js';
export { InvestmentMovementKind } from './investments/models/investment.model.js';
export type {
  InvestmentAccountDetail,
  InvestmentBalance,
  InvestmentMonth,
  InvestmentMovement,
  InvestmentSnapshot,
  InvestmentsOverview,
} from './investments/models/investment.model.js';
export type {
  CreateInvestmentMovementBody,
  SaveInvestmentSnapshotBody,
} from './investments/dtos/investment.dto.js';

export {
  COMMITMENT_MAX_REMINDER_DAYS,
  COMMITMENT_NAME_MAX_LENGTH,
  CommitmentAmountType,
  OCCURRENCE_NOTES_MAX_LENGTH,
  OccurrenceDisplayStatus,
  OccurrenceStatus,
  PaymentMethod,
} from './commitments/models/commitment.model.js';
export type {
  Commitment,
  CommitmentAmount,
  CommitmentOccurrence,
  OccurrenceSuggestion,
} from './commitments/models/commitment.model.js';
export type {
  CreateCommitmentBody,
  DismissOccurrenceSuggestionBody,
  ReopenOccurrenceBody,
  SettleOccurrenceBody,
  SkipOccurrenceBody,
  UpdateCommitmentBody,
  UpdateOccurrenceBody,
} from './commitments/dtos/commitment.dto.js';

export { BudgetMode, BudgetSource } from './budget/models/budget.model.js';
export type {
  BudgetCategoryMonth,
  BudgetIncomeMonth,
  BudgetLine,
  BudgetMonth,
  BudgetSubcategoryRealized,
  BudgetTotals,
  UpcomingBill,
} from './budget/models/budget.model.js';
export type {
  SaveBudgetLineBody,
  SaveBudgetOverrideBody,
  SetBudgetModeBody,
} from './budget/dtos/budget.dto.js';

export { AllowanceKind } from './allowances/models/allowance.model.js';
export type {
  AllocationCandidate,
  AllowanceAllocation,
  AllowanceMonth,
  AllowanceSpending,
  AllowanceSummary,
  AllowanceVersion,
  PersonAllowance,
} from './allowances/models/allowance.model.js';
export type {
  CreateAllowanceAllocationBody,
  SaveAllowanceBody,
} from './allowances/dtos/allowance.dto.js';
export { RESERVE_PERCENT_SCALE, ReserveShareKind } from './reserves/models/reserve.model.js';
export { HistoryAction, HistoryKind } from './history/models/history.model.js';
export type { HistoryChange, HistoryEvent } from './history/models/history.model.js';
export { REPORT_MAX_MONTHS, REPORT_SHARED_OWNER } from './reports/dtos/report.dto.js';
export type { PeriodReportQuery } from './reports/dtos/report.dto.js';
export type {
  IncomeSource,
  PeriodReport,
  ReportMonthTotals,
  ReportSeries,
} from './reports/models/report.model.js';
export { FinancingPrepaymentMode } from './financing/models/financing.model.js';
export type {
  FinancingContract,
  FinancingInstallment,
  FinancingPaymentCandidate,
  FinancingPrepayment,
  FinancingSummary,
  ProjectedInstallment,
} from './financing/models/financing.model.js';
export type {
  CreateFinancingPrepaymentBody,
  SaveFinancingContractBody,
  SaveFinancingInstallmentBody,
} from './financing/dtos/financing.dto.js';
export type {
  Reserve,
  ReserveLink,
  ReserveMonth,
  ReserveProgress,
  ReserveSummary,
} from './reserves/models/reserve.model.js';
export type {
  AddReserveLinkBody,
  CreateReserveBody,
  EndReserveLinkBody,
  UpdateReserveBody,
} from './reserves/dtos/reserve.dto.js';

export {
  NOTIFICATION_EMAIL_DEFAULTS,
  NotificationType,
} from './notifications/models/notification.model.js';
export type {
  AppNotification,
  NotificationList,
  NotificationPreference,
} from './notifications/models/notification.model.js';
export type { SaveNotificationPreferencesBody } from './notifications/dtos/notification.dto.js';

export {
  PERSON_NAME_MAX_LENGTH,
  PERSON_NOTES_MAX_LENGTH,
  PERSON_PIX_KEY_MAX_LENGTH,
} from './people/models/person.model.js';
export type { Person } from './people/models/person.model.js';
export type { CreatePersonBody, UpdatePersonBody } from './people/dtos/person.dto.js';
export type { SplitShare } from './transactions/models/transaction.model.js';

export { RefundLinkKind } from './refunds/models/refund.model.js';
export type {
  OpenShare,
  RefundDetail,
  RefundLink,
  RefundLinkBody,
  RefundPurchaseItem,
} from './refunds/models/refund.model.js';
export { REFUND_LINKS_MAX } from './refunds/dtos/refund.dto.js';
export type { SaveRefundLinksBody } from './refunds/dtos/refund.dto.js';

export type {
  PersonReceivable,
  PersonReceivableDetail,
  PersonRefundEntry,
  ReceivablesSummary,
  RefundWriteOff,
} from './receivables/models/receivable.model.js';
export { WRITE_OFF_REASON_MAX_LENGTH } from './receivables/dtos/receivable.dto.js';
export type { ApplyCreditResponse, CreateWriteOffBody } from './receivables/dtos/receivable.dto.js';

export { BudgetScope } from './budget/models/budget.model.js';

export { DAISY_THEME_NAMES, DAISY_THEMES } from './appearance/daisy-themes.js';
export type { DaisyTheme, ThemeColorScheme } from './appearance/daisy-themes.js';
export {
  DEFAULT_APPEARANCE,
  findDaisyTheme,
  resolveTheme,
  ThemeMode,
} from './appearance/appearance.js';
export type { Appearance, SaveAppearanceBody } from './appearance/appearance.js';
