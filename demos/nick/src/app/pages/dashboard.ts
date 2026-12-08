import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InventoryStore } from '../core/store';
import { BarList, countBy } from '../shared/ui';

@Component({
  selector: 'mx-dashboard',
  imports: [BarList, RouterLink],
  template: `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="h-page">Dashboard</h1>
        <p class="text-sm text-muted">{{ assets().length }} computers tracked in {{ store.activeBuildingInfo()?.name ?? 'all buildings' }}</p>
      </div>
      @if (store.canCreate()) {
        <a routerLink="/assets/new" class="btn btn-primary">+ Add asset</a>
      }
    </div>

    <!-- KPI tiles -->
    <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
      @for (k of kpis(); track k.label) {
        <a [routerLink]="k.link" [queryParams]="k.query" class="card card-pad group transition hover:border-accent/50">
          <div class="text-xs font-medium uppercase tracking-wider text-muted">{{ k.label }}</div>
          <div class="mt-2 font-mono text-3xl font-semibold tabular-nums" [class]="k.tone">{{ k.value }}</div>
          <div class="mt-1 text-xs text-muted group-hover:text-fg">{{ k.hint }} →</div>
        </a>
      }
    </div>

    <!-- Needs attention -->
    <section class="card mt-6">
      <div class="border-b border-line px-5 py-3"><h2 class="h-card">Needs attention</h2></div>
      <ul class="grid divide-line sm:grid-cols-2 lg:grid-cols-4 lg:divide-x">
        @for (a of attention(); track a.label) {
          <li>
            <a [routerLink]="a.link" [queryParams]="a.query" class="flex items-center justify-between gap-3 px-5 py-4 hover:bg-raised/60">
              <span class="text-sm">{{ a.label }}</span>
              <span class="badge" [class]="a.value ? 'border-amber-400/30 bg-amber-400/10 text-amber-300' : 'border-line text-muted'">{{ a.value }}</span>
            </a>
          </li>
        }
      </ul>
    </section>

    <!-- Breakdown (FR-27) -->
    <div class="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      @for (b of breakdowns(); track b.title) {
        <section class="card card-pad">
          <h2 class="h-card mb-4">{{ b.title }}</h2>
          <mx-bars [rows]="b.rows" />
        </section>
      }
    </div>
  `,
})
export class DashboardPage {
  protected readonly store = inject(InventoryStore);
  protected readonly assets = this.store.assets;

  protected readonly kpis = computed(() => {
    const list = this.assets();
    const fy = this.store.currentFY;
    const active = list.filter((a) => a.status !== 'Retired');
    return [
      { label: 'Total assets', value: list.length, hint: 'Browse all', link: '/assets', query: {}, tone: '' },
      {
        label: 'In use',
        value: list.filter((a) => a.status === 'In Use').length,
        hint: 'Filter by status',
        link: '/assets',
        query: { status: 'In Use' },
        tone: 'text-emerald-300',
      },
      {
        label: `Due by FY${fy}`,
        value: active.filter((a) => a.replacementFY !== null && a.replacementFY <= fy).length,
        hint: 'Replacement forecast',
        link: '/forecast',
        query: {},
        tone: 'text-accent',
      },
      {
        label: 'Incomplete records',
        value: list.filter((a) => this.store.missingFields(a).length).length,
        hint: 'Show them',
        link: '/assets',
        query: { flag: 'incomplete' },
        tone: 'text-amber-300',
      },
    ];
  });

  protected readonly attention = computed(() => {
    const list = this.assets();
    const inactive = this.store.inactivePeople();
    return [
      { label: 'Needs asset tag', value: list.filter((a) => !a.tag).length, link: '/assets', query: { flag: 'needsTag' } },
      { label: 'Past replacement year', value: list.filter((a) => this.store.isPastReplacement(a)).length, link: '/assets', query: { flag: 'past' } },
      { label: 'Location unknown / missing', value: list.filter((a) => a.location === 'Unknown' || a.status === 'Missing').length, link: '/assets', query: { flag: 'lost' } },
      {
        label: 'Vacant or user inactive',
        value: list.filter((a) => a.assignedUser === 'Vacant' || inactive.has(a.assignedUser)).length,
        link: '/assets',
        query: { flag: 'unassigned' },
      },
    ];
  });

  protected readonly breakdowns = computed(() => {
    const list = this.assets();
    const all = !this.store.activeBuilding();
    return [
      ...(all ? [{ title: 'By building', rows: countBy(list, (a) => this.store.buildingName(a.building)) }] : []),
      { title: 'By status', rows: countBy(list, (a) => a.status) },
      { title: 'By type', rows: countBy(list, (a) => a.type) },
      { title: 'By department', rows: countBy(list, (a) => a.departments) },
      { title: 'By usage category', rows: countBy(list, (a) => a.category) },
      { title: 'By room (top 8)', rows: countBy(list, (a) => this.store.place(a)).slice(0, 8) },
    ];
  });
}
