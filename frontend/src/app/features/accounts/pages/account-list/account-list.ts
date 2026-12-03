import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideLandmark, LucidePlus } from '@lucide/angular';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { ACCOUNT_TYPE_GROUP_LABELS } from '../../../../ui/account-groups/account-groups';
import { AccountsStore } from '../../state/accounts.store';

@Component({
  selector: 'app-account-list',
  imports: [LucideLandmark, LucidePlus, RouterLink, MoneyPipe],
  templateUrl: './account-list.html',
})
export class AccountList {
  protected readonly store = inject(AccountsStore);
  protected readonly typeGroupLabels = ACCOUNT_TYPE_GROUP_LABELS;
  protected readonly errorMessageOf = errorMessageOf;

  protected toggleArchived(event: Event): void {
    this.store.showArchived((event.target as HTMLInputElement).checked);
  }
}
