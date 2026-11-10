import { Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { Api, localDate, isoDate } from '../core/api';
import { Icon } from '../shared/icon';
import { State, Pager, AlertEvents } from '../shared/ui';
import { MeasurementChart } from '../shared/chart';
import { openEditor, confirm, Field } from '../shared/dialogs';
export const targetOptions = (plants: any[], spaces: any[]) => [
  ...plants.map((p) => ({ value: `plant:${p.id}`, label: `Plant · ${p.title}` })),
  ...spaces.map((s) => ({ value: `space:${s.id}`, label: `Space · ${s.name}` })),
];
export function expandTarget(value: any) {
  const { target, ...rest } = value;
  const [target_type, target_id] = target.split(':');
  return { ...rest, target_type, target_id };
}
@Component({
  standalone: true,
  imports: [ReactiveFormsModule, DatePipe, Icon, State, Pager, AlertEvents, MeasurementChart],
  template: `<header class="page-heading">
      <div>
        <span class="eyebrow">THE BIGGER PICTURE</span>
        <h1>See how they’re growing.</h1>
        <p>Find the patterns behind your plants’ good days.</p>
      </div>
      <button class="btn primary" (click)="editAlert()"><pm-icon name="plus" />Create alert</button>
    </header>
    @if (loading() || error()) {
      <pm-state [loading]="loading()" [error]="error()" (retry)="load()" />
    } @else {
      <details class="panel filters-panel" [open]="filtersOpen">
        <summary><pm-icon name="chart" />Filters and time range</summary>
        <form class="monitoring-filters" [formGroup]="filters" (ngSubmit)="loadChart()">
          <div class="field">
            <label for="chart-space">Space</label
            ><select id="chart-space" formControlName="space_id">
              <option value="">All spaces</option>
              @for (space of spaces; track space.id) {
                <option [value]="space.id">{{ space.name }}</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="chart-type">Measurement</label
            ><select id="chart-type" formControlName="measurement_type">
              @for (type of numericTypes; track type.id) {
                <option [value]="type.id">{{ type.label }} ({{ type.unit || 'value' }})</option>
              }
            </select>
          </div>
          <div class="field">
            <label for="chart-period">Period</label
            ><select id="chart-period" formControlName="period">
              <option value="1">Last 24 hours</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="custom">Custom range</option>
            </select>
          </div>
          <div class="field">
            <label for="chart-granularity">Group readings</label
            ><select id="chart-granularity" formControlName="granularity">
              <option value="hour">Hourly</option>
              <option value="day">Daily</option>
            </select>
          </div>
          <div class="field plant-comparison">
            <label for="chart-plants">Compare plants (optional)</label
            ><select
              id="chart-plants"
              multiple
              formControlName="plant_ids"
              size="3"
              aria-describedby="compare-hint"
            >
              @for (plant of plants; track plant.id) {
                <option [value]="plant.id">{{ plant.title }}</option>
              }</select
            ><small id="compare-hint">Select several to compare, or leave empty for all.</small>
          </div>
          @if (filters.controls.period.value === 'custom') {
            <div class="field">
              <label for="chart-from">From</label
              ><input id="chart-from" type="datetime-local" formControlName="from" />
            </div>
            <div class="field">
              <label for="chart-to">To</label
              ><input id="chart-to" type="datetime-local" formControlName="to" />
            </div>
          }
          <button class="btn primary" type="submit" [disabled]="chartLoading()">
            Apply filters
          </button>
        </form>
      </details>
      <section class="panel chart-panel">
        <div class="section-heading">
          <div>
            <span class="eyebrow">OBSERVATIONS OVER TIME</span>
            <h2>{{ selectedType()?.label || 'Plant measurements' }}</h2>
          </div>
          <span class="badge"
            >{{ chart().granularity === 'hour' ? 'Hourly' : 'Daily' }} averages</span
          >
        </div>
        @if (chartLoading() || chartError()) {
          <pm-state [loading]="chartLoading()" [error]="chartError()" (retry)="loadChart()" />
        } @else {
          <pm-chart
            [points]="chart().points || []"
            [events]="chart().events || []"
            [granularity]="chart().granularity || 'day'"
          />
        }
        @if (chart().events?.length) {
          <details class="care-events">
            <summary>Care and photo events ({{ chart().events.length }})</summary>
            @for (event of chart().events; track event.id) {
              <p>{{ event.at | date: 'short' }} · {{ event.plant_title }} · {{ event.label }}</p>
            }
          </details>
        }
      </section>
      <section>
        <div class="section-heading">
          <div>
            <span class="eyebrow">A GENTLE HEADS-UP</span>
            <h2>Your alert rules</h2>
          </div>
          <button class="btn" (click)="editAlert()"><pm-icon name="plus" />Create alert</button>
        </div>
        @if (alerts().length) {
          <div class="rule-grid">
            @for (rule of alerts(); track rule.id) {
              <article class="panel rule-card">
                <div class="section-heading">
                  <span class="rule-icon"><pm-icon name="alert" /></span
                  ><label class="switch-label"
                    ><input
                      type="checkbox"
                      [checked]="rule.is_active"
                      (change)="toggle(rule, $any($event.target).checked)"
                      [attr.aria-label]="'Enable ' + rule.name"
                    /><span>{{ rule.is_active ? 'Active' : 'Paused' }}</span></label
                  >
                </div>
                <h3>{{ rule.name }}</h3>
                <p>
                  {{ targetName(rule) }}<br />{{ typeName(rule.measurement_type_id) }}
                  {{ operators[rule.condition] }} {{ rule.threshold_value }}
                </p>
                <div class="card-actions">
                  <button class="btn small" (click)="editAlert(rule)">
                    <pm-icon name="edit" />Edit rule</button
                  ><button
                    class="icon-btn"
                    [attr.aria-label]="'Remove ' + rule.name"
                    (click)="remove(rule)"
                  >
                    <pm-icon name="trash" />
                  </button>
                </div>
              </article>
            }
          </div>
        } @else {
          <pm-state
            title="A little help keeping watch"
            message="Set a threshold and we’ll highlight plants that need attention."
            action="Create your first alert"
            icon="alert"
            (act)="editAlert()"
          />
        }
      </section>
      <section class="panel">
        <div class="section-heading">
          <h2>Alert history</h2>
          <label class="inline-label"
            >Show<select
              [value]="eventStatus"
              (change)="eventStatus = $any($event.target).value; loadEvents(1)"
            >
              <option value="">All events</option>
              <option value="active">Active</option>
              <option value="resolved">Resolved</option>
            </select></label
          >
        </div>
        @if (eventError()) {
          <pm-state [error]="eventError()" (retry)="loadEvents(1)" />
        } @else if (events().length) {
          <pm-alert-events [events]="events()" (resolve)="resolve($event)" />
        } @else {
          <p class="muted">No alert events in this view.</p>
        }
        <pm-pager [page]="eventPage" [total]="eventTotal" (change)="loadEvents($event)" />
      </section>
    }`,
})
export class Monitoring {
  api = inject(Api);
  dialog = inject(MatDialog);
  loading = signal(true);
  error = signal('');
  chartLoading = signal(false);
  chartError = signal('');
  chart = signal<any>({});
  alerts = signal<any[]>([]);
  events = signal<any[]>([]);
  eventError = signal('');
  eventPage = 1;
  eventTotal = 0;
  eventStatus = '';
  plants: any[] = [];
  spaces: any[] = [];
  types: any[] = [];
  numericTypes: any[] = [];
  filtersOpen = innerWidth >= 600;
  operators: Record<string, string> = { lt: '<', lte: '≤', gt: '>', gte: '≥', eq: '=' };
  filters = inject(FormBuilder).nonNullable.group({
    space_id: [''],
    measurement_type: [''],
    plant_ids: [[] as string[]],
    period: ['7'],
    granularity: ['day'],
    from: [localDate(new Date(Date.now() - 7 * 86400000))],
    to: [localDate()],
  });
  constructor() {
    void this.load();
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      [this.plants, this.spaces, this.types] = await Promise.all([
        this.api.all('/plants'),
        this.api.all('/spaces'),
        this.api.all('/measurement-types'),
      ]);
      this.numericTypes = this.types.filter((t) => t.data_type === 'numeric');
      if (!this.filters.controls.measurement_type.value)
        this.filters.controls.measurement_type.setValue(
          (this.numericTypes.find((t) => t.key === 'soil_humidity') ?? this.numericTypes[0])?.id ??
            '',
        );
      this.alerts.set(await this.api.all('/alerts'));
      await Promise.all([this.loadChart(), this.loadEvents(1)]);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
  selectedType() {
    return this.types.find((t) => t.id === this.filters.controls.measurement_type.value);
  }
  async loadChart() {
    this.chartLoading.set(true);
    this.chartError.set('');
    try {
      const f = this.filters.getRawValue();
      const query = new URLSearchParams({
        granularity: f.granularity,
        from:
          f.period === 'custom'
            ? isoDate(f.from)
            : new Date(Date.now() - Number(f.period) * 86400000).toISOString(),
        to: f.period === 'custom' ? isoDate(f.to) : new Date().toISOString(),
      });
      if (f.space_id) query.set('space_id', f.space_id);
      if (f.measurement_type) query.set('measurement_type', f.measurement_type);
      if (f.plant_ids.length) query.set('plant_id', f.plant_ids.join(','));
      this.chart.set(await this.api.get('/monitoring/charts?' + query));
    } catch (e) {
      this.chartError.set((e as Error).message);
    } finally {
      this.chartLoading.set(false);
    }
  }
  typeName(id: string) {
    return this.types.find((t) => t.id === id)?.label ?? 'Measurement';
  }
  targetName(rule: any) {
    return (
      (rule.target_type === 'plant'
        ? this.plants.find((p) => p.id === rule.target_id)?.title
        : this.spaces.find((s) => s.id === rule.target_id)?.name) ?? 'Historical target'
    );
  }
  editAlert(rule?: any) {
    if (!this.plants.length && !this.spaces.length) {
      this.api.notify('Create a space or plant first.');
      return;
    }
    const fields: Field[] = [
      { key: 'name', label: 'Alert name', required: true, value: rule?.name },
      {
        key: 'measurement_type_id',
        label: 'Measurement',
        kind: 'select',
        required: true,
        value: rule?.measurement_type_id,
        options: this.numericTypes.map((t) => ({
          value: t.id,
          label: `${t.label} (${t.unit || 'value'})`,
        })),
      },
      {
        key: 'target',
        label: 'Watch',
        kind: 'select',
        required: true,
        value: rule ? `${rule.target_type}:${rule.target_id}` : undefined,
        options: targetOptions(this.plants, this.spaces),
      },
      {
        key: 'condition',
        label: 'Condition',
        kind: 'select',
        value: rule?.condition ?? 'lt',
        options: [
          { value: 'lt', label: 'Less than (<)' },
          { value: 'lte', label: 'Less than or equal (≤)' },
          { value: 'gt', label: 'Greater than (>)' },
          { value: 'gte', label: 'Greater than or equal (≥)' },
          { value: 'eq', label: 'Equal (=)' },
        ],
      },
      {
        key: 'threshold_value',
        label: 'Threshold',
        kind: 'number',
        required: true,
        value: rule?.threshold_value ?? 20,
      },
    ];
    openEditor(this.dialog, {
      title: rule ? 'Edit alert rule' : 'Create an alert',
      fields,
      save: (v) =>
        rule
          ? this.api.patch(`/alerts/${rule.id}`, expandTarget(v))
          : this.api.send('/alerts', expandTarget(v)),
    }).subscribe((saved) => {
      if (saved) {
        this.api.notify('Alert rule saved.');
        void this.load();
      }
    });
  }
  async toggle(rule: any, enabled: boolean) {
    try {
      await this.api.patch(`/alerts/${rule.id}`, { is_active: enabled });
      await this.load();
    } catch (e) {
      this.api.notify((e as Error).message);
      void this.load();
    }
  }
  remove(rule: any) {
    confirm(this.dialog, {
      message: `Remove ${rule.name}? Its event history will be retained.`,
      remove: () => this.api.delete(`/alerts/${rule.id}`),
    }).subscribe((saved) => {
      if (saved) void this.load();
    });
  }
  async loadEvents(page: number) {
    this.eventPage = page;
    this.eventError.set('');
    try {
      const result = await this.api.get(
        `/alerts/events?page=${page}${this.eventStatus ? '&status=' + this.eventStatus : ''}`,
      );
      this.events.set(result.items);
      this.eventTotal = result.total;
    } catch (e) {
      this.eventError.set((e as Error).message);
    }
  }
  async resolve(id: string) {
    try {
      await this.api.patch(`/alerts/events/${id}/resolve`, {});
      await this.loadEvents(this.eventPage);
    } catch (e) {
      this.api.notify((e as Error).message);
    }
  }
}
