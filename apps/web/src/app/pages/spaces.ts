import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Api } from '../core/api';
import { Icon } from '../shared/icon';
import { State, PlantCards } from '../shared/ui';
import { openEditor, confirm, Field } from '../shared/dialogs';
export const spaceFields = (space?: any): Field[] => [
  {
    key: 'name',
    label: 'Space name',
    required: true,
    value: space?.name,
    help: 'For example, Living room or Balcony.',
  },
  { key: 'description', label: 'Description', kind: 'textarea', value: space?.description },
];
export const plantFields = (spaceId: string): Field[] => [
  { key: 'title', label: 'Plant name', required: true },
  {
    key: 'description',
    label: 'Description',
    kind: 'textarea',
    required: true,
    help: 'Where it sits, what it likes, or what makes it yours.',
  },
  { key: 'species', label: 'Species (optional)' },
];
@Component({
  standalone: true,
  imports: [RouterLink, Icon, State],
  template: `<header class="page-heading">
      <div>
        <span class="eyebrow">A PLACE TO PUT DOWN ROOTS</span>
        <h1>Your spaces</h1>
        <p>Every corner has room for a little green.</p>
      </div>
      <button class="btn primary" (click)="edit()"><pm-icon name="plus" />Create space</button>
    </header>
    @if (loading() || error() || !spaces().length) {
      <pm-state
        [loading]="loading()"
        [error]="error()"
        title="Make a little room"
        message="Start with a room, a windowsill, or a favorite corner."
        action="Create your first space"
        icon="spaces"
        (act)="edit()"
        (retry)="load()"
      />
    } @else {
      <div class="space-grid">
        @for (space of spaces(); track space.id) {
          <article class="space-card">
            <a [routerLink]="['/spaces', space.id]" class="space-main"
              ><span class="space-symbol"><pm-icon name="spaces" /></span
              ><span class="space-count"
                >{{ space.plant_count }} {{ space.plant_count === 1 ? 'plant' : 'plants' }}</span
              >
              <h2>{{ space.name }}</h2>
              <p>{{ space.description || 'A new place to grow.' }}</p>
              <div class="space-card-bottom">
                @if (space.has_alert) {
                  <span class="badge danger">Needs attention</span>
                } @else {
                  <span class="muted">Explore this space</span>
                }
                <pm-icon name="arrow" /></div
            ></a>
            <div class="card-actions">
              <button class="btn small" (click)="edit(space)"><pm-icon name="edit" />Edit</button
              ><button
                class="icon-btn"
                [attr.aria-label]="'Remove ' + space.name"
                (click)="remove(space)"
              >
                <pm-icon name="trash" />
              </button>
            </div>
          </article>
        }
      </div>
    }`,
})
export class Spaces {
  api = inject(Api);
  dialog = inject(MatDialog);
  spaces = signal<any[]>([]);
  loading = signal(true);
  error = signal('');
  constructor() {
    void this.load();
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      this.spaces.set(await this.api.all('/spaces'));
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
  edit(space?: any) {
    openEditor(this.dialog, {
      title: space ? 'Edit space' : 'Create a space',
      fields: spaceFields(space),
      save: (value) =>
        space ? this.api.patch(`/spaces/${space.id}`, value) : this.api.send('/spaces', value),
    }).subscribe((saved) => {
      if (saved) {
        this.api.notify('Space saved.');
        void this.load();
      }
    });
  }
  remove(space: any) {
    confirm(this.dialog, {
      message: `Remove ${space.name}? Plants must be moved out first. Historical location records will be retained.`,
      remove: () => this.api.delete(`/spaces/${space.id}`),
    }).subscribe((saved) => {
      if (saved) void this.load();
    });
  }
}
@Component({
  standalone: true,
  imports: [RouterLink, Icon, State, PlantCards],
  template: `<a class="back-link" routerLink="/spaces"><pm-icon name="back" />All spaces</a>
    @if (loading() || error()) {
      <pm-state [loading]="loading()" [error]="error()" (retry)="load()" />
    } @else if (space()) {
      <header class="page-heading">
        <div>
          <span class="eyebrow">YOUR GROWING SPACE</span>
          <h1>{{ space().name }}</h1>
          <p>{{ space().description || 'A little corner of your collection.' }}</p>
        </div>
        <div class="action-group">
          <button class="btn" (click)="edit()"><pm-icon name="edit" />Edit space</button
          ><button class="btn primary" (click)="addPlant()">
            <pm-icon name="plus" />Add plant
          </button>
        </div>
      </header>
      <div class="section-heading">
        <h2>
          At home here <span class="count">{{ plants().length }}</span>
        </h2>
      </div>
      @if (plants().length) {
        <pm-plant-cards [plants]="plants()" />
      } @else {
        <pm-state
          title="Ready for its first plant"
          message="Give one of your green companions a home here."
          action="Add a plant"
          (act)="addPlant()"
        />
      }
      <section class="panel sensor-summary">
        <div class="section-heading">
          <h2>Space sensors</h2>
          <a routerLink="/settings/sensors" class="text-link"
            >Manage sensors <pm-icon name="arrow"
          /></a>
        </div>
        @if (sensors().length) {
          @for (sensor of sensors(); track sensor.id) {
            <div class="list-row">
              <pm-icon name="sensor" />
              <div>
                <strong>{{ sensor.name }}</strong>
                <p>
                  {{ sensor.latest_reading?.value ?? 'No reading yet' }} ·
                  {{ sensor.is_active ? 'Active' : 'Paused' }}
                </p>
              </div>
            </div>
          }
        } @else {
          <p class="muted">No sensors assigned. You can still record every observation manually.</p>
        }
      </section>
      <div class="danger-zone">
        <button class="btn danger-text" (click)="remove()">
          <pm-icon name="trash" />Remove space
        </button>
      </div>
    }`,
})
export class SpaceDetail {
  api = inject(Api);
  dialog = inject(MatDialog);
  router = inject(Router);
  id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  space = signal<any>(null);
  plants = signal<any[]>([]);
  sensors = signal<any[]>([]);
  loading = signal(true);
  error = signal('');
  constructor() {
    void this.load();
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      const [space, plants, sensors] = await Promise.all([
        this.api.get(`/spaces/${this.id}`),
        this.api.all(`/spaces/${this.id}/plants`),
        this.api.all('/sensors'),
      ]);
      this.space.set(space);
      this.plants.set(plants);
      this.sensors.set(sensors.filter((s) => s.target_type === 'space' && s.target_id === this.id));
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
  edit() {
    openEditor(this.dialog, {
      title: 'Edit space',
      fields: spaceFields(this.space()),
      save: (v) => this.api.patch(`/spaces/${this.id}`, v),
    }).subscribe((saved) => {
      if (saved) void this.load();
    });
  }
  addPlant() {
    openEditor(this.dialog, {
      title: 'Add a plant',
      description: `A new companion for ${this.space().name}.`,
      fields: plantFields(this.id),
      save: (v) => this.api.send('/plants', { ...v, space_id: this.id }),
    }).subscribe((saved) => {
      if (saved) {
        this.api.notify('Plant added.');
        void this.router.navigate(['/plants', saved.id]);
      }
    });
  }
  remove() {
    confirm(this.dialog, {
      message: `Remove ${this.space().name}? Move its plants first.`,
      remove: () => this.api.delete(`/spaces/${this.id}`),
    }).subscribe((saved) => {
      if (saved) void this.router.navigate(['/spaces']);
    });
  }
}
