/** De onde vêm os lançamentos da conta. */
export enum AccountSource {
  MANUAL = 'manual',
  /** Vinculada a uma conta do Pluggy: os lançamentos chegam pela sincronização. */
  OPEN_FINANCE = 'open_finance',
}
