import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, fromEvent, takeUntil, type Observable } from 'rxjs';
import { LibraryApi } from '../../core/api/library-api';
import { MAX_BOOK_CATEGORIES, MAX_NAME_LENGTH, type Book, type CatalogEntry, type CatalogKind, type RecognizedBook,
  type Session } from '../../core/api/library.models';
import { requestMessage } from '../../core/api/request-state';
import { SessionStore } from '../../core/auth/session-store';
import { catalogIdentity } from '../../core/catalog/catalog-match';
import { CatalogResolver } from '../../core/catalog/catalog-resolver';
import { normalizeIsbn } from '../../shared/ui/isbn-reader';
import { prepareImage } from '../../shared/media/book-image';

export const MAX_BATCH_PROCESSING = 10;

export type BatchStatus = 'queued' | 'preparing' | 'recognizing' | 'uploading-cover' | 'saving' | 'saved' | 'failed' | 'unconfirmed';

export interface BatchItem {
  id: number;
  source: 'isbn' | 'photo';
  label: string;
  status: BatchStatus;
  recognition?: RecognizedBook;
  uploadedCoverUrl?: string;
  book?: Book;
  categories?: string[];
  message?: string;
}

interface BatchPhotoOptions {
  label?: string;
  usePhotoAsCover?: boolean;
}

type BatchInput = { source: 'isbn'; isbn: string } | (BatchPhotoOptions & {
  source: 'photo';
  file: File;
  recognition?: RecognizedBook;
  uploadedCover?: string;
});

interface BatchWork {
  id: number;
  input: BatchInput;
}

interface BatchSession {
  owner: Session;
  pending: BatchWork[];
  failedInputs: Map<number, BatchInput>;
  abort: AbortController;
  entries: Map<string, Promise<CatalogEntry>>;
}

@Injectable({ providedIn: 'root' })
export class BookBatchQueue {
  private readonly api = inject(LibraryApi);
  private readonly resolver = inject(CatalogResolver);
  private readonly sessions = inject(SessionStore);
  private readonly owner = signal<Session | null>(null);
  private readonly entries = signal<BatchItem[]>([]);
  private readonly revision = signal(0);
  private batch: BatchSession | null = null;
  private active = 0;
  private nextId = 0;

  readonly items = computed(() => this.owner() === this.sessions.user() ? this.entries() : []);
  readonly libraryRevision = this.revision.asReadonly();
  readonly counts = computed(() => {
    const counts = { queued: 0, active: 0, saved: 0, failed: 0 };
    for (const item of this.items()) {
      switch (item.status) {
        case 'queued': counts.queued++; break;
        case 'saved': counts.saved++; break;
        case 'failed':
        case 'unconfirmed': counts.failed++; break;
        default: counts.active++;
      }
    }
    return counts;
  });

  constructor() {
    effect(() => {
      const owner = this.sessions.user();
      if (this.batch && this.batch.owner !== owner) this.reset();
    });
  }

  addIsbn(isbn: string): boolean {
    return this.enqueue([{ source: 'isbn', isbn }]);
  }

  addPhotos(files: File[], options: BatchPhotoOptions = {}): boolean {
    return this.enqueue(files.map(file => ({ source: 'photo', file, ...options })));
  }

  clearFinished(): void {
    const batch = this.batch;
    if (!batch || this.sessions.active() !== batch.owner) return;

    batch.failedInputs.clear();
    this.entries.update(items => items.filter(item =>
      item.status !== 'saved' && item.status !== 'failed' && item.status !== 'unconfirmed'));
  }

  updateSavedBook(book: Book, categories?: string[]): void {
    const batch = this.batch;
    if (!batch || this.sessions.active() !== batch.owner) return;

    this.entries.update(items => items.map(item =>
      item.book?.id === book.id ? { ...item, book, categories: categories ?? item.categories } : item));
    this.revision.update(value => value + 1);
  }

  updateSavedCover(id: string, photoUrl: string): void {
    const item = this.items().find(entry => entry.book?.id === id);
    if (item?.book) this.updateSavedBook({ ...item.book, photoUrl });
  }

  retry(id: number): void {
    const batch = this.batch;
    if (!batch || this.sessions.active() !== batch.owner) return;

    const input = batch.failedInputs.get(id);
    if (!input) return;

    batch.failedInputs.delete(id);
    batch.pending.push({ id, input });
    this.patch(id, { status: 'queued', message: undefined, recognition: undefined });
    this.pump();
  }

  private enqueue(inputs: BatchInput[]): boolean {
    const owner = this.sessions.active();
    if (!owner || inputs.length === 0) return false;

    if (this.batch?.owner !== owner) {
      this.reset();
      this.batch = { owner, pending: [], failedInputs: new Map(), abort: new AbortController(), entries: new Map() };
      this.owner.set(owner);
    }

    const jobs = inputs.map(input => ({ id: ++this.nextId, input }));
    this.batch.pending.push(...jobs);
    this.entries.update(current => [...current, ...jobs.map(({ id, input }): BatchItem => ({
      id,
      source: input.source,
      label: input.source === 'isbn' ? input.isbn : input.label || input.file.name || 'Foto da capa',
      status: 'queued',
    }))]);
    this.pump();
    return true;
  }

  private reset(): void {
    if (this.batch) {
      this.batch.pending.length = 0;
      this.batch.failedInputs.clear();
      this.batch.abort.abort();
    }
    this.batch = null;
    this.entries.set([]);
    this.owner.set(null);
  }

  private pump(): void {
    const batch = this.batch;
    if (!batch || this.sessions.active() !== batch.owner) return;

    while (this.active < MAX_BATCH_PROCESSING && batch.pending.length) {
      const work = batch.pending.shift()!;
      this.active++;
      void this.process(batch, work).finally(() => {
        this.active--;
        if (!batch.pending.length && !this.active) batch.entries.clear();
        this.pump();
      });
    }
  }

  private async process(batch: BatchSession, { id, input }: BatchWork): Promise<void> {
    let saving = false;
    try {
      const photo = input.source === 'photo' ? input : null;
      this.patch(id, { status: photo ? 'preparing' : 'recognizing' });
      const file = photo ? await prepareImage(photo.file) : null;
      this.assertSession(batch);
      this.patch(id, { status: 'recognizing' });
      const recognition = photo?.recognition ?? await this.request(batch, input.source === 'isbn'
        ? this.api.recognizeByIsbn(input.isbn) : this.api.recognize(file!));
      const title = recognition.title.trim();
      if (!title) throw new Error('A busca não retornou um título para cadastrar.');

      this.assertSession(batch);
      let photoUrl = recognition.photoUrl ?? null;
      if (photo?.usePhotoAsCover && file) {
        photo.recognition = recognition;
        if (!photo.uploadedCover) {
          this.patch(id, { status: 'uploading-cover', recognition: { ...recognition, photoUrl: null } });
          const { path } = await this.request(batch, this.api.uploadCover(file));
          photo.uploadedCover = new URL(path, window.location.origin).href;
        }
        photoUrl = photo.uploadedCover;
      }

      this.assertSession(batch);
      this.patch(id, { status: 'saving', recognition: { ...recognition, photoUrl }, uploadedCoverUrl: photo?.uploadedCover });
      const categoryNames = new Map<string, string>();
      for (const suggested of recognition.categories) {
        const name = suggested.trim();
        if (!name || name.length > MAX_NAME_LENGTH) continue;
        const key = catalogIdentity(name);
        if (!categoryNames.has(key)) categoryNames.set(key, name);
      }
      const [author, publisher, categories] = await Promise.all([
        this.canonicalName(batch, 'authors', recognition.author),
        this.canonicalName(batch, 'publishers', recognition.publisher),
        Promise.all([...categoryNames.values()].slice(0, MAX_BOOK_CATEGORIES).map(name => this.resolveEntry(batch, 'categories', name))),
      ]);

      this.assertSession(batch);
      saving = true;
      const result = await this.request(batch, this.api.saveBook({
        title, author, publisher, description: recognition.description ?? null, photoUrl,
        isbn: input.source === 'isbn' ? input.isbn : normalizeIsbn(recognition.isbn ?? ''),
        isRead: false, categoryIds: [...new Set(categories.map(category => category.id))],
      }));
      this.assertSession(batch);
      this.patch(id, { status: 'saved', book: result, categories: [...new Set(categories.map(category => category.name))] });
      this.revision.update(value => value + 1);
    } catch (error) {
      if (batch.abort.signal.aborted || this.sessions.user() !== batch.owner) return;

      const rejected = error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500 && error.status !== 408;
      const uncertain = saving && !rejected;
      const message = uncertain ? 'Confira no Catálogo antes de reenviar este item.' :
        requestMessage(error, 'Não foi possível cadastrar este livro.');
      if (!uncertain) batch.failedInputs.set(id, input);
      this.patch(id, { status: uncertain ? 'unconfirmed' : 'failed', message });
    }
  }

  private async canonicalName(batch: BatchSession, kind: 'authors' | 'publishers', value?: string | null): Promise<string | null> {
    const name = value?.trim();
    if (!name || name.length > MAX_NAME_LENGTH) return name || null;
    return (await this.resolveEntry(batch, kind, name)).name;
  }

  private resolveEntry(batch: BatchSession, kind: CatalogKind, name: string): Promise<CatalogEntry> {
    this.assertSession(batch);
    const key = `${kind}:${catalogIdentity(name)}`;
    const cached = batch.entries.get(key);
    if (cached) return cached;

    const pending = this.resolver.ensure(kind, name, [], request => this.request(batch, request)).catch(error => {
      batch.entries.delete(key);
      throw error;
    });
    batch.entries.set(key, pending);
    return pending;
  }

  private request<T>(batch: BatchSession, request: Observable<T>): Promise<T> {
    this.assertSession(batch);
    return firstValueFrom(request.pipe(takeUntil(fromEvent(batch.abort.signal, 'abort'))));
  }

  private assertSession(batch: BatchSession): void {
    if (batch.abort.signal.aborted || this.sessions.active() !== batch.owner) {
      throw new Error('A sessão foi encerrada.');
    }
  }

  private patch(id: number, values: Partial<BatchItem>): void {
    this.entries.update(items => items.map(item => item.id === id ? { ...item, ...values } : item));
  }
}
