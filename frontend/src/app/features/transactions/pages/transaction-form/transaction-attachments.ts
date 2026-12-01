import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { ATTACHMENT_MIME_TYPES, type Attachment } from '@financeiro/shared';
import { prepareUpload, UploadTooLargeError } from '../../../../core/files/prepare-upload';
import { errorMessageOf } from '../../../../core/http/api-error';
import { TransactionsStore } from '../../state/transactions.store';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';

const SIZE_FORMATTER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Comprovantes de um lançamento (UC-15): listar, enviar, baixar e excluir. Parte da página. */
@Component({
  selector: 'app-transaction-attachments',
  template: `
    <section
      class="card mt-6 max-w-3xl border border-base-300 bg-base-100 p-5 sm:p-6"
      aria-labelledby="attachments-title"
    >
      <div class="flex items-center justify-between gap-2">
        <h2 id="attachments-title" class="text-base font-medium">Comprovantes</h2>
        @if (canWrite()) {
          <label class="btn cursor-pointer" [class.opacity-60]="busy()">
            {{ busy() ? 'Enviando…' : 'Anexar' }}
            <input
              class="sr-only"
              type="file"
              [accept]="accept"
              [disabled]="busy()"
              (change)="upload($event)"
            />
          </label>
        }
      </div>

      @if (error(); as message) {
        <p class="alert alert-error alert-soft mt-3" role="alert">{{ message }}</p>
      }

      <ul class="mt-3 divide-y divide-base-300">
        @for (attachment of attachments(); track attachment.id) {
          <li class="flex items-center gap-2 py-2">
            <button
              class="link link-hover link-primary min-w-0 flex-1 truncate text-left"
              type="button"
              (click)="download(attachment)"
            >
              {{ attachment.fileName }}
            </button>
            <span class="shrink-0 text-xs text-muted">{{ size(attachment) }}</span>
            @if (canWrite()) {
              <button
                class="btn btn-ghost btn-sm shrink-0"
                type="button"
                [disabled]="busy()"
                (click)="remove(attachment)"
              >
                Excluir
              </button>
            }
          </li>
        } @empty {
          <li class="py-2 text-sm text-muted">Nenhum comprovante</li>
        }
      </ul>
      @if (canWrite()) {
        <p class="mt-2 text-xs text-muted">
          PDF ou foto (JPG, PNG, HEIC), até 4 MB. Fotos grandes são reduzidas antes do envio.
        </p>
      }
    </section>
  `,
})
export class TransactionAttachments {
  private readonly confirm = inject(ConfirmService);
  private readonly store = inject(TransactionsStore);

  public readonly transactionId = input.required<string>();
  public readonly canWrite = input(false);

  protected readonly accept = ATTACHMENT_MIME_TYPES.join(',');
  protected readonly attachments = signal<Attachment[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  public constructor() {
    effect(() => {
      const id = this.transactionId();
      untracked(() => void this.load(id));
    });
  }

  protected size(attachment: Attachment): string {
    const bytes = attachment.sizeBytes;
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    return kb < 1024 ? `${SIZE_FORMATTER.format(kb)} KB` : `${SIZE_FORMATTER.format(kb / 1024)} MB`;
  }

  protected async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    await this.run(async () => {
      await this.store.uploadAttachment(this.transactionId(), await prepareUpload(file));
      await this.load(this.transactionId());
    });
  }

  protected async download(attachment: Attachment): Promise<void> {
    // Abre a aba já no clique (o navegador bloqueia janelas abertas depois de um await).
    const tab = window.open('', '_blank');
    await this.run(async () => {
      const { url } = await this.store.attachmentDownload(attachment);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    });
    if (this.error()) tab?.close();
  }

  protected async remove(attachment: Attachment): Promise<void> {
    if (!(await this.confirm.ask(`Excluir o comprovante "${attachment.fileName}"?`, 'Excluir')))
      return;
    await this.run(async () => {
      await this.store.archiveAttachment(attachment);
      await this.load(this.transactionId());
    });
  }

  private async load(transactionId: string): Promise<void> {
    try {
      this.attachments.set(await this.store.listAttachments(transactionId));
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error) {
      this.error.set(error instanceof UploadTooLargeError ? error.message : errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}
