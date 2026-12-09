import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Icon } from '../../shared/ui/icon';
import { BookBatchQueue, MAX_BATCH_PROCESSING, type BatchStatus } from './book-batch-queue';

const STATUS: Record<BatchStatus, { label: string; icon: string; tone: string; active?: boolean }> = {
  queued: { label: 'Na fila', icon: 'book-open', tone: 'waiting' },
  preparing: { label: 'Preparando foto', icon: 'loader-circle', tone: 'progress', active: true },
  recognizing: { label: 'Identificando livro', icon: 'loader-circle', tone: 'progress', active: true },
  saving: { label: 'Salvando livro', icon: 'loader-circle', tone: 'progress', active: true },
  saved: { label: 'Adicionado', icon: 'check', tone: 'success' },
  failed: { label: 'Falhou', icon: 'circle-exclamation-point', tone: 'failure' },
  unconfirmed: { label: 'Cadastro não confirmado', icon: 'circle-exclamation-point', tone: 'failure' },
};

@Component({
  selector: 'app-batch-log',
  imports: [Icon],
  templateUrl: './batch-log.html',
  styleUrl: './batch-log.scss',
})
export class BatchLog {
  protected readonly queue = inject(BookBatchQueue);
  protected readonly status = STATUS;
  protected readonly limit = MAX_BATCH_PROCESSING;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailsDialog');
  private readonly selection = signal<number | null>(null);
  protected readonly failedCover = signal<string | null>(null);
  protected readonly latest = computed(() => [...this.queue.items()].reverse());
  protected readonly selected = computed(() => this.queue.items().find(item => item.id === this.selection()));

  protected showDetails(id: number): void {
    this.failedCover.set(null);
    this.selection.set(id);
    this.dialog().nativeElement.showModal();
  }

  protected closeDetails(): void {
    this.dialog().nativeElement.close();
  }

  protected clearSelection(): void { this.selection.set(null); }
}
