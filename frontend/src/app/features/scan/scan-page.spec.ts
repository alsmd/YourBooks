import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LibraryApi } from '../../core/api/library-api';
import { EMPTY_CATALOGS } from '../../core/api/library.models';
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
    const recognizeByIsbn = vi.fn();
    const items = signal<BatchItem[]>([]);
    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = vi.fn();
    TestBed.configureTestingModule({
      imports: [ScanPage],
      providers: [
        provideRouter([]),
        { provide: LibraryApi, useValue: { recognizeByIsbn } },
        { provide: BookBatchQueue, useValue: {
          addIsbn, addPhotos, retry, items, counts: signal({ queued: 0, active: 0, saved: 0, failed: 0 }),
        } },
      ],
    });
    const fixture = TestBed.createComponent(ScanPage);
    const root: HTMLElement = fixture.nativeElement;
    try {
      fixture.detectChanges();
      root.querySelector<HTMLButtonElement>('[role="switch"]')?.click();
      fixture.detectChanges();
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
      expect(addPhotos).toHaveBeenCalledExactlyOnceWith(photos, undefined);
      expect(recognizeByIsbn).not.toHaveBeenCalled();
      expect(root.querySelector('app-book-editor')).toBeNull();

      items.set([
        { id: 1, source: 'photo', label: 'capa.jpg', status: 'failed' },
        { id: 2, source: 'photo', label: 'outra-capa.jpg', status: 'unconfirmed' },
        { id: 3, source: 'isbn', label: isbn, status: 'saved', categories: ['Fantasia'], book: {
        id: 'adicionado', title: 'Livro adicionado', author: 'Autora', publisher: null, description: null,
        photoUrl: null, isbn, isRead: false, categoryIds: ['categoria'],
      } }]);
      fixture.detectChanges();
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
