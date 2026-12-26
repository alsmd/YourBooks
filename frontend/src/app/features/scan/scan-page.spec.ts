import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, of, Subject, throwError, type Observable } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LibraryApi } from '../../core/api/library-api';
import { EMPTY_CATALOGS, type BookInput, type RecognizedBook, type Session } from '../../core/api/library.models';
import { SessionStore } from '../../core/auth/session-store';
import { CatalogResolver } from '../../core/catalog/catalog-resolver';
import { ISBN_SCAN_GAP_MS } from '../../shared/ui/isbn-reader';
import { BookBatchQueue, type BatchItem } from './book-batch-queue';
import { ScanPage } from './scan-page';

describe('Digitalização por ISBN', () => {
  it.each(['Enter', 'Tab', 'sem sufixo'])('identifica uma leitura (%s) e abre o modal', async (suffix) => {
    vi.useFakeTimers();
    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = vi.fn();
    const recognizeByIsbn = vi.fn(() => of({
      title: 'Livro localizado pelo ISBN', description: 'Sinopse da edição.',
      author: 'Autora', publisher: 'Editora', categories: ['Fantasia'],
      photoUrl: 'https://covers.openlibrary.org/b/isbn/9780385472579-L.jpg?default=false',
    }));
    TestBed.configureTestingModule({
      imports: [ScanPage],
      providers: [
        provideRouter([]),
        { provide: LibraryApi, useValue: { recognizeByIsbn, catalogs: () => of(EMPTY_CATALOGS) } },
        { provide: CatalogResolver, useValue: { suggest: async () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(ScanPage);

    try {
      fixture.detectChanges();
      const isbn = '9780385472579';
      for (const key of isbn) document.dispatchEvent(new KeyboardEvent('keydown', { key }));
      if (suffix === 'sem sufixo') {
        await vi.advanceTimersByTimeAsync(ISBN_SCAN_GAP_MS);
      } else {
        const terminator = new KeyboardEvent('keydown', { key: suffix, cancelable: true });
        document.dispatchEvent(terminator);
        expect(terminator.defaultPrevented).toBe(true);
      }
      await Promise.resolve();
      fixture.detectChanges();

      expect(recognizeByIsbn).toHaveBeenCalledExactlyOnceWith(isbn);
      const editor: HTMLElement = fixture.nativeElement.querySelector('app-book-editor');
      expect(editor.querySelector<HTMLInputElement>('input[formcontrolname="title"]')?.value)
        .toBe('Livro localizado pelo ISBN');
      expect(editor.querySelector<HTMLInputElement>('input[formcontrolname="photoUrl"]')?.value)
        .toContain(isbn);
    } finally {
      fixture.destroy();
      HTMLDialogElement.prototype.showModal = showModal;
      vi.useRealTimers();
    }
  });

  it('envia leituras e uma seleção de várias fotos para o lote sem abrir o cadastro individual', () => {
    const addIsbn = vi.fn(() => true);
    const addPhotos = vi.fn(() => true);
    const retry = vi.fn();
    const clearFinished = vi.fn();
    const recognizeByIsbn = vi.fn();
    const items = signal<BatchItem[]>([]);
    const counts = signal({ queued: 0, active: 0, saved: 0, failed: 0 });
    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = vi.fn();
    TestBed.configureTestingModule({
      imports: [ScanPage],
      providers: [
        provideRouter([]),
        { provide: LibraryApi, useValue: { recognizeByIsbn } },
        { provide: BookBatchQueue, useValue: {
          addIsbn, addPhotos, retry, clearFinished, items, counts,
        } },
      ],
    });
    const fixture = TestBed.createComponent(ScanPage);
    const root: HTMLElement = fixture.nativeElement;
    try {
      fixture.detectChanges();
      expect(root.querySelector('.batch-cover-option')).toBeNull();
      root.querySelector<HTMLButtonElement>('[role="switch"]')?.click();
      fixture.detectChanges();
      const coverOption = root.querySelector<HTMLInputElement>('.batch-cover-option input')!;
      expect(coverOption.checked).toBe(false);
      coverOption.click();
      const isbn = '9780385472579';
      for (const key of isbn) document.dispatchEvent(new KeyboardEvent('keydown', { key }));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));

      const picker = root.querySelector<HTMLInputElement>('input[type="file"][multiple]');
      const photos = ['frente.jpg', 'outra.jpg'].map(name => new File(['capa'], name, { type: 'image/jpeg' }));
      expect(picker).not.toBeNull();
      Object.defineProperty(picker!, 'files', { value: photos });
      picker!.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      expect(addIsbn).toHaveBeenCalledExactlyOnceWith(isbn);
      expect(addPhotos).toHaveBeenCalledExactlyOnceWith(photos, { usePhotoAsCover: true });
      expect(recognizeByIsbn).not.toHaveBeenCalled();
      expect(root.querySelector('app-book-editor')).toBeNull();
      const clearButton = root.querySelector<HTMLButtonElement>('.batch-clear')!;
      expect(clearButton.disabled).toBe(true);

      items.set([
        { id: 1, source: 'photo', label: 'capa.jpg', status: 'failed' },
        { id: 2, source: 'photo', label: 'outra-capa.jpg', status: 'unconfirmed' },
        { id: 3, source: 'isbn', label: isbn, status: 'saved', categories: ['Fantasia'], book: {
        id: 'adicionado', title: 'Livro adicionado', author: 'Autora', publisher: null, description: null,
        photoUrl: null, isbn, isRead: false, categoryIds: ['categoria'],
      } }]);
      counts.set({ queued: 0, active: 0, saved: 1, failed: 2 });
      fixture.detectChanges();
      clearButton.click();
      expect(clearFinished).toHaveBeenCalledOnce();
      const retryButtons = root.querySelectorAll<HTMLButtonElement>('.batch-retry');
      expect(retryButtons).toHaveLength(1);
      retryButtons[0].click();
      expect(retry).toHaveBeenCalledExactlyOnceWith(1);
      expect(root.querySelector('.batch-details h2')).toBeNull();

      const row = root.querySelector<HTMLButtonElement>('.batch-row');
      expect(row?.textContent).toContain('Adicionado');
      row?.click();
      fixture.detectChanges();
      expect(root.querySelector('.batch-details h2')?.textContent).toBe('Livro adicionado');
      expect(root.querySelector('.batch-details')?.textContent).toContain('Fantasia');
    } finally {
      HTMLDialogElement.prototype.showModal = showModal;
      fixture.destroy();
    }
  });
});

it('edita um livro pela fila e permite trocar somente a capa pelos detalhes', async () => {
  const isbn = '9780385472579';
  const active = signal<Session | null>({ userId: 'leitor', email: 'leitor@example.test', token: 'teste', expiresAt: '2099-01-01' });
  const category = { id: 'ficcao', name: 'Ficção' };
  const originalCover = 'https://example.test/capa-original.jpg';
  const coverPath = '/api/book-covers/7439fe18000c4d52835237edc101570a';
  const newCover = new URL(coverPath, window.location.origin).href;
  const uploadCover = vi.fn(() => of({ path: coverPath }));
  const updateCover = new Subject<void>();
  const updateBookCover = vi.fn(() => updateCover);
  const originalDecode = HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode = vi.fn().mockResolvedValue(undefined);
  const recognizeByIsbn = vi.fn<() => Observable<RecognizedBook>>()
    .mockReturnValueOnce(of({ title: 'Livro do lote', categories: [], photoUrl: originalCover }))
    .mockReturnValue(NEVER);
  const saveBook = vi.fn((book: BookInput, id?: string) => of({ ...book, id: id ?? 'livro-do-lote' }));
  const { showModal, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  TestBed.configureTestingModule({
    imports: [ScanPage],
    providers: [
      provideRouter([]),
      { provide: SessionStore, useValue: { user: active, active } },
      { provide: LibraryApi, useValue: {
        recognizeByIsbn, saveBook, uploadCover, updateBookCover, catalogs: () => of({ ...EMPTY_CATALOGS, categories: [category] }),
      } },
      { provide: CatalogResolver, useValue: {} },
    ],
  });
  const fixture = TestBed.createComponent(ScanPage);
  const queue = TestBed.inject(BookBatchQueue);
  const root: HTMLElement = fixture.nativeElement;
  try {
    queue.addIsbn(isbn);
    queue.addIsbn(isbn);
    await vi.waitFor(() => expect(queue.counts().saved).toBe(1));
    fixture.detectChanges();

    const [pendingRow, savedRow] = root.querySelectorAll<HTMLButtonElement>('.batch-row');
    const details = root.querySelector<HTMLDialogElement>('dialog.batch-details')!;
    expect(pendingRow.querySelector('.batch-thumbnail')).toBeNull();
    expect(savedRow.querySelector('.batch-thumbnail')?.getAttribute('src')).toBe(originalCover);
    pendingRow.click();
    fixture.detectChanges();
    expect(details.querySelector('.details-actions')).toBeNull();
    details.close();

    savedRow.click();
    fixture.detectChanges();
    details.querySelector<HTMLButtonElement>('.details-actions button')!.click();
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('app-book-editor .available-categories button')).not.toBeNull();
    });

    expect(details.open).toBe(false);
    const editor = root.querySelector('app-book-editor')!;
    const title = editor.querySelector<HTMLInputElement>('input[formcontrolname="title"]')!;
    expect(title.value).toBe('Livro do lote');
    title.value = 'Título corrigido';
    title.dispatchEvent(new Event('input'));
    editor.querySelector<HTMLButtonElement>('.available-categories button')!.click();

    for (const key of isbn) document.dispatchEvent(new KeyboardEvent('keydown', { key }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(recognizeByIsbn).toHaveBeenCalledTimes(2);

    editor.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(queue.items()[0].book?.title).toBe('Título corrigido'));
    fixture.detectChanges();
    expect(saveBook).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Título corrigido', categoryIds: ['ficcao'] }), 'livro-do-lote');
    expect(root.querySelector('app-book-editor')).toBeNull();
    expect(root.querySelector('.batch-log .message.success')?.textContent).toBe('Livro atualizado.');

    savedRow.click();
    fixture.detectChanges();
    expect(details.querySelector('h2')?.textContent).toBe('Título corrigido');
    expect(details.querySelector('.details-categories')?.textContent).toContain('Ficção');

    const coverButton = details.querySelector<HTMLButtonElement>('.cover-button')!;
    const picker = details.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(picker.accept).toBe('image/*');
    expect(picker.hasAttribute('capture')).toBe(false);
    const openPicker = vi.spyOn(picker, 'click').mockImplementation(() => {});
    coverButton.click();
    expect(openPicker).toHaveBeenCalledOnce();
    expect(coverButton.querySelector('img')?.getAttribute('src')).toBe(originalCover);
    savedRow.querySelector('.batch-thumbnail')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(savedRow.querySelector('.batch-thumbnail')).toBeNull();
    expect(savedRow.querySelector('.batch-source app-icon')).not.toBeNull();

    const pngSignature = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
    const file = new File([pngSignature], 'capa.png', { type: 'image/png' });
    Object.defineProperty(picker, 'files', { value: [file] });
    picker.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(updateBookCover).toHaveBeenCalledExactlyOnceWith('livro-do-lote', newCover));
    fixture.detectChanges();
    expect(uploadCover).toHaveBeenCalledExactlyOnceWith(file);
    expect(details.querySelector('.cover-status')?.textContent).toContain('Enviando capa');
    expect(coverButton.querySelector('img')?.getAttribute('src')).toBe(originalCover);

    updateCover.next();
    await vi.waitFor(() => expect(queue.items()[0].book?.photoUrl).toBe(newCover));
    fixture.detectChanges();
    expect(details.querySelector('.cover-status')?.textContent).toContain('Capa atualizada');
    expect(coverButton.querySelector('img')?.getAttribute('src')).toBe(newCover);
    expect(savedRow.querySelector('.batch-thumbnail')?.getAttribute('src')).toBe(newCover);
    expect(details.querySelector('.details-categories')?.textContent).toContain('Ficção');
    expect(saveBook).toHaveBeenCalledTimes(2);

    uploadCover.mockReturnValueOnce(throwError(() => new Error('Falha no upload')));
    picker.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(details.querySelector('.cover-change [role="alert"]')?.textContent).toContain('Falha no upload');
    });
    expect(coverButton.querySelector('img')?.getAttribute('src')).toBe(newCover);
    expect(updateBookCover).toHaveBeenCalledOnce();
  } finally {
    active.set(null);
    TestBed.tick();
    fixture.destroy();
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
    HTMLImageElement.prototype.decode = originalDecode;
  }
});

it('confirma cada foto da câmera após enfileirar e mostra o erro se o lote rejeitar a foto', async () => {
  const canvasContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({ fillRect: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementation(callback => callback(new Blob(['capa'], { type: 'image/jpeg' })));
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const mediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [] }) },
  });
  const addPhotos = vi.fn(() => true).mockReturnValueOnce(false);
  TestBed.configureTestingModule({
    imports: [ScanPage],
    providers: [
      provideRouter([]),
      { provide: LibraryApi, useValue: {} },
      { provide: BookBatchQueue, useValue: {
        addPhotos, items: signal([]), counts: signal({ queued: 0, active: 0, saved: 0, failed: 0 }),
      } },
    ],
  });
  const fixture = TestBed.createComponent(ScanPage);
  const root: HTMLElement = fixture.nativeElement;
  try {
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[role="switch"]')!.click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.scan-actions .primary')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    Object.defineProperties(root.querySelector('video')!, {
      videoWidth: { value: 640 }, videoHeight: { value: 480 }, readyState: { value: 2 },
    });
    const shutter = root.querySelector<HTMLButtonElement>('.scan-actions .primary')!;

    shutter.click();
    fixture.detectChanges();
    expect(shutter.textContent).toContain('Capturando');
    await vi.waitFor(() => expect(addPhotos, root.querySelector('.scan-error')?.textContent ?? undefined).toHaveBeenCalledOnce());
    fixture.detectChanges();
    expect(addPhotos).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ name: 'capa.jpg', type: 'image/jpeg' }),
    ], { label: 'Foto da câmera', usePhotoAsCover: false });
    expect(root.querySelector('.capture-flash')).toBeNull();
    expect(root.querySelector('.scan-error')?.textContent).toContain('Entre na sua conta');

    shutter.click();
    await vi.waitFor(() => expect(addPhotos).toHaveBeenCalledTimes(2));
    fixture.detectChanges();
    const firstFlash = root.querySelector('.capture-flash');
    expect(firstFlash).not.toBeNull();
    expect(root.querySelector('.capture-status')?.textContent).toContain('1 foto enviada para a fila');

    shutter.click();
    await vi.waitFor(() => expect(addPhotos).toHaveBeenCalledTimes(3));
    fixture.detectChanges();
    expect(root.querySelector('.capture-flash')).not.toBe(firstFlash);
    expect(root.querySelector('.capture-status')?.textContent).toContain('2 fotos enviadas para a fila');
  } finally {
    fixture.destroy();
    canvasContext.mockRestore();
    toBlob.mockRestore();
    play.mockRestore();
    if (mediaDevices) Object.defineProperty(navigator, 'mediaDevices', mediaDevices);
    else Reflect.deleteProperty(navigator, 'mediaDevices');
  }
});
