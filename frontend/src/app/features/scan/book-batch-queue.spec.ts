import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError, type Observable } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LibraryApi } from '../../core/api/library-api';
import type { Book, BookInput, RecognizedBook, Session } from '../../core/api/library.models';
import { SessionStore } from '../../core/auth/session-store';
import { CatalogResolver } from '../../core/catalog/catalog-resolver';
import { BookBatchQueue } from './book-batch-queue';

const isbn = '9780385472579';
const session: Session = { userId: 'leitor', email: 'leitor@example.test', token: 'teste', expiresAt: '2099-01-01' };

function jpegFixture(name: string): File {
  const header = Uint8Array.of(0xff, 0xd8, 0xff, 0xd9);
  const file = new File([header], name, { type: 'image/jpeg' });
  if (typeof file.slice().arrayBuffer !== 'function') {
    const blob = file.slice();
    Object.defineProperty(blob, 'arrayBuffer', { value: async () => header.buffer });
    vi.spyOn(file, 'slice').mockReturnValue(blob);
  }
  return file;
}

describe('Cadastro em lote', () => {
  it('limita a dez livros incluindo os que estão sendo salvos e continua após uma falha', async () => {
    const active = signal<Session | null>(session);
    const scans: Subject<RecognizedBook>[] = [];
    const newScan = () => {
      const result = new Subject<RecognizedBook>();
      scans.push(result);
      return result;
    };
    const recognizeByIsbn = vi.fn(newScan);
    const recognize = vi.fn(newScan);
    const saves = new Subject<Book>();
    const saveBook = vi.fn((_book: BookInput) => saves);
    TestBed.configureTestingModule({ providers: [
      { provide: SessionStore, useValue: { user: active, active } },
      { provide: LibraryApi, useValue: { recognizeByIsbn, recognize, saveBook } },
      { provide: CatalogResolver, useValue: {} },
    ] });
    const queue = TestBed.inject(BookBatchQueue);
    try {
      for (let index = 0; index < 9; index++) queue.addIsbn(isbn);
      queue.addPhotos(['1.jpg', '2.jpg', '3.jpg'].map(jpegFixture));
      await vi.waitFor(() => expect(scans).toHaveLength(10));
      expect(queue.counts()).toEqual({ queued: 2, active: 10, saved: 0, failed: 0 });

      scans[0].next({ title: 'Livro pelo ISBN', categories: [] });
      await vi.waitFor(() => expect(saveBook).toHaveBeenCalledTimes(1));
      expect(queue.items()[0].status).toBe('saving');
      expect(scans).toHaveLength(10);

      const [payload] = saveBook.mock.calls[0];
      expect(payload).toMatchObject({ title: 'Livro pelo ISBN', isbn, photoUrl: null });
      saves.next({ ...payload, id: 'salvo' });
      await vi.waitFor(() => expect(scans).toHaveLength(11));
      expect(queue.items()[0]).toMatchObject({ status: 'saved', book: { id: 'salvo' } });

      scans[1].error(new Error('Imagem insuficiente'));
      await vi.waitFor(() => expect(scans).toHaveLength(12));
      expect(queue.items()[1]).toMatchObject({ status: 'failed', message: 'Imagem insuficiente' });
      expect(queue.counts()).toEqual({ queued: 0, active: 10, saved: 1, failed: 1 });

      const failedId = queue.items()[1].id;
      queue.retry(failedId);
      queue.retry(failedId);
      expect(queue.items()[1]).toMatchObject({ id: failedId, status: 'queued', message: undefined });
      expect(queue.counts()).toEqual({ queued: 1, active: 10, saved: 1, failed: 0 });
      expect(scans).toHaveLength(12);

      scans[2].error(new Error('Não foi possível identificar o livro'));
      await vi.waitFor(() => expect(scans).toHaveLength(13));
      expect(recognizeByIsbn).toHaveBeenLastCalledWith(isbn);
      expect(queue.items()[1].status).toBe('recognizing');

      queue.addIsbn(isbn);
      const discardedId = queue.items()[2].id;
      queue.clearFinished();
      expect(queue.counts()).toEqual({ queued: 1, active: 10, saved: 0, failed: 0 });
      queue.retry(discardedId);
      expect(queue.counts().queued).toBe(1);

      scans[3].next({ title: 'Livro mantido na fila', categories: [] });
      await vi.waitFor(() => expect(saveBook).toHaveBeenCalledTimes(2));
      saves.next({ ...saveBook.mock.calls[1][0], id: 'mantido' });
      await vi.waitFor(() => expect(queue.counts()).toEqual({ queued: 0, active: 10, saved: 1, failed: 0 }));
    } finally {
      active.set(null);
      TestBed.tick();
    }
  });

  it('reaproveita a categoria canônica entre cadastros simultâneos e limita o lote à sessão', async () => {
    const active = signal<Session | null>(session);
    const ensure = vi.fn(async () => ({ id: 'fantasia', name: 'Ficção científica' }));
    const saveBook = vi.fn((book: BookInput) => of({ ...book, id: 'livro' }));
    const recognizeByIsbn = vi.fn<() => Observable<RecognizedBook>>(() =>
      of({ title: 'Livro', photoUrl: null, categories: ['Ficção científica', 'Ficcao cientifica'] }));
    TestBed.configureTestingModule({ providers: [
      { provide: SessionStore, useValue: { user: active, active } },
      { provide: LibraryApi, useValue: { recognizeByIsbn, saveBook } },
      { provide: CatalogResolver, useValue: { ensure } },
    ] });
    const queue = TestBed.inject(BookBatchQueue);
    queue.addIsbn(isbn);
    queue.addIsbn(isbn);

    await vi.waitFor(() => expect(queue.counts().saved).toBe(2));
    expect(ensure).toHaveBeenCalledTimes(1);
    expect(saveBook.mock.calls.map(([book]) => book.categoryIds)).toEqual([['fantasia'], ['fantasia']]);
    expect(queue.items()[0].categories).toEqual(['Ficção científica']);

    const delayed = new Subject<RecognizedBook>();
    recognizeByIsbn.mockReturnValueOnce(delayed);
    queue.addIsbn(isbn);
    active.set({ ...session, userId: 'outro-leitor', token: 'outro-token' });
    expect(queue.items()).toEqual([]);
    TestBed.tick();
    delayed.next({ title: 'Livro da outra sessão', categories: [] });
    await Promise.resolve();
    expect(saveBook).toHaveBeenCalledTimes(2);
  });

  it('reenvia a foto original e mantém em revisão um salvamento não confirmado', async () => {
    const active = signal<Session | null>(session);
    const photo = jpegFixture('livro.jpg');
    const recognize = vi.fn<(_file: File) => Observable<RecognizedBook>>(() =>
      of({ title: 'Livro da foto', categories: [] }));
    recognize.mockReturnValueOnce(throwError(() => new Error('Falha na identificação')));
    const saveBook = vi.fn<(book: BookInput) => Observable<Book>>(book => of({ ...book, id: 'livro' }));
    TestBed.configureTestingModule({ providers: [
      { provide: SessionStore, useValue: { user: active, active } },
      { provide: LibraryApi, useValue: { recognize, saveBook } },
      { provide: CatalogResolver, useValue: {} },
    ] });
    const queue = TestBed.inject(BookBatchQueue);
    queue.addPhotos([photo]);
    await vi.waitFor(() => expect(queue.items()[0]?.status).toBe('failed'));
    const id = queue.items()[0].id;
    queue.retry(id);
    await vi.waitFor(() => expect(queue.items()[0]).toMatchObject({ id, status: 'saved', book: { id: 'livro' } }));
    expect(recognize.mock.calls.every(([file]) => file === photo)).toBe(true);
    expect(recognize).toHaveBeenCalledTimes(2);
    expect(queue.items()).toHaveLength(1);

    saveBook.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 408 })));
    queue.addPhotos([photo]);
    await vi.waitFor(() => expect(queue.items()[1]?.status).toBe('unconfirmed'));
    queue.retry(queue.items()[1].id);
    expect(recognize).toHaveBeenCalledTimes(3);
    expect(saveBook).toHaveBeenCalledTimes(2);
  });

  it('usa a foto enviada como capa só quando marcada e reaproveita a identificação e o upload nos reenvios', async () => {
    const active = signal<Session | null>(session);
    const photo = jpegFixture('captura.jpg');
    const suggestedCover = 'https://example.test/capa-sugerida.jpg';
    const uploadedPath = '/api/book-covers/capa-do-lote';
    const uploadedUrl = new URL(uploadedPath, window.location.origin).href;
    const recognize = vi.fn(() => of({ title: 'Livro identificado', categories: [], photoUrl: suggestedCover }));
    const firstUpload = new Subject<{ path: string }>();
    const uploadCover = vi.fn(() => of({ path: uploadedPath })).mockReturnValueOnce(firstUpload);
    const firstSave = new Subject<Book>();
    const saveBook = vi.fn<(book: BookInput) => Observable<Book>>(book => of({ ...book, id: 'livro' }))
      .mockReturnValueOnce(firstSave);
    TestBed.configureTestingModule({ providers: [
      { provide: SessionStore, useValue: { user: active, active } },
      { provide: LibraryApi, useValue: { recognize, uploadCover, saveBook } },
      { provide: CatalogResolver, useValue: {} },
    ] });
    const queue = TestBed.inject(BookBatchQueue);
    queue.addPhotos([photo], { usePhotoAsCover: true });
    const id = queue.items()[0].id;

    await vi.waitFor(() => expect(uploadCover).toHaveBeenCalledExactlyOnceWith(photo));
    expect(queue.items()[0].status).toBe('uploading-cover');
    expect(queue.items()[0].uploadedCoverUrl).toBeUndefined();
    expect(saveBook).not.toHaveBeenCalled();
    firstUpload.error(new Error('Falha ao enviar a capa'));
    await vi.waitFor(() => expect(queue.items()[0]).toMatchObject({ status: 'failed', message: 'Falha ao enviar a capa' }));

    queue.retry(id);
    await vi.waitFor(() => expect(saveBook).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ photoUrl: uploadedUrl })));
    expect(queue.items()[0]).toMatchObject({ status: 'saving', uploadedCoverUrl: uploadedUrl });
    firstSave.error(new HttpErrorResponse({ status: 400 }));
    await vi.waitFor(() => expect(queue.items()[0].status).toBe('failed'));
    queue.retry(id);
    await vi.waitFor(() => expect(queue.items()[0]).toMatchObject({ status: 'saved', book: { photoUrl: uploadedUrl } }));
    expect(uploadCover).toHaveBeenCalledTimes(2);
    expect(recognize).toHaveBeenCalledOnce();

    queue.addPhotos([photo]);
    await vi.waitFor(() => expect(queue.items()[1]).toMatchObject({ status: 'saved', book: { photoUrl: suggestedCover } }));
    expect(uploadCover).toHaveBeenCalledTimes(2);
  });
});
