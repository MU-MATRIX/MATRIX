import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Asset } from '../core/models';
import { InventoryStore } from '../core/store';

type GroupBy = 'department' | 'building';

@Component({
  selector: 'mx-forecast',
  imports: [RouterLink],
  template: `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="h-page">Replacement forecast</h1>
        <p class="text-sm text-muted">Machines due for replacement by fiscal year (July–June). Retired and surplus machines are left out.</p>
      </div>
    </div>

    <div class="no-print mb-4 inline-flex rounded-lg border border-line bg-surface p-1 text-sm" role="tablist" aria-label="Group by">
      @for (g of groups; track g.id) {
        <button role="tab" class="rounded-md px-3 py-1.5 transition" [attr.aria-selected]="groupBy() === g.id"
          [class]="groupBy() === g.id ? 'bg-accent text-accent-ink' : 'text-muted hover:text-fg'" (click)="groupBy.set(g.id)">{{ g.label }}</button>
      }
    </div>

    <!-- Year cards -->
    <div class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
      @for (y of years(); track y.label) {
        <div class="card px-4 py-3" [class.border-red-400/40]="y.overdue">
          <div class="text-xs text-muted">{{ y.label }}</div>
          <div class="font-mono text-2xl font-semibold tabular-nums" [class.text-red-300]="y.overdue && y.total">{{ y.total }}</div>
        </div>
      }
    </div>

    <!-- Pivot table (FR-23) -->
    <div class="card overflow-x-auto">
      <table class="table">
        <thead>
          <tr>
            <th>{{ groupLabel() }}</th>
            @for (y of years(); track y.label) { <th class="text-right">{{ y.label }}</th> }
            <th class="text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          @for (row of pivot(); track row.group) {
            <tr>
              <td class="font-medium">{{ row.group }}</td>
              @for (c of row.cells; track $index) {
                <td class="text-right font-mono tabular-nums" [class.text-muted]="!c" [class.text-red-300]="c && years()[$index].overdue">{{ c || '·' }}</td>
              }
              <td class="text-right font-mono font-semibold tabular-nums">{{ row.total }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    <p class="mt-2 text-xs text-muted">
      Machines in more than one department are counted once per department.
    </p>

    <!-- FR-24 -->
    <section class="card mt-6">
      <div class="border-b border-line px-5 py-3"><h2 class="h-card">Past their replacement year ({{ overdue().length }})</h2></div>
      <div class="max-h-96 overflow-auto">
        <table class="table">
          <thead><tr><th>Name</th><th>Model</th><th>Room</th><th>Department</th><th class="text-right">Due</th></tr></thead>
          <tbody>
            @for (a of overdue(); track a.id) {
              <tr>
                <td><a [routerLink]="['/assets', a.id]" class="text-accent hover:underline">{{ a.name || a.serial }}</a></td>
                <td>{{ a.model }}</td>
                <td>{{ store.place(a) }}</td>
                <td>{{ a.departments.join(', ') }}</td>
                <td class="text-right font-mono text-red-300">FY{{ a.replacementFY }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class ForecastPage {
  protected readonly store = inject(InventoryStore);
  protected readonly groupBy = signal<GroupBy>('department');
  protected readonly groups: { id: GroupBy; label: string }[] = [
    { id: 'department', label: 'By department' },
    { id: 'building', label: 'By building' },
  ];

  private readonly active = computed(() =>
    this.store.assets().filter((a) => a.status !== 'Retired' && a.status !== 'Surplus'),
  );

  /** Buckets: overdue, current FY … +5, later, not set. */
  protected readonly years = computed(() => {
    const fy = this.store.currentFY;
    const buckets: { label: string; overdue: boolean; test: (a: Asset) => boolean }[] = [
      { label: `Before FY${fy}`, overdue: true, test: (a) => a.replacementFY !== null && a.replacementFY < fy },
    ];
    for (let y = fy; y <= fy + 5; y++) buckets.push({ label: `FY${y}`, overdue: false, test: (a) => a.replacementFY === y });
    buckets.push({ label: 'Not set', overdue: false, test: (a) => a.replacementFY === null || a.replacementFY > fy + 5 });
    buckets[buckets.length - 1].label = `Later / not set`;
    return buckets.map((b) => {
      const items = this.active().filter(b.test);
      return { ...b, total: items.length };
    });
  });

  protected readonly pivot = computed(() => {
    const g = this.groupBy();
    const keyOf = (a: Asset) =>
      g === 'department' ? a.departments : [this.store.buildingName(a.building)];
    const groups = new Set(this.active().flatMap(keyOf));
    return [...groups].sort().map((group) => {
      const items = this.active().filter((a) => keyOf(a).includes(group));
      const cells = this.years().map((y) => items.filter(y.test).length);
      return { group, cells, total: items.length };
    });
  });

  protected readonly overdue = computed(() =>
    this.active()
      .filter((a) => this.store.isPastReplacement(a))
      .sort((a, b) => a.replacementFY! - b.replacementFY!),
  );

  groupLabel() {
    return this.groupBy() === 'department' ? 'Department' : 'Building';
  }

}
