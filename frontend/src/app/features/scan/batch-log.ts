import { Component, computed, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, map, switchMap } from 'rxjs';
import { LibraryApi } from '../../core/api/library-api';
import type { Book } from '../../core/api/library.models';
import { requestMessage } from '../../core/api/request-state';
import { BookCoverUpload } from '../../shared/book-editor/book-cover-upload';
import { BookEditor, type BookEditorSave } from '../../shared/book-editor/book-editor';
import { Icon } from '../../shared/ui/icon';
import { BookBatchQueue, MAX_BATCH_PROCESSING, type BatchStatus } from './book-batch-queue';

const STATUS: Record<BatchStatus, { label: string; icon: string; tone: string; active?: boolean }> = {
  queued: { label: 'Na fila', icon: 'book-open', tone: 'waiting' },
  preparing: { label: 'Preparando foto', icon: 'loader-circle', tone: 'progress', active: true },
  recognizing: { label: 'Identificando livro', icon: 'loader-circle', tone: 'progress', active: true },
  'uploading-cover': { label: 'Enviando capa', icon: 'loader-circle', tone: 'progress', active: true },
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
  private readonly covers = inject(BookCoverUpload);
  private readonly api = inject(LibraryApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly status = STATUS;
  protected readonly limit = MAX_BATCH_PROCESSING;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailsDialog');
  private readonly selection = signal<number | null>(null);
  protected readonly failedThumbnails = signal<Record<number, string>>({});
  protected readonly failedCover = signal<string | null>(null);
  protected readonly coverUploading = signal(false);
  protected readonly coverUpdated = signal(false);
  protected readonly coverError = signal('');
  protected readonly latest = computed(() => [...this.queue.items()].reverse());
  protected readonly selected = computed(() => this.queue.items().find(item => item.id === this.selection()));
  protected readonly editingBook = signal<Book | null>(null);
  protected readonly notice = signal('');
  readonly dialogOpen = computed(() => this.selection() !== null || this.editingBook() !== null);

  protected thumbnailFailed(id: number, url: string): void {
    this.failedThumbnails.update(failed => ({ ...failed, [id]: url }));
  }

  protected showDetails(id: number): void {
    if (this.detailsDisabled() || this.dialogOpen()) return;
    this.notice.set('');
    this.failedCover.set(null);
    this.coverUpdated.set(false);
    this.coverError.set('');
    this.selection.set(id);
    this.dialog().nativeElement.showModal();
  }

  protected closeDetails(): void {
    if (!this.coverUploading()) this.dialog().nativeElement.close();
  }

  protected cancelDetails(event: Event): void {
    if (this.coverUploading()) event.preventDefault();
  }

  protected clearSelection(): void { this.selection.set(null); }

  protected async replaceCover(input: HTMLInputElement, book: Book): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.coverUploading()) return;

    this.coverError.set('');
    this.coverUpdated.set(false);
    this.coverUploading.set(true);
    try {
      const photoUrl = await firstValueFrom(this.covers.upload(file).pipe(
        switchMap(url => this.api.updateBookCover(book.id, url).pipe(map(() => url))),
        takeUntilDestroyed(this.destroyRef),
      ));
      if (this.destroyRef.destroyed) return;

      this.failedCover.set(null);
      this.queue.updateSavedCover(book.id, photoUrl);
      this.coverUpdated.set(true);
    } catch (error) {
      if (!this.destroyRef.destroyed) this.coverError.set(requestMessage(error, 'Não foi possível atualizar a capa.'));
    } finally {
      if (!this.destroyRef.destroyed) this.coverUploading.set(false);
    }
  }

  protected editBook(book: Book): void {
    if (this.coverUploading()) return;
    this.editingBook.set(book);
    this.closeDetails();
  }

  protected bookUpdated({ book, categoryNames }: BookEditorSave): void {
    this.queue.updateSavedBook(book, categoryNames);
    this.editingBook.set(null);
    this.notice.set('Livro atualizado.');
  }
}
