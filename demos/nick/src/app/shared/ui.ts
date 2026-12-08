import { Component, computed, input } from '@angular/core';
import { Status } from '../core/models';

const STATUS_STYLES: Record<Status, string> = {
  'In Use': 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  'In Transit': 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  'In Storage': 'border-slate-400/30 bg-slate-400/10 text-slate-300',
  'Under Repair': 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  Missing: 'border-red-400/30 bg-red-400/10 text-red-300',
  Surplus: 'border-violet-400/30 bg-violet-400/10 text-violet-300',
  Retired: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-400',
};

@Component({
  selector: 'mx-status',
  template: `<span class="badge {{ cls() }}"><span class="size-1.5 rounded-full bg-current"></span>{{ status() }}</span>`,
})
export class StatusBadge {
  readonly status = input.required<Status>();
  protected readonly cls = computed(() => STATUS_STYLES[this.status()] ?? '');
}

/** Tiny horizontal bar chart (no chart library needed). */
@Component({
  selector: 'mx-bars',
  template: `
    <ul class="space-y-2.5">
      @for (row of rows(); track row.label) {
        <li>
          <div class="mb-1 flex justify-between text-sm">
            <span class="truncate pr-2">{{ row.label }}</span>
            <span class="font-mono text-muted tabular-nums">{{ row.value }}</span>
          </div>
          <div class="h-1.5 rounded-full bg-raised" role="presentation">
            <div class="h-1.5 rounded-full bg-accent/80" [style.width.%]="(row.value / max()) * 100"></div>
          </div>
        </li>
      } @empty {
        <li class="text-sm text-muted">No data</li>
      }
    </ul>
  `,
})
export class BarList {
  readonly rows = input.required<{ label: string; value: number }[]>();
  protected readonly max = computed(() => Math.max(1, ...this.rows().map((r) => r.value)));
}

export function countBy<T>(items: T[], key: (t: T) => string | string[]) {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = key(it);
    for (const v of Array.isArray(k) ? k : [k]) m.set(v || '—', (m.get(v || '—') ?? 0) + 1);
  }
  return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}
