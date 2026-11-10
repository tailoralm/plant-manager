import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { MatDialog } from '@angular/material/dialog';
import { Api } from '../core/api';
import { Icon } from '../shared/icon';
import { State, PlantCards, AlertEvents } from '../shared/ui';
import { recordMeasurement, openEditor } from '../shared/dialogs';
import { plantFields } from './spaces';
@Component({
  standalone: true,
  imports: [RouterLink, DatePipe, Icon, State, PlantCards, AlertEvents],
  template: `<header class="page-heading">
      <div>
        <span class="eyebrow">{{ today }}</span>
        <h1>A little greener, every day.</h1>
        <p>Here’s how your home is growing, {{ api.user()?.name?.split(' ')?.[0] }}.</p>
      </div>
      <button class="btn primary" (click)="record()">
        <pm-icon name="plus" />Record measurement
      </button>
    </header>
    @if (loading() || error()) {
      <pm-state [loading]="loading()" [error]="error()" (retry)="load()" />
    } @else {
      <section class="garden-banner">
        <div>
          <span class="eyebrow">SMALL MOMENTS. HAPPY PLANTS.</span>
          <h2>Your daily dose of green.</h2>
          <p>
            A quick check-in is all it takes.<br />See what’s growing and who needs a little love.
          </p>
          <a class="btn banner-btn" routerLink="/monitoring"
            >Check your plants<pm-icon name="arrow"
          /></a>
        </div>
        <div class="banner-art" aria-hidden="true">
          <svg viewBox="0 0 310 250">
            <path
              d="M151 215V57M152 147C69 150 60 99 69 62c59-3 84 35 83 85Zm3 35c66 3 90-37 80-69-53 1-80 28-80 69Zm0-76c46 0 66-37 55-67-39 6-57 33-55 67Z"
              fill="currentColor"
            />
            <path d="M105 203h96l-14 47h-68z" fill="currentColor" />
          </svg>
        </div>
      </section>
      <div class="stats-grid">
        @for (stat of stats; track stat.key) {
          <article class="stat-card">
            <span class="stat-icon"><pm-icon [name]="stat.icon" /></span>
            <div>
              <span class="stat-value">{{ summary()[stat.key] }}</span
              ><span class="stat-label">{{ stat.label }}</span>
            </div>
          </article>
        }
      </div>
      @if (events().length) {
        <section class="panel attention-panel">
          <div class="section-heading">
            <h2><pm-icon name="alert" />A little attention needed</h2>
            <a class="text-link" routerLink="/monitoring">View alerts<pm-icon name="arrow" /></a>
          </div>
          <pm-alert-events [events]="events()" (resolve)="resolve($event)" />
        </section>
      }
      <section>
        <div class="section-heading">
          <div>
            <span class="eyebrow">YOUR GREEN COMPANIONS</span>
            <h2>Growing at home</h2>
          </div>
          <button class="btn" (click)="addPlant()"><pm-icon name="plus" />Add plant</button>
        </div>
        @if (plants().length) {
          <pm-plant-cards [plants]="plants().slice(0, 6)" />
        } @else {
          <pm-state
            title="Your collection starts here"
            message="Create a space, then welcome your first plant."
            [action]="spaces().length ? 'Add your first plant' : 'Create your first space'"
            (act)="spaces().length ? addPlant() : createSpace()"
          />
        }
      </section>
      <div class="dashboard-lower">
        <section class="panel">
          <div class="section-heading">
            <h2>Little moments, lately</h2>
            <pm-icon name="clock" />
          </div>
          @if (summary().recent_activity?.length) {
            @for (activity of summary().recent_activity; track activity.id) {
              <a class="activity-row" [routerLink]="['/plants', activity.plant_id]"
                ><span class="activity-icon"
                  ><pm-icon
                    [name]="
                      activity.kind === 'photo'
                        ? 'camera'
                        : activity.kind === 'measurement'
                          ? 'drop'
                          : 'leaf'
                    "
                /></span>
                <div>
                  <strong>{{ activity.title }}</strong>
                  <p>{{ activity.plant_title }}</p>
                </div>
                <time>{{ activity.at | date: 'MMM d, HH:mm' }}</time></a
              >
            }
          } @else {
            <p class="muted">Your next observation is the start of a story.</p>
          }
        </section>
        <section class="panel quick-links">
          <span class="eyebrow">A LITTLE MORE CONNECTED</span>
          <h2>Know your garden.</h2>
          <p>Bring the whole picture together, one observation at a time.</p>
          @for (link of links; track link.path) {
            <a [routerLink]="link.path"
              ><pm-icon [name]="link.icon" /><span>{{ link.label }}</span
              ><pm-icon name="arrow"
            /></a>
          }
        </section>
      </div>
    }`,
})
export class Dashboard {
  api = inject(Api);
  dialog = inject(MatDialog);
  today = new Date()
    .toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })
    .toUpperCase();
  summary = signal<any>({});
  plants = signal<any[]>([]);
  spaces = signal<any[]>([]);
  types: any[] = [];
  events = signal<any[]>([]);
  loading = signal(true);
  error = signal('');
  stats = [
    { key: 'plants', label: 'Happy companions', icon: 'leaf' },
    { key: 'spaces', label: 'Growing spaces', icon: 'spaces' },
    { key: 'sensors', label: 'Active sensors', icon: 'sensor' },
    { key: 'active_alerts', label: 'Need attention', icon: 'alert' },
  ];
  links = [
    { path: '/monitoring', label: 'Explore monitoring', icon: 'chart' },
    { path: '/spaces', label: 'Visit your spaces', icon: 'spaces' },
    { path: '/settings/sensors', label: 'Connect your sensors', icon: 'sensor' },
  ];
  constructor() {
    void this.load();
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      const [s, p, a, t, e] = await Promise.all([
        this.api.get('/dashboard/summary'),
        this.api.all('/plants'),
        this.api.all('/spaces'),
        this.api.all('/measurement-types'),
        this.api.get('/alerts/events?status=active&page_size=5'),
      ]);
      this.summary.set(s);
      this.plants.set(p);
      this.spaces.set(a);
      this.types = t;
      this.events.set(e.items);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
  record() {
    if (!this.plants().length) {
      this.api.notify('Add a space and plant before recording a measurement.');
      return;
    }
    recordMeasurement(this.dialog, { plants: this.plants(), types: this.types }).subscribe(
      (saved) => {
        if (saved) void this.load();
      },
    );
  }
  addPlant() {
    if (!this.spaces().length) {
      this.createSpace();
      return;
    }
    openEditor(this.dialog, {
      title: 'Add a plant',
      fields: [
        ...plantFields(''),
        {
          key: 'space_id',
          label: 'Space',
          kind: 'select',
          required: true,
          options: this.spaces().map((s) => ({ value: s.id, label: s.name })),
        },
      ],
      save: (v) => this.api.send('/plants', v),
    }).subscribe((saved) => {
      if (saved) void this.load();
    });
  }
  createSpace() {
    openEditor(this.dialog, {
      title: 'Create your first space',
      fields: [
        { key: 'name', label: 'Space name', required: true },
        { key: 'description', label: 'Description', kind: 'textarea' },
      ],
      save: (v) => this.api.send('/spaces', v),
    }).subscribe((saved) => {
      if (saved) void this.load();
    });
  }
  async resolve(id: string) {
    try {
      await this.api.patch(`/alerts/events/${id}/resolve`, {});
      await this.load();
    } catch (e) {
      this.api.notify((e as Error).message);
    }
  }
}
