import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LibraryApi } from '../../core/api/library-api';
import { type Book, EMPTY_CATALOGS, type RecognizedBook } from '../../core/api/library.models';
import { CatalogResolver } from '../../core/catalog/catalog-resolver';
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
