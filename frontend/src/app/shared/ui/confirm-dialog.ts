import { AfterViewInit, Component, ElementRef, input, output, viewChild } from '@angular/core';

@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog #dialog aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-description"
      (cancel)="$event.preventDefault(); dismissed.emit()">
      <h2 id="confirm-dialog-title">{{ title() }}</h2>
      <p id="confirm-dialog-description" class="muted">{{ description() }}</p>
      <div class="actions">
        <button class="btn secondary" type="button" (click)="dismissed.emit()">Cancelar</button>
        <button class="btn primary" type="button" (click)="confirmed.emit()">{{ confirmLabel() }}</button>
      </div>
    </dialog>
  `,
  styles: `
    dialog { inset: 0; margin: auto; width: min(26rem, calc(100% - 2rem)); padding: 1.15rem;
      border: 1px solid var(--border); border-radius: .85rem; color: var(--ink); background: var(--surface); }
    dialog::backdrop { background: color-mix(in srgb, var(--ink) 52%, transparent); }
    p { margin-top: .45rem; }
    .actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: .55rem; margin-top: 1rem; }
  `,
})
export class ConfirmDialog implements AfterViewInit {
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly confirmLabel = input.required<string>();
  readonly confirmed = output<void>();
  readonly dismissed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  ngAfterViewInit(): void { this.dialog().nativeElement.showModal(); }
}
