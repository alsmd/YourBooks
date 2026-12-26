import { Injectable, inject } from '@angular/core';
import { switchMap, throwError } from 'rxjs';
import { LibraryApi } from '../../core/api/library-api';
import { MAX_IMAGE_BYTES } from '../../core/api/library.models';

@Injectable({ providedIn: 'root' })
export class BookCoverUpload {
  private readonly api = inject(LibraryApi);

  upload(file: File) {
    if (!file.size || file.size > MAX_IMAGE_BYTES) {
      return throwError(() => new Error('Selecione uma foto com até 8 MiB.'));
    }

    return this.api.uploadCover(file).pipe(switchMap(async ({ path }) => {
      const url = new URL(path, window.location.origin).href;
      const image = new Image();
      image.referrerPolicy = 'no-referrer';
      image.src = url;
      await image.decode().catch(() => { throw new Error('Não foi possível abrir a prévia da foto enviada.'); });
      return url;
    }));
  }
}
