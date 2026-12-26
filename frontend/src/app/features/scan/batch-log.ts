import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import type { Book } from '../../core/api/library.models';
import { BookEditor, type BookEditorSave } from '../../shared/book-editor/book-editor';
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
  imports: [Icon, BookEditor],
  templateUrl: './batch-log.html',
  styleUrl: './batch-log.scss',
})
export class BatchLog {
  readonly detailsDisabled = input(false);
  readonly emptyMessage = input('Bipe um ISBN ou selecione fotos para começar.');
  protected readonly queue = inject(BookBatchQueue);
  protected readonly status = STATUS;
  protected readonly limit = MAX_BATCH_PROCESSING;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailsDialog');
  private readonly selection = signal<number | null>(null);
  protected readonly failedCover = signal<string | null>(null);
  protected readonly latest = computed(() => [...this.queue.items()].reverse());
  protected readonly selected = computed(() => this.queue.items().find(item => item.id === this.selection()));
  protected readonly editingBook = signal<Book | null>(null);
  protected readonly notice = signal('');
  readonly dialogOpen = computed(() => this.selection() !== null || this.editingBook() !== null);

  protected showDetails(id: number): void {
    if (this.detailsDisabled() || this.dialogOpen()) return;
    this.notice.set('');
    this.failedCover.set(null);
    this.selection.set(id);
    this.dialog().nativeElement.showModal();
  }

  protected closeDetails(): void {
    this.dialog().nativeElement.close();
  }

  protected clearSelection(): void { this.selection.set(null); }

  protected editBook(book: Book): void {
    this.editingBook.set(book);
    this.closeDetails();
  }

  protected bookUpdated({ book, categoryNames }: BookEditorSave): void {
    this.queue.updateSavedBook(book, categoryNames);
    this.editingBook.set(null);
    this.notice.set('Livro atualizado.');
  }
}
