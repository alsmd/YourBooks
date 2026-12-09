import { Component } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'app-brand',
  imports: [Icon],
  template: `
    <span class="mark"><app-icon name="book-open" [size]="21" /></span>
    <span>Your<span class="accent">Books</span></span>
  `,
  styles: `
    :host { display: inline-flex; align-items: center; gap: .65rem; color: var(--ink); font-size: 1.3rem;
      font-weight: 800; letter-spacing: -.055em; white-space: nowrap; }
    .mark { display: grid; place-items: center; width: 2.45rem; aspect-ratio: 1; color: var(--on-primary);
      background: var(--primary); border-radius: .75rem; }
    .accent { color: var(--primary); }
  `,
})
export class Brand {}
