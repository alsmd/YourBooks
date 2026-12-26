import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { forkJoin, map } from 'rxjs';
import { EMPTY_FILTERS } from './library.models';
import type {
  Book, BookFilters, BookInput, CatalogEntry, CatalogKind, Credentials, Page,
  RecognizedBook, Session,
} from './library.models';

@Injectable({ providedIn: 'root' })
export class LibraryApi {
  private readonly http = inject(HttpClient);

  authenticate(mode: 'login' | 'register', credentials: Credentials) {
    return this.http.post<Session>('/api/auth/' + mode, credentials);
  }

  books(filters: BookFilters, page: number, pageSize: number, search = '', isbn?: string) {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize)
      .appendAll({ author: filters.authors, publisher: filters.publishers, categories: filters.categories });
    if (search.trim()) params = params.set('search', search.trim());
    if (isbn) params = params.set('isbn', isbn);

    return this.http.get<Page<Book>>('/api/books', { params });
  }

  findBookByIsbn(isbn: string) {
    return this.books(EMPTY_FILTERS, 1, 1, '', isbn).pipe(map(page => page.items[0] ?? null));
  }

  saveBook(book: BookInput, id?: string) {
    return id ? this.http.put<Book>('/api/books/' + id, book) : this.http.post<Book>('/api/books', book);
  }

  deleteBook(id: string) {
    return this.http.delete<void>('/api/books/' + id);
  }

  uploadCover(file: File) {
    const body = new FormData();
    body.append('image', file, file.name);
    return this.http.post<{ path: string }>('/api/book-covers', body);
  }

  updateBookCover(id: string, photoUrl: string) {
    return this.http.patch<void>('/api/books/' + encodeURIComponent(id) + '/cover', { photoUrl });
  }

  recognize(file: File) {
    const body = new FormData();
    body.append('image', file, file.name);
    return this.http.post<RecognizedBook>('/api/books/recognize', body);
  }

  recognizeByIsbn(isbn: string) {
    return this.http.post<RecognizedBook>('/api/books/recognize/isbn', { isbn });
  }

  catalog(kind: CatalogKind, name = '') {
    const params = name.trim() ? new HttpParams().set('name', name.trim()) : new HttpParams();
    return this.http.get<CatalogEntry[]>('/api/' + kind, { params });
  }

  catalogs() {
    return forkJoin({
      authors: this.catalog('authors'),
      publishers: this.catalog('publishers'),
      categories: this.catalog('categories'),
    });
  }

  saveCatalogEntry(kind: CatalogKind, name: string, id?: string) {
    const body = { name: name.trim() };
    return id
      ? this.http.put<CatalogEntry>('/api/' + kind + '/' + id, body)
      : this.http.post<CatalogEntry>('/api/' + kind, body);
  }

  deleteCatalogEntry(kind: CatalogKind, id: string) {
    return this.http.delete<void>('/api/' + kind + '/' + id);
  }
}
