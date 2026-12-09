import { Component, computed, input, output } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'app-feedback',
  imports: [Icon],
  template: `
    <section class="feedback surface" [attr.role]="kind() === 'error' ? 'alert' : 'status'">
      <span class="feedback-icon" [class.error]="kind() === 'error'">
        <app-icon [name]="resolvedIcon()" [size]="25" [class.spin]="kind() === 'loading'" />
      </span>
      <p class="feedback-title">{{ title() }}</p>
      @if (description()) { <p class="muted">{{ description() }}</p> }
      @if (actionLabel()) {
        <button class="btn secondary" type="button" (click)="action.emit()">{{ actionLabel() }}</button>
      }
    </section>
  `,
  styles: `
    .feedback { padding: clamp(1.8rem, 7vw, 3.75rem) 1.25rem; text-align: center; display: grid; place-items: center; gap: .55rem; }
    .feedback-icon { display: grid; place-items: center; width: 3.4rem; aspect-ratio: 1; border-radius: 1.15rem;
      background: var(--sky); color: var(--primary); margin-bottom: .3rem; }
    .feedback-icon.error { background: var(--danger-soft); color: var(--danger); }
    .feedback-title { font-weight: 800; font-size: 1.14rem; }
    .muted { max-width: 35ch; }
    .btn { margin-top: .65rem; }
  `,
})
export class Feedback {
  readonly kind = input<'empty' | 'error' | 'loading'>('empty');
  readonly icon = input('book-open');
  readonly title = input.required<string>();
  readonly description = input('');
  readonly actionLabel = input('');
  readonly action = output<void>();
  readonly resolvedIcon = computed(() => this.kind() === 'loading' ? 'loader-circle' :
    this.kind() === 'error' ? 'circle-exclamation-point' : this.icon());
}
