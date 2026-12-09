import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-icon',
  host: { 'aria-hidden': 'true' },
  template: '<span [style.inline-size.px]="size()" [style.block-size.px]="size()" [style.--icon-mask]="mask()"></span>',
  styles: `
    :host { display: inline-flex; flex: none; line-height: 0; }
    span { display: block; background: currentColor; mask: var(--icon-mask) center / contain no-repeat;
      -webkit-mask: var(--icon-mask) center / contain no-repeat; }
  `,
})
export class Icon {
  readonly name = input.required<string>();
  readonly size = input(20);
  protected readonly mask = computed(() => 'url("icons/' + this.name() + '.svg")');
}
