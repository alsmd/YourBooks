import { AfterViewInit, Component, computed, DestroyRef, ElementRef, inject, input, OnChanges, OnInit, output, signal, type SimpleChanges, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { LibraryApi } from '../../core/api/library-api';
import {
  type Book, type CatalogEntry, type Catalogs, type RecognizedBook, EMPTY_CATALOGS, MAX_BOOK_CATEGORIES,
  MAX_IMAGE_BYTES, MAX_NAME_LENGTH, optionalText,
} from '../../core/api/library.models';
import { requestMessage } from '../../core/api/request-state';
import { catalogKey, matchCatalogName } from '../../core/catalog/catalog-match';
import { CatalogResolver } from '../../core/catalog/catalog-resolver';
import { Icon } from '../ui/icon';
import { MAX_ISBN_INPUT_LENGTH, normalizeIsbn } from '../ui/isbn-reader';

interface CategoryChoice {
  id?: string;
  name: string;
}

export interface BookEditorSave {
  book: Book;
  categoryNames: string[];
}

@Component({
  selector: 'app-book-editor',
  imports: [Icon, ReactiveFormsModule],
  templateUrl: './book-editor.html',
  styleUrl: './book-editor.scss',
})
export class BookEditor implements OnChanges, OnInit, AfterViewInit {
  readonly book = input<Book | null>(null);
  readonly recognition = input<RecognizedBook | null>(null);
  readonly previewUrl = input<string | null>(null);
  readonly initialIsbn = input<string | null>(null);
  readonly statusMessage = input('');
  readonly recognitionError = input('');
  readonly recognitionLoading = input(false);
  readonly allowDelete = input(true);
  readonly closed = output<void>();
  readonly saved = output<BookEditorSave>();
  readonly removed = output<string>();

  private readonly api = inject(LibraryApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly resolver = inject(CatalogResolver);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly catalogs = signal<Catalogs>(EMPTY_CATALOGS);
  protected readonly selected = signal<CategoryChoice[]>([]);
  protected readonly categoryQuery = signal('');
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly error = signal('');
  protected readonly coverUploading = signal(false);
  protected readonly coverUploadError = signal('');
  protected readonly uploadedCover = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly confirmingDelete = signal(false);
  protected readonly maxNameLength = MAX_NAME_LENGTH;
  protected readonly maxIsbnLength = MAX_ISBN_INPUT_LENGTH;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(300)]],
    author: [''],
    publisher: [''],
    description: ['', [Validators.maxLength(5000)]],
    photoUrl: ['', [Validators.maxLength(2048)]],
    isbn: ['', [Validators.maxLength(MAX_ISBN_INPUT_LENGTH)]],
    isRead: [false],
  });

  protected readonly author = toSignal(this.form.controls.author.valueChanges, { initialValue: '' });
  protected readonly publisher = toSignal(this.form.controls.publisher.valueChanges, { initialValue: '' });
  private readonly photoUrl = toSignal(this.form.controls.photoUrl.valueChanges, { initialValue: '' });
  private readonly failedCover = signal<string | null>(null);
  protected readonly coverUrl = computed(() => {
    const url = this.photoUrl().trim();
    return url !== this.failedCover() && /^https?:\/\//i.test(url) ? url : null;
  });
  protected readonly knownAuthor = computed(() => !!matchCatalogName(this.author(), this.catalogs().authors));
  protected readonly knownPublisher = computed(() => !!matchCatalogName(this.publisher(), this.catalogs().publishers));
  protected readonly hasNewCategories = computed(() => this.selected().some(category => !category.id));
  protected readonly filteredCategories = computed(() => {
    const term = catalogKey(this.categoryQuery());
    return this.catalogs().categories.filter(category => catalogKey(category.name).includes(term));
  });
  protected readonly newCategory = computed(() => {
    const term = this.categoryQuery().trim();
    return term && !matchCatalogName(term, this.catalogs().categories) &&
      !this.selected().some(item => catalogKey(item.name) === catalogKey(term)) ? term : '';
  });

  ngOnInit(): void {
    if (!this.recognitionLoading()) this.loadBook();
  }

  ngOnChanges(changes: SimpleChanges<BookEditor>): void {
    if (changes.recognitionLoading?.previousValue === true && !this.recognitionLoading()) this.loadBook();
  }

  private loadBook(): void {
    const book = this.book();
    const scanned = this.recognition();
    const isbn = normalizeIsbn(book?.isbn ?? scanned?.isbn ?? this.initialIsbn() ?? '') ?? '';
    this.form.patchValue({
      title: book?.title ?? scanned?.title ?? '',
      author: book?.author ?? scanned?.author ?? '',
      publisher: book?.publisher ?? scanned?.publisher ?? '',
      description: book?.description ?? scanned?.description ?? '',
      photoUrl: book?.photoUrl ?? scanned?.photoUrl ?? '',
      isbn,
      isRead: book?.isRead ?? false,
    });

    void this.loadContext();
  }

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }

  protected discardUnavailableCover(url: string): void {
    if (this.photoUrl().trim() !== url) return;

    const field = this.form.controls.photoUrl;
    if (field.pristine && this.book()?.photoUrl !== url) field.setValue('');
    else this.failedCover.set(url);
  }

  protected async uploadCover(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.coverUploading() || this.busy() || this.confirmingDelete()) return;

    this.coverUploadError.set('');
    if (!file.size || file.size > MAX_IMAGE_BYTES) {
      this.coverUploadError.set('Selecione uma foto com até 8 MiB.');
      return;
    }

    this.coverUploading.set(true);
    try {
      const { path } = await firstValueFrom(this.api.uploadCover(file).pipe(takeUntilDestroyed(this.destroyRef)));
      if (this.destroyRef.destroyed) return;

      const url = new URL(path, window.location.origin).href;
      const image = new Image();
      image.referrerPolicy = 'no-referrer';
      image.src = url;
      await image.decode().catch(() => { throw new Error('Não foi possível abrir a prévia da foto enviada.'); });
      if (this.destroyRef.destroyed) return;

      const field = this.form.controls.photoUrl;
      this.failedCover.set(null);
      field.markAsDirty();
      field.setValue(url);
      this.uploadedCover.set(url);
    } catch (error) {
      if (!this.destroyRef.destroyed) this.coverUploadError.set(requestMessage(error, 'Não foi possível enviar a capa.'));
    } finally {
      if (!this.destroyRef.destroyed) this.coverUploading.set(false);
    }
  }

  protected async loadContext(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const catalog = await firstValueFrom(this.api.catalogs());
      this.catalogs.set(catalog);

      const scanned = this.recognition();
      if (scanned) {
        const categoryNames = [...new Set(scanned.categories
          .map(name => name.trim()).filter(Boolean))].slice(0, MAX_BOOK_CATEGORIES);

        const [author, publisher, categories] = await Promise.all([
          this.resolver.suggest('authors', scanned.author ?? '', catalog.authors),
          this.resolver.suggest('publishers', scanned.publisher ?? '', catalog.publishers),
          Promise.all(categoryNames.map(async name => ({
            name, match: await this.resolver.suggest('categories', name, catalog.categories),
          }))),
        ]);

        if (author) this.form.controls.author.setValue(author.name);
        if (publisher) this.form.controls.publisher.setValue(publisher.name);
        const choices = new Map<string, CategoryChoice>();
        for (const { name, match } of categories) {
          const entry = match ?? { name };
          choices.set(catalogKey(entry.name), entry);
        }
        this.selected.set([...choices.values()]);
      } else {
        const ids = new Set(this.book()?.categoryIds ?? []);
        this.selected.set(catalog.categories.filter(category => ids.has(category.id)));
      }
    } catch (error) {
      this.loadError.set(requestMessage(error, 'Não foi possível carregar autores, editoras e categorias.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected isSelected(entry: CatalogEntry): boolean {
    return this.selected().some(category => category.id === entry.id);
  }

  protected toggleCategory(entry: CatalogEntry): void {
    if (this.isSelected(entry)) this.removeCategory(entry);
    else this.addCategory(entry);
  }

  protected addFromQuery(event?: Event): void {
    event?.preventDefault();
    const name = this.categoryQuery().trim();
    if (!name || name.length > MAX_NAME_LENGTH) return;

    const existing = matchCatalogName(name, this.catalogs().categories);
    if (!this.selected().some(item => catalogKey(item.name) === catalogKey(existing?.name ?? name))) {
      this.addCategory(existing ?? { name });
    }
    this.categoryQuery.set('');
  }

  protected removeCategory(category: CategoryChoice): void {
    this.selected.update(items => items.filter(item => item !== category && !(category.id && item.id === category.id)));
  }

  private addCategory(category: CategoryChoice): void {
    if (this.selected().length >= MAX_BOOK_CATEGORIES) {
      this.error.set('Um livro pode ter até 50 categorias.');
      return;
    }
    this.selected.update(items => [...items, category]);
    this.error.set('');
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    if (!this.busy()) this.closed.emit();
  }

  private async canonicalName(kind: 'authors' | 'publishers', value: string | null): Promise<string | null> {
    if (!value || value.length > MAX_NAME_LENGTH) return value;
    return (await this.resolver.ensure(kind, value, this.catalogs()[kind])).name;
  }

  protected async save(): Promise<void> {
    if (this.recognitionLoading() || this.busy() || this.coverUploading() || this.loading() || this.loadError()) return;
    const metadata = this.form.getRawValue();
    const title = metadata.title.trim();
    if (this.form.invalid || !title) {
      this.form.markAllAsTouched();
      this.error.set('Confira o título e os limites dos campos.');
      return;
    }

    const author = optionalText(metadata.author);
    const publisher = optionalText(metadata.publisher);
    const previous = this.book();
    if ((author && author.length > MAX_NAME_LENGTH && author !== previous?.author) ||
        (publisher && publisher.length > MAX_NAME_LENGTH && publisher !== previous?.publisher)) {
      this.error.set('Use até 100 caracteres para novos autores e editoras.');
      return;
    }

    const photoUrl = optionalText(metadata.photoUrl);
    if (photoUrl && !/^https?:\/\//i.test(photoUrl)) {
      this.error.set('Informe uma URL da capa começando com http:// ou https://.');
      return;
    }
    const isbn = normalizeIsbn(metadata.isbn);
    if (metadata.isbn.trim() && !isbn) {
      this.error.set('Informe um ISBN-10 ou ISBN-13 válido.');
      return;
    }

    this.error.set('');
    this.busy.set(true);
    try {
      const [savedAuthor, savedPublisher, categories] = await Promise.all([
        this.canonicalName('authors', author),
        this.canonicalName('publishers', publisher),
        Promise.all(this.selected().map(item => item.id
          ? { id: item.id, name: item.name }
          : this.resolver.ensure('categories', item.name, this.catalogs().categories))),
      ]);
      const namesById = new Map(categories.map(({ id, name }) => [id, name]));

      const result = await firstValueFrom(this.api.saveBook({
        title,
        author: savedAuthor,
        publisher: savedPublisher,
        description: optionalText(metadata.description),
        photoUrl: photoUrl === previous?.photoUrl || photoUrl === this.uploadedCover() ? photoUrl : this.coverUrl(),
        isbn,
        isRead: metadata.isRead,
        categoryIds: [...namesById.keys()],
      }, previous?.id));

      this.saved.emit({ book: result, categoryNames: result.categoryIds.flatMap(id => namesById.get(id) ?? []) });
    } catch (error) {
      this.error.set(requestMessage(error, 'Não foi possível salvar o livro.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const book = this.book();
    if (!book || !this.allowDelete() || this.busy() || this.coverUploading() || !this.confirmingDelete()) return;

    this.error.set('');
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.deleteBook(book.id));
      this.removed.emit(book.id);
    } catch (error) {
      this.error.set(requestMessage(error, 'Não foi possível excluir o livro.'));
    } finally {
      this.busy.set(false);
    }
  }
}
