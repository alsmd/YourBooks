import { Component, computed, DestroyRef, ElementRef, inject, OnDestroy, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, type Observable } from 'rxjs';
import { LibraryApi } from '../../core/api/library-api';
import type { RecognizedBook } from '../../core/api/library.models';
import { requestMessage } from '../../core/api/request-state';
import { BookEditor } from '../../shared/book-editor/book-editor';
import { Icon } from '../../shared/ui/icon';
import { normalizeIsbn } from '../../shared/ui/isbn-reader';
import { IsbnScanner } from '../../shared/ui/isbn-scanner';
import { BatchLog } from './batch-log';
import { BookBatchQueue } from './book-batch-queue';
import { CameraFlash } from './camera-flash';
import { captureFrame, prepareImage } from '../../shared/media/book-image';

type RecognitionSource = 'photo' | 'isbn';

@Component({
  selector: 'app-scan-page',
  imports: [RouterLink, Icon, BookEditor, IsbnScanner, BatchLog, CameraFlash],
  templateUrl: './scan-page.html',
  styleUrl: './scan-page.scss',
})
export class ScanPage implements OnDestroy {
  private readonly api = inject(LibraryApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly queue = inject(BookBatchQueue);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly batchLog = viewChild(BatchLog);
  private stream: MediaStream | null = null;
  protected readonly cameraActive = signal(false);
  protected readonly cameraLoading = signal(false);
  protected readonly imageLoading = signal(false);
  protected readonly queuedCameraPhotos = signal(0);
  protected readonly analyzingSource = signal<RecognitionSource | null>(null);
  protected readonly analyzing = computed(() => this.analyzingSource() !== null);
  protected readonly busy = computed(() => this.analyzing() || this.imageLoading() || this.cameraLoading());
  protected readonly isbnInput = signal('');
  protected readonly file = signal<File | null>(null);
  protected readonly preview = signal<string | null>(null);
  protected readonly result = signal<RecognizedBook | null>(null);
  protected readonly resultSource = signal<RecognitionSource | null>(null);
  protected readonly editorOpen = signal(false);
  protected readonly dialogOpen = computed(() => this.editorOpen() || !!this.batchLog()?.dialogOpen());
  protected readonly batchMode = signal(false);
  protected readonly usePhotoAsCover = signal(false);
  protected readonly error = signal('');

  protected async startCamera(): Promise<void> {
    if (this.cameraLoading() || this.analyzing() || this.imageLoading()) return;
    this.error.set('');

    if (!navigator.mediaDevices?.getUserMedia) {
      this.error.set('A câmera do navegador precisa de HTTPS ou localhost. Use o seletor de fotos neste dispositivo.');
      return;
    }

    this.cameraLoading.set(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
      if (this.destroyRef.destroyed) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      this.stream = stream;
      const video = this.video().nativeElement;
      video.srcObject = stream;
      this.cameraActive.set(true);
      await video.play();
    } catch {
      this.stopCamera();
      this.error.set('Não foi possível abrir a câmera. Verifique a permissão ou selecione uma foto da galeria.');
    } finally {
      this.cameraLoading.set(false);
    }
  }

  protected stopCamera(): void {
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    if (this.cameraActive() && !this.destroyRef.destroyed) this.video().nativeElement.srcObject = null;
    this.cameraActive.set(false);
    this.queuedCameraPhotos.set(0);
  }

  protected async takePhoto(): Promise<void> {
    if (this.imageLoading()) return;
    this.error.set('');
    this.imageLoading.set(true);
    try {
      const next = await captureFrame(this.video().nativeElement);
      if (this.destroyRef.destroyed) return;
      if (this.batchMode()) {
        if (this.enqueuePhotos([next], 'Foto da câmera')) this.queuedCameraPhotos.update(count => count + 1);
      } else {
        this.updateFile(next);
      }
    } catch (error) {
      this.error.set(requestMessage(error, 'Não foi possível tirar a foto.'));
    } finally {
      this.imageLoading.set(false);
    }
  }

  protected async chooseFile(input: HTMLInputElement): Promise<void> {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;

    if (this.batchMode()) {
      this.enqueuePhotos(files);
      return;
    }

    const [selected] = files;
    if (!selected || this.analyzing() || this.imageLoading()) return;

    this.error.set('');
    this.imageLoading.set(true);
    try {
      const next = await prepareImage(selected);
      if (!this.destroyRef.destroyed) this.updateFile(next);
    } catch (error) {
      this.error.set(requestMessage(error, 'Não foi possível abrir essa imagem.'));
    } finally {
      this.imageLoading.set(false);
    }
  }

  protected toggleBatch(): void {
    if (this.busy() || this.editorOpen()) return;
    this.batchMode.update(active => !active);
    this.queuedCameraPhotos.set(0);
    this.error.set('');
  }

  private enqueuePhotos(files: File[], label?: string): boolean {
    const added = this.queue.addPhotos(files, { label, usePhotoAsCover: this.usePhotoAsCover() });
    this.error.set(added ? '' : 'Entre na sua conta para usar o cadastro em lote.');
    return added;
  }

  protected clearPhoto(): void {
    this.updateFile(null);
    this.error.set('');
  }

  private updateFile(file: File | null): void {
    this.stopCamera();
    const oldUrl = this.preview();
    if (oldUrl) URL.revokeObjectURL(oldUrl);

    this.preview.set(file ? URL.createObjectURL(file) : null);
    this.file.set(file);
    this.result.set(null);
    this.resultSource.set(null);
  }

  protected async identify(): Promise<void> {
    const image = this.file();
    if (!image || this.busy() || this.editorOpen()) return;
    if (this.resultSource() === 'photo' && this.result()) {
      this.editorOpen.set(true);
      return;
    }

    await this.recognize('photo', this.api.recognize(image));
  }

  protected async identifyIsbn(input = this.isbnInput()): Promise<void> {
    if (this.dialogOpen() || (!this.batchMode() && this.busy())) return;
    const isbn = normalizeIsbn(input);
    if (!isbn) {
      this.error.set('Informe um ISBN válido de 10 ou 13 caracteres.');
      return;
    }

    if (this.batchMode()) {
      if (this.queue.addIsbn(isbn)) {
        this.isbnInput.set('');
        this.error.set('');
      } else this.error.set('Entre na sua conta para usar o cadastro em lote.');
      return;
    }

    this.isbnInput.set(isbn);
    this.stopCamera();
    await this.recognize('isbn', this.api.recognizeByIsbn(isbn));
  }

  private async recognize(source: RecognitionSource, request: Observable<RecognizedBook>): Promise<void> {
    this.error.set('');
    this.analyzingSource.set(source);
    try {
      const recognized = await firstValueFrom(request.pipe(takeUntilDestroyed(this.destroyRef)));
      if (!this.destroyRef.destroyed) {
        this.result.set(recognized);
        this.resultSource.set(source);
        this.editorOpen.set(true);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) this.error.set(requestMessage(error, 'Não foi possível identificar o livro.'));
    } finally {
      this.analyzingSource.set(null);
    }
  }

  protected finish(): void {
    this.editorOpen.set(false);
    void this.router.navigate(['/catalogo']);
  }

  ngOnDestroy(): void {
    this.stream?.getTracks().forEach(track => track.stop());
    const url = this.preview();
    if (url) URL.revokeObjectURL(url);
  }
}
