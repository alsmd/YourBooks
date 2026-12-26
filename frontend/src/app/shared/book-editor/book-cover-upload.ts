import { Injectable, inject } from '@angular/core';
import { defer, switchMap } from 'rxjs';
import { LibraryApi } from '../../core/api/library-api';
import { prepareImage } from '../media/book-image';

@Injectable({ providedIn: 'root' })
export class BookCoverUpload {
  private readonly api = inject(LibraryApi);

  upload(file: File) {
    return defer(() => prepareImage(file)).pipe(
      switchMap(image => this.api.uploadCover(image)),
      switchMap(async ({ path }) => {
        const url = new URL(path, window.location.origin).href;
        const image = new Image();
        image.referrerPolicy = 'no-referrer';
        image.src = url;
        await image.decode().catch(() => { throw new Error('Não foi possível abrir a prévia da foto enviada.'); });
        return url;
      }),
    );
  }
}
