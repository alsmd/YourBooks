import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime, firstValueFrom, switchMap } from 'rxjs';
import { LibraryApi } from '../../core/api/library-api';
import { EMPTY_CATALOGS, EMPTY_FILTERS, type Book, type BookFilters, type RecognizedBook } from '../../core/api/library.models';
import { load, requestMessage } from '../../core/api/request-state';
import { BookEditor } from '../../shared/book-editor/book-editor';
import { Feedback } from '../../shared/ui/feedback';
import { Icon } from '../../shared/ui/icon';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog';
import { IsbnScanner } from '../../shared/ui/isbn-scanner';
import { MultiFilter } from '../../shared/ui/multi-filter';
import { BookBatchQueue } from '../scan/book-batch-queue';
import { CatalogScan } from '../scan/catalog-scan';
import { BookCard } from './book-card';

const PAGE_SIZE = 12;

interface EditorState {
  book: Book | null;
  isbn?: string;
  recognitionLoading?: boolean;
  recognition?: RecognizedBook;
  status?: string;
  recognitionError?: string;
}

@Component({
  selector: 'app-catalog-page',
  imports: [BookCard, BookEditor, CatalogScan, ConfirmDialog, Feedback, Icon, IsbnScanner, MultiFilter],
  templateUrl: './catalog-page.html',
  styleUrl: './catalog-page.scss',
})
export class CatalogPage {
  private readonly api = inject(LibraryApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly batch = inject(BookBatchQueue);
  private readonly batchRevision = toSignal(toObservable(this.batch.libraryRevision).pipe(debounceTime(250)),
    { initialValue: this.batch.libraryRevision() });
  private readonly bookRevision = signal(0);
  private readonly catalogRevision = signal(0);
  protected readonly filters = signal<BookFilters>(EMPTY_FILTERS);
  protected readonly search = signal('');
  private readonly searchTerm = toSignal(toObservable(this.search).pipe(debounceTime(240)), { initialValue: '' });
  protected readonly page = signal(1);
  protected readonly editor = signal<EditorState | null>(null);
  protected readonly cameraOpen = signal(false);
  protected readonly missingIsbn = signal<string | null>(null);
  protected readonly scanStatus = signal('');
  protected readonly scanError = signal('');
  protected readonly scannerReady = computed(() => !this.cameraOpen() && !this.editor() && !this.missingIsbn() && !this.scanStatus());
  protected readonly notice = signal('');
  protected readonly hasFilters = computed(() => Boolean(this.searchTerm().trim()) || Object.values(this.filters()).some(values => values.length));
  private readonly query = computed(() => ({
    filters: this.filters(), search: this.searchTerm(), page: this.page(), revision: this.bookRevision(), batchRevision: this.batchRevision(),
  }));

  protected readonly booksState = toSignal(toObservable(this.query).pipe(
    switchMap(({ filters, search, page }) => load(this.api.books(filters, page, PAGE_SIZE, search), 'Não foi possível carregar os livros.')),
  ), { initialValue: { status: 'loading' } as const });

  private readonly catalogQuery = computed(() => this.catalogRevision() + this.batchRevision());
  private readonly catalogState = toSignal(toObservable(this.catalogQuery).pipe(
    switchMap(() => load(this.api.catalogs(), 'Não foi possível carregar os cadastros dos filtros.')),
  ), { initialValue: { status: 'loading' } as const });

  protected readonly catalogs = computed(() => {
    const state = this.catalogState();
    return state.status === 'ready' ? state.data : EMPTY_CATALOGS;
  });
  protected readonly catalogError = computed(() => this.catalogState().status === 'error');

  protected setFilter(kind: keyof BookFilters, values: string[]): void {
    this.filters.update(current => ({ ...current, [kind]: values }));
    this.page.set(1);
  }

  protected clearFilters(): void {
    this.filters.set(EMPTY_FILTERS);
    this.search.set('');
    this.page.set(1);
  }

  protected setSearch(value: string): void {
    this.search.set(value);
    this.page.set(1);
  }

  protected reloadBooks(): void { this.bookRevision.update(value => value + 1); }
  protected reloadCatalogs(): void { this.catalogRevision.update(value => value + 1); }

  protected goToPage(page: number): void {
    this.page.set(page);
    document.getElementById('catalog-title')?.scrollIntoView({ block: 'start' });
  }

  protected open(book: Book | null = null): void {
    if (!this.scannerReady()) return;
    this.notice.set('');
    this.scanError.set('');
    this.editor.set({ book });
  }

  protected openCamera(): void {
    if (this.scannerReady()) this.cameraOpen.set(true);
  }

  protected async lookupIsbn(isbn: string): Promise<void> {
    if (!this.scannerReady()) return;
    this.notice.set('');
    this.scanError.set('');
    this.scanStatus.set('Procurando o ISBN na sua biblioteca…');
    try {
      const book = await firstValueFrom(this.api.findBookByIsbn(isbn).pipe(takeUntilDestroyed(this.destroyRef)));
      if (this.destroyRef.destroyed) return;
      if (book) this.editor.set({ book, status: 'Livro encontrado no seu catálogo' });
      else this.missingIsbn.set(isbn);
    } catch (error) {
      if (!this.destroyRef.destroyed) this.scanError.set(requestMessage(error, 'Não foi possível consultar o ISBN no catálogo.'));
    } finally {
      this.scanStatus.set('');
    }
  }

  protected async registerScannedBook(isbn: string): Promise<void> {
    if (this.missingIsbn() !== isbn) return;
    this.missingIsbn.set(null);
    const pending: EditorState = { book: null, isbn, recognitionLoading: true };
    this.editor.set(pending);
    try {
      const recognition = await firstValueFrom(this.api.recognizeByIsbn(isbn).pipe(takeUntilDestroyed(this.destroyRef)));
      if (!this.destroyRef.destroyed && this.editor() === pending) this.editor.set({ book: null, isbn, recognition });
    } catch (error) {
      if (!this.destroyRef.destroyed && this.editor() === pending) this.editor.set({ book: null, isbn,
        recognitionError: requestMessage(error, 'Não foi possível identificar o livro pelo ISBN.') });
    }
  }

  protected onSave(): void {
    const updated = Boolean(this.editor()?.book);
    this.editor.set(null);
    this.notice.set(updated ? 'Livro atualizado.' : 'Livro adicionado.');
    if (!updated) this.page.set(1);
    this.reloadBooks();
    this.reloadCatalogs();
  }

  protected onRemove(): void {
    const state = this.booksState();
    if (state.status === 'ready' && state.data.items.length === 1 && this.page() > 1) {
      this.page.update(value => value - 1);
    }
    this.editor.set(null);
    this.notice.set('Livro excluído.');
    this.reloadBooks();
  }
}
