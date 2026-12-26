import { AfterViewInit, Component, DestroyRef, ElementRef, inject, OnDestroy, OnInit, output, signal, viewChild } from '@angular/core';
import { requestMessage } from '../../core/api/request-state';
import { Icon } from '../../shared/ui/icon';
import { BatchLog } from './batch-log';
import { BookBatchQueue } from './book-batch-queue';
import { CameraFlash } from './camera-flash';
import { captureFrame } from '../../shared/media/book-image';

@Component({
  selector: 'app-catalog-scan',
  imports: [BatchLog, CameraFlash, Icon],
  templateUrl: './catalog-scan.html',
  styleUrl: './catalog-scan.scss',
})
export class CatalogScan implements OnInit, AfterViewInit, OnDestroy {
  readonly closed = output<void>();
  private readonly destroyRef = inject(DestroyRef);
  private readonly queue = inject(BookBatchQueue);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly scanner = viewChild.required<ElementRef<HTMLDialogElement>>('scanner');
  protected readonly counts = this.queue.counts;
  protected readonly opening = signal(true);
  protected readonly ready = signal(false);
  protected readonly capturing = signal(false);
  protected readonly captures = signal(0);
  protected readonly usePhotoAsCover = signal(false);
  protected readonly error = signal('');
  private stream: MediaStream | null = null;

  ngOnInit(): void { void this.startCamera(); }

  ngAfterViewInit(): void { this.scanner().nativeElement.showModal(); }

  private async startCamera(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.error.set('A câmera do navegador precisa de HTTPS ou localhost.');
      this.opening.set(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
      if (this.destroyRef.destroyed || !this.scanner().nativeElement.open) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      this.stream = stream;
      const video = this.video().nativeElement;
      video.srcObject = stream;
      await video.play();
      if (!this.destroyRef.destroyed) this.ready.set(true);
    } catch {
      this.stopCamera();
      if (!this.destroyRef.destroyed) {
        this.error.set('Não foi possível abrir a câmera. Verifique as permissões do navegador.');
      }
    } finally {
      if (!this.destroyRef.destroyed) this.opening.set(false);
    }
  }

  protected async takePhoto(): Promise<void> {
    if (!this.ready() || this.capturing()) return;
    this.error.set('');
    this.capturing.set(true);
    try {
      const photo = await captureFrame(this.video().nativeElement);
      if (this.destroyRef.destroyed || !this.scanner().nativeElement.open) return;
      if (!this.queue.addPhotos([photo], { label: 'Foto da câmera', usePhotoAsCover: this.usePhotoAsCover() })) {
        throw new Error('Entre na sua conta para adicionar fotos à fila.');
      }
      this.captures.update(count => count + 1);
    } catch (error) {
      if (!this.destroyRef.destroyed) this.error.set(requestMessage(error, 'Não foi possível tirar a foto.'));
    } finally {
      if (!this.destroyRef.destroyed) this.capturing.set(false);
    }
  }

  private stopCamera(): void {
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
  }

  ngOnDestroy(): void { this.stopCamera(); }
}
