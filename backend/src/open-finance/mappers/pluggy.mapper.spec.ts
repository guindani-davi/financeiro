import { AccountType, ConnectionStatus } from '@financeiro/shared';
import type { PluggyAccount, PluggyItem } from '../../pluggy/i.pluggy.client.js';
import {
  balanceInAppSign,
  connectionStatusOf,
  numberSuffix,
  suggestedAccountType,
} from './pluggy.mapper.js';

const account = (overrides: Partial<PluggyAccount>): PluggyAccount => ({
  id: 'acc',
  type: 'BANK',
  subtype: 'CHECKING_ACCOUNT',
  name: 'Conta',
  number: null,
  balance: 0,
  ...overrides,
});

const item = (overrides: Partial<PluggyItem>): PluggyItem => ({
  id: 'item',
  status: 'UPDATED',
  executionStatus: 'SUCCESS',
  consentExpiresAt: null,
  lastUpdatedAt: null,
  ...overrides,
});

const NOW = new Date('2026-11-23T12:00:00.000Z');

describe('pluggy.mapper', () => {
  it('sugere o tipo de conta pelo tipo do Pluggy', () => {
    expect(suggestedAccountType(account({ type: 'BANK' }))).toBe(AccountType.CHECKING);
    expect(suggestedAccountType(account({ type: 'CREDIT' }))).toBe(AccountType.CREDIT_CARD);
    expect(suggestedAccountType(account({ type: 'INVESTMENT' }))).toBeNull();
  });

  it('converte o saldo para centavos e inverte o sinal do cartão (G14)', () => {
    expect(balanceInAppSign(account({ type: 'BANK', balance: 1234.56 }))).toBe(123_456);
    expect(balanceInAppSign(account({ type: 'BANK', balance: -10.1 }))).toBe(-1_010);
    expect(balanceInAppSign(account({ type: 'CREDIT', balance: 789.1 }))).toBe(-78_910);
    // Ruído de ponto flutuante do JSON não vira centavo a mais.
    expect(balanceInAppSign(account({ balance: 0.1 + 0.2 }))).toBe(30);
  });

  it('mostra só os 4 últimos dígitos do número', () => {
    expect(numberSuffix(account({ number: '0001/12345-6' }))).toBe('3456');
    expect(numberSuffix(account({ number: null }))).toBe('');
  });

  it('deriva o status da conexão', () => {
    expect(connectionStatusOf(item({}), NOW)).toBe(ConnectionStatus.ACTIVE);
    expect(connectionStatusOf(item({ status: 'UPDATING' }), NOW)).toBe(ConnectionStatus.ACTIVE);
    expect(connectionStatusOf(item({ status: 'LOGIN_ERROR' }), NOW)).toBe(ConnectionStatus.ERROR);
    expect(connectionStatusOf(item({ status: 'OUTDATED' }), NOW)).toBe(ConnectionStatus.ERROR);
    expect(connectionStatusOf(item({ consentExpiresAt: '2026-11-01T00:00:00.000Z' }), NOW)).toBe(
      ConnectionStatus.EXPIRED,
    );
    expect(connectionStatusOf(item({ consentExpiresAt: '2027-11-01T00:00:00.000Z' }), NOW)).toBe(
      ConnectionStatus.ACTIVE,
    );
  });
});
