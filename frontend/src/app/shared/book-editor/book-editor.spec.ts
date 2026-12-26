import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LibraryApi } from '../../core/api/library-api';
import { type BookInput, EMPTY_CATALOGS } from '../../core/api/library.models';
import { CatalogResolver } from '../../core/catalog/catalog-resolver';
import { BookEditor } from './book-editor';

describe('Modal aberto pela digitalização', () => {
  it('mostra a capa acima dos campos, atualiza a imagem e usa a foto se o endereço falhar', () => {
    TestBed.configureTestingModule({
      imports: [BookEditor],
      providers: [
        { provide: LibraryApi, useValue: { catalogs: () => of(EMPTY_CATALOGS) } },
        { provide: CatalogResolver, useValue: { suggest: async () => undefined } },
      ],
    });

    const cover = 'https://covers.openlibrary.org/b/isbn/0385472579.jpg?default=false';
    const fixture = TestBed.createComponent(BookEditor);
    fixture.componentRef.setInput('previewUrl', 'blob:foto-analisada');
    fixture.componentRef.setInput('recognition', {
      title: 'Livro reconhecido',
      author: 'J. R. R. Tolkien',
      publisher: null,
      categories: [],
      isbn: '0385472579',
      photoUrl: cover,
    });

    const original = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = vi.fn();
    try {
      fixture.detectChanges();

      const coverInput = fixture.nativeElement.querySelector('input[formcontrolname="photoUrl"]') as HTMLInputElement;
      expect(coverInput.value).toBe(cover);
      const panel: HTMLElement = fixture.nativeElement.querySelector('.dialog-scroll');
      const preview = panel.firstElementChild!;
      expect(preview.querySelector('img')?.getAttribute('src')).toBe(cover);

      preview.querySelector('img')?.dispatchEvent(new Event('error'));
      fixture.detectChanges();
      expect(coverInput.value).toBe('');
      expect(preview.querySelector('img')?.getAttribute('src')).toBe('blob:foto-analisada');

      const newUrl = 'https://covers.openlibrary.org/b/id/240726-M.jpg?default=false';
      coverInput.value = newUrl;
      coverInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(preview.querySelector('img')?.getAttribute('src')).toBe(newUrl);
    } finally {
      HTMLDialogElement.prototype.showModal = original;
      fixture.destroy();
    }
  });

  it('salva a edição reconhecida por ISBN sem capa', async () => {
    const saveBook = vi.fn((book: BookInput) => of({ ...book, id: 'livro-sem-capa' }));
    TestBed.configureTestingModule({
      imports: [BookEditor],
      providers: [
        { provide: LibraryApi, useValue: { catalogs: () => of(EMPTY_CATALOGS), saveBook } },
        { provide: CatalogResolver, useValue: { suggest: async () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(BookEditor);
    fixture.componentRef.setInput('recognition', {
      title: 'The Killer Inside, volume 9', isbn: '9786525910710', photoUrl: null, categories: [],
    });
    const original = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = vi.fn();
    const editor: HTMLElement = fixture.nativeElement;
    try {
      fixture.detectChanges();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(editor.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
      });
      expect(editor.querySelector<HTMLInputElement>('input[formcontrolname="photoUrl"]')?.value).toBe('');
      expect(editor.querySelector('.cover-preview')).toBeNull();

      editor.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await vi.waitFor(() => expect(saveBook).toHaveBeenCalledWith(expect.objectContaining({
        title: 'The Killer Inside, volume 9', isbn: '9786525910710', photoUrl: null,
      }), undefined));
    } finally {
      HTMLDialogElement.prototype.showModal = original;
      fixture.destroy();
    }
  });
});

it.each(['sucesso', 'prévia indisponível'])('trata o upload de capa no editor (%s)', async scenario => {
  const currentCover = 'https://example.test/capa.png';
  const path = '/api/book-covers/7439fe18000c4d52835237edc101570a';
  const upload = new Subject<{ path: string }>();
  const uploadCover = vi.fn(() => upload);
  const saveBook = vi.fn((book: BookInput) => of({ ...book, id: 'livro' }));
  const originalDecode = HTMLImageElement.prototype.decode;
  const decode = vi.fn(async () => {
    if (scenario !== 'sucesso') throw new Error('Imagem indisponível');
  });
  HTMLImageElement.prototype.decode = decode;
  const originalShowModal = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = vi.fn();

  TestBed.configureTestingModule({
    imports: [BookEditor],
    providers: [{ provide: LibraryApi, useValue: { catalogs: () => of(EMPTY_CATALOGS), uploadCover, saveBook } }],
  });
  const fixture = TestBed.createComponent(BookEditor);
  fixture.componentRef.setInput('book', {
    id: 'livro', title: 'Livro', isbn: null, author: null, publisher: null, description: null,
    isRead: false, categoryIds: [], photoUrl: currentCover,
  });
  const editor: HTMLElement = fixture.nativeElement;
  try {
    fixture.detectChanges();
    const save = editor.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(save.disabled).toBe(false);
    });

    const picker = editor.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(picker.accept).toBe('image/*');
    expect(picker.hasAttribute('capture')).toBe(false);
    const openPicker = vi.spyOn(picker, 'click').mockImplementation(() => {});
    const previewButton = editor.querySelector<HTMLButtonElement>('.cover-preview button')!;
    const uploadButton = editor.querySelector<HTMLButtonElement>('.cover-upload button')!;
    (scenario === 'sucesso' ? previewButton : uploadButton).click();
    expect(openPicker).toHaveBeenCalledOnce();
    const pngSignature = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
    const file = new File([pngSignature], 'capa.png', { type: 'image/png' });
    Object.defineProperty(picker, 'files', { value: [file] });
    picker.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(save.disabled).toBe(true);
    expect(previewButton.disabled).toBe(true);
    await vi.waitFor(() => expect(uploadCover).toHaveBeenCalledExactlyOnceWith(file));

    upload.next({ path });
    const expected = scenario === 'sucesso' ? new URL(path, window.location.origin).href : currentCover;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(save.disabled).toBe(false);
      expect(editor.querySelector<HTMLInputElement>('input[formcontrolname="photoUrl"]')?.value).toBe(expected);
    });
    expect(editor.querySelector('.cover-preview img')?.getAttribute('src')).toBe(expected);
    if (scenario !== 'sucesso') expect(editor.querySelector('[role="alert"]')?.textContent).toContain('prévia');

    editor.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(saveBook).toHaveBeenCalledWith(expect.objectContaining({ photoUrl: expected }), 'livro'));
  } finally {
    fixture.destroy();
    HTMLDialogElement.prototype.showModal = originalShowModal;
    HTMLImageElement.prototype.decode = originalDecode;
  }
});
