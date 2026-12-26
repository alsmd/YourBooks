import { Component, input } from '@angular/core';

@Component({
  selector: 'app-camera-flash',
  host: { 'aria-hidden': 'true' },
  template: `
    @for (capture of [count()]; track capture) {
      @if (capture) { <span class="capture-flash"></span> }
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    .capture-flash { position: absolute; inset: 0; background: #fff; opacity: 0; }
    @media (prefers-reduced-motion: no-preference) {
      .capture-flash { animation: capture-flash 280ms ease-out both; }
    }
    @media (prefers-reduced-motion: reduce) {
      .capture-flash { display: none; }
    }
    @keyframes capture-flash {
      from { opacity: .6; }
      to { opacity: 0; }
    }
  `,
})
export class CameraFlash {
  readonly count = input.required<number>();
}
