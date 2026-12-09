import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LibraryApi } from './library-api';

describe('Contrato de filtros e digitalização', () => {
  beforeEach(() => TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  }));

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('envia os nomes repetidos na consulta paginada', () => {
    TestBed.inject(LibraryApi).books({
      authors: ['Tolkien', 'Le Guin'], publishers: ['Harper', 'Aleph'], categories: ['Fantasia', 'Aventura'],
    }, 2, 12).subscribe();

    const request = TestBed.inject(HttpTestingController)
      .expectOne(request => request.url === '/api/books');
    expect(request.request.params.getAll('author')).toEqual(['Tolkien', 'Le Guin']);
    expect(request.request.params.getAll('publisher')).toEqual(['Harper', 'Aleph']);
    expect(request.request.params.getAll('categories')).toEqual(['Fantasia', 'Aventura']);
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('pageSize')).toBe('12');
    request.flush({ items: [], page: 2, pageSize: 12, totalItems: 0, totalPages: 0 });
  });

  it('envia a capa no campo multipart image', () => {
    const file = new File(['fixture'], 'capa.jpg', { type: 'image/jpeg' });
    const cover = 'https://covers.openlibrary.org/b/isbn/0385472579-L.jpg?default=false';
    let responseCover: string | null | undefined;
    TestBed.inject(LibraryApi).recognize(file).subscribe(book => { responseCover = book.photoUrl; });

    const request = TestBed.inject(HttpTestingController).expectOne('/api/books/recognize');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.get('image').name).toBe('capa.jpg');
    request.flush({ title: 'Livro', author: null, publisher: null, categories: [], photoUrl: cover });
    expect(responseCover).toBe(cover);
  });

  it('envia o ISBN em JSON e recebe o mesmo contrato da foto', () => {
    const recognized = {
      title: 'O Hobbit', description: 'Uma aventura.', author: 'J. R. R. Tolkien',
      publisher: 'HarperCollins', categories: ['Fantasia'], photoUrl: null,
    };
    TestBed.inject(LibraryApi).recognizeByIsbn('9780385472579').subscribe(book => {
      expect(book).toEqual(recognized);
    });

    const request = TestBed.inject(HttpTestingController).expectOne('/api/books/recognize/isbn');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ isbn: '9780385472579' });
    request.flush(recognized);
  });
});
