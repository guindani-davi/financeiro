import { AccountType } from '@financeiro/shared';
import { MY_CARD } from '../../../testing/fake-transactions.api';
import { TransactionsMapper } from './transactions.mapper';

describe('TransactionsMapper', () => {
  it('a conta mantém os dias do cartão (a competência da compra depende deles)', () => {
    const json = JSON.parse(JSON.stringify(MY_CARD));
    const account = TransactionsMapper.toAccount(json);
    expect(account.type).toBe(AccountType.CREDIT_CARD);
    expect([account.closingDay, account.dueDay]).toEqual([3, 10]);
  });
});
