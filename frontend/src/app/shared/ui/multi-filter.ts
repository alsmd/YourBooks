import { Component, computed, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { catalogKey } from '../../core/catalog/catalog-match';
import type { CatalogEntry } from '../../core/api/library.models';
import { Icon } from './icon';

@Component({
  selector: 'app-multi-filter',
  imports: [Icon],
  host: { '(document:click)': 'outside($event)' },
  templateUrl: './multi-filter.html',
  styleUrl: './multi-filter.scss',
})
export class MultiFilter {
  readonly label = input.required<string>();
  readonly entries = input<readonly CatalogEntry[]>([]);
  readonly selected = input<readonly string[]>([]);
  readonly selectionChange = output<string[]>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly details = viewChild.required<ElementRef<HTMLDetailsElement>>('details');
  private readonly summary = viewChild.required<ElementRef<HTMLElement>>('summary');
  protected readonly search = signal('');
  protected readonly options = computed(() => {
    const term = catalogKey(this.search());
    const values = [...this.selected(), ...this.entries().map(entry => entry.name)];
    return [...new Map(values.map(value => [catalogKey(value), value])).values()]
      .filter(value => catalogKey(value).includes(term));
  });
  protected readonly custom = computed(() => {
    const value = this.search().trim();
    return value && !this.options().some(option => catalogKey(option) === catalogKey(value)) ? value : '';
  });

  protected isSelected(value: string): boolean {
    return this.selected().some(option => catalogKey(option) === catalogKey(value));
  }

  protected toggle(value: string): void {
    if (this.isSelected(value)) {
      this.selectionChange.emit(this.selected().filter(option => catalogKey(option) !== catalogKey(value)));
    } else {
      this.selectionChange.emit([...this.selected(), value]);
    }
  }

  protected outside(event: MouseEvent): void {
    if (event.target instanceof Node && !this.host.nativeElement.contains(event.target)) {
      this.details().nativeElement.open = false;
    }
  }

  protected close(): void {
    this.details().nativeElement.open = false;
    this.summary().nativeElement.focus();
  }
}
