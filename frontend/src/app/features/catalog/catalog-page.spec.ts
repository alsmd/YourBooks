import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LibraryApi } from '../../core/api/library-api';
import { type Book, EMPTY_CATALOGS, type RecognizedBook } from '../../core/api/library.models';
import { CatalogResolver } from '../../core/catalog/catalog-resolver';
import { BookBatchQueue, type BatchItem } from '../scan/book-batch-queue';
import { CatalogPage } from './catalog-page';

const isbn = '9786525910710';
const saved: Book = {
  id: 'manga-9', title: 'The Killer Inside, volume 9', isbn,
  author: null, publisher: 'Panini', description: null, photoUrl: null, isRead: false, categoryIds: [],
};

describe('Scanner no catálogo', () => {
  it.each(['encontrado', 'novo', 'novo sem dados'])('trata um livro %s', async (scenario) => {
    const recognition = new Subject<RecognizedBook>();
    const recognizeByIsbn = vi.fn(() => scenario === 'novo sem dados'
      ? throwError(() => new Error('Reconhecimento indisponível')) : recognition);
    const findBookByIsbn = vi.fn(() => of(scenario === 'encontrado' ? saved : null));
    TestBed.configureTestingModule({
      imports: [CatalogPage],
      providers: [
        { provide: LibraryApi, useValue: { recognizeByIsbn, findBookByIsbn, catalogs: () => of(EMPTY_CATALOGS),
          books: () => of({ items: [], page: 1, pageSize: 12, totalItems: 0, totalPages: 0 }) } },
        { provide: CatalogResolver, useValue: { suggest: async () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(CatalogPage);
    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = vi.fn();
    const element: HTMLElement = fixture.nativeElement;
    try {
      fixture.detectChanges();
      for (const key of isbn) document.dispatchEvent(new KeyboardEvent('keydown', { key }));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
      await Promise.resolve();
      fixture.detectChanges();
      expect(findBookByIsbn).toHaveBeenCalledExactlyOnceWith(isbn);
      expect(recognizeByIsbn).not.toHaveBeenCalled();

      if (scenario === 'encontrado') {
        expect(element.querySelector('.editor-status')?.textContent).toContain('Livro encontrado');
      } else {
        expect(element.querySelector('app-confirm-dialog h2')?.textContent).toContain('Livro não encontrado');
        element.querySelector<HTMLButtonElement>('app-confirm-dialog .primary')?.click();
        fixture.detectChanges();
        if (scenario === 'novo') {
          const openedEditor = element.querySelector('app-book-editor');
          expect(openedEditor?.querySelector('[role="status"]')?.textContent).toContain('Buscando informações');
          expect(openedEditor?.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
          recognition.next({ title: saved.title, publisher: saved.publisher, isbn, categories: [] });
          await Promise.resolve();
          fixture.detectChanges();
          expect(element.querySelector('app-book-editor')).toBe(openedEditor);
        }
        await Promise.resolve();
        fixture.detectChanges();
        expect(recognizeByIsbn).toHaveBeenCalledExactlyOnceWith(isbn);
      }

      const editor = element.querySelector('app-book-editor');
      expect(editor?.querySelector<HTMLInputElement>('input[formcontrolname="isbn"]')?.value).toBe(isbn);
      expect(editor?.querySelector<HTMLInputElement>('input[formcontrolname="title"]')?.value)
        .toBe(scenario === 'novo sem dados' ? '' : saved.title);
    } finally {
      fixture.destroy();
      HTMLDialogElement.prototype.showModal = showModal;
    }
  });
});

it('fotografa pelo catálogo, exibe a fila compartilhada e atualiza a biblioteca após o cadastro', async () => {
  const items = signal<BatchItem[]>([]);
  const counts = signal({ queued: 0, active: 0, saved: 0, failed: 0 });
  const libraryRevision = signal(0);
  const addPhotos = vi.fn(() => {
    items.set([{ id: 1, source: 'photo', label: 'Foto da câmera', status: 'recognizing' }]);
    counts.set({ queued: 0, active: 1, saved: 0, failed: 0 });
    return true;
  });
  const findBookByIsbn = vi.fn();
  const books = vi.fn(() => of({ items: libraryRevision() ? [saved] : [], page: 1, pageSize: 12, totalItems: libraryRevision(), totalPages: 1 }));
  const stop = vi.fn();
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }));
  const mediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  const canvasContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({ fillRect: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementation(callback => callback(new Blob(['capa'], { type: 'image/jpeg' })));
  const { showModal, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  TestBed.configureTestingModule({
    imports: [CatalogPage],
    providers: [
      { provide: LibraryApi, useValue: { books, findBookByIsbn, catalogs: () => of(EMPTY_CATALOGS) } },
      { provide: BookBatchQueue, useValue: { items, counts, libraryRevision, addPhotos } },
    ],
  });
  const fixture = TestBed.createComponent(CatalogPage);
  const root: HTMLElement = fixture.nativeElement;
  try {
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.catalog-actions .secondary')!.click();
    fixture.detectChanges();
    const scanner = root.querySelector<HTMLDialogElement>('dialog.scanner')!;
    const shutter = scanner.querySelector<HTMLButtonElement>('.shutter')!;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(shutter.disabled).toBe(false);
    });
    expect(scanner.open).toBe(true);
    expect(getUserMedia).toHaveBeenCalledOnce();
    Object.defineProperties(scanner.querySelector('video')!, {
      videoWidth: { value: 640 }, videoHeight: { value: 480 }, readyState: { value: 2 },
    });
    for (const key of isbn) document.dispatchEvent(new KeyboardEvent('keydown', { key }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(findBookByIsbn).not.toHaveBeenCalled();

    const coverOption = scanner.querySelector<HTMLInputElement>('.scanner-cover-option input')!;
    expect(coverOption.checked).toBe(false);
    coverOption.click();
    shutter.click();
    await vi.waitFor(() => expect(addPhotos).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ type: 'image/jpeg' }),
    ], { label: 'Foto da câmera', usePhotoAsCover: true }));
    fixture.detectChanges();
    expect(scanner.querySelector('.capture-flash')).not.toBeNull();
    expect(scanner.querySelector('.capture-feedback')?.textContent).toContain('1 foto enviada à fila');

    scanner.querySelector<HTMLButtonElement>('.queue-link')!.click();
    fixture.detectChanges();
    const drawer = root.querySelector<HTMLDialogElement>('dialog.queue-drawer')!;
    expect(drawer.open).toBe(true);
    expect(drawer.querySelector('app-batch-log .batch-row')?.textContent).toContain('Identificando livro');
    drawer.querySelector<HTMLButtonElement>('.drawer-bar button')!.click();
    scanner.querySelector<HTMLButtonElement>('.scanner-close')!.click();
    fixture.detectChanges();
    expect(root.querySelector('app-catalog-scan')).toBeNull();
    expect(stop).toHaveBeenCalledOnce();

    items.set([{ ...items()[0], status: 'saved', book: saved }]);
    libraryRevision.set(1);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('.book-grid')?.textContent).toContain(saved.title);
    });
  } finally {
    fixture.destroy();
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
    canvasContext.mockRestore();
    toBlob.mockRestore();
    play.mockRestore();
    if (mediaDevices) Object.defineProperty(navigator, 'mediaDevices', mediaDevices);
    else Reflect.deleteProperty(navigator, 'mediaDevices');
  }
});
