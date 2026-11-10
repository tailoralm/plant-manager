import { Component, inject, signal, HostListener } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import {
  MatDialog,
  MatDialogModule,
  MAT_DIALOG_DATA,
  MatDialogRef,
} from '@angular/material/dialog';
import { Api, localDate, isoDate } from '../core/api';
import { Icon } from '../shared/icon';
import { State, Pager } from '../shared/ui';
import { MeasurementChart } from '../shared/chart';
import { openEditor, confirm, recordMeasurement } from '../shared/dialogs';
@Component({
  standalone: true,
  imports: [MatDialogModule, Icon, DatePipe],
  template: `<div
    class="viewer"
    (touchstart)="touchX = $event.changedTouches[0].screenX"
    (touchend)="swipe($event)"
  >
    <div class="viewer-header">
      <span>{{ index() + 1 }} of {{ data.photos.length }}</span
      ><button class="icon-btn" mat-dialog-close aria-label="Close photo">
        <pm-icon name="close" />
      </button>
    </div>
    <img [src]="photo().url" [alt]="photo().caption || data.title" />
    <div class="viewer-caption">
      <strong>{{ photo().caption || data.title }}</strong>
      <p>{{ photo().taken_at | date: 'medium' }}</p>
    </div>
    <div class="viewer-nav">
      <button class="btn" [disabled]="index() === 0" (click)="move(-1)">
        <pm-icon name="back" />Previous</button
      ><button class="btn" [disabled]="index() === data.photos.length - 1" (click)="move(1)">
        Next<pm-icon name="arrow" />
      </button>
    </div>
  </div>`,
})
export class PhotoViewer {
  data = inject(MAT_DIALOG_DATA);
  index = signal(this.data.index);
  touchX = 0;
  photo() {
    return this.data.photos[this.index()];
  }
  move(step: number) {
    this.index.set(Math.max(0, Math.min(this.data.photos.length - 1, this.index() + step)));
  }
  swipe(event: TouchEvent) {
    const diff = event.changedTouches[0].screenX - this.touchX;
    if (Math.abs(diff) > 45) this.move(diff < 0 ? 1 : -1);
  }
  @HostListener('keydown.arrowLeft') left() {
    this.move(-1);
  }
  @HostListener('keydown.arrowRight') right() {
    this.move(1);
  }
}
@Component({
  standalone: true,
  imports: [MatDialogModule, ReactiveFormsModule, Icon],
  template: `<h2 mat-dialog-title>Add a photo</h2>
    <mat-dialog-content
      ><p class="muted">A little snapshot of how far it’s come.</p>
      <form id="photo-form" [formGroup]="form" (ngSubmit)="submit()">
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
        <div class="field">
          <label for="photo-file">Choose a photo *</label
          ><input
            id="photo-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            (change)="choose($event)"
          /><small>JPEG, PNG or WebP, up to 10 MB.</small>
        </div>
        <label class="btn camera-upload"
          ><pm-icon name="camera" />Use camera<input
            type="file"
            accept="image/*"
            capture="environment"
            (change)="choose($event)"
            class="sr-only"
        /></label>
        @if (file) {
          <p class="info-note">Selected: {{ file.name }}</p>
        }
        <div class="field">
          <label for="caption">Caption</label><input id="caption" formControlName="caption" />
        </div>
        <div class="field">
          <label for="taken">Taken at</label
          ><input id="taken" type="datetime-local" formControlName="taken_at" />
        </div></form></mat-dialog-content
    ><mat-dialog-actions align="end"
      ><button class="btn" mat-dialog-close [disabled]="busy()">Cancel</button
      ><button class="btn primary" form="photo-form" type="submit" [disabled]="busy()">
        {{ busy() ? 'Uploading…' : 'Add photo' }}
      </button></mat-dialog-actions
    >`,
})
export class UploadDialog {
  api = inject(Api);
  data = inject(MAT_DIALOG_DATA);
  ref = inject(MatDialogRef);
  form = inject(FormBuilder).nonNullable.group({ caption: [''], taken_at: [localDate()] });
  file: File | null = null;
  error = signal('');
  busy = signal(false);
  choose(e: Event) {
    this.file = (e.target as HTMLInputElement).files?.[0] ?? null;
  }
  async submit() {
    if (!this.file) {
      this.error.set('Choose a photo first.');
      return;
    }
    if (this.file.size > 10 * 1024 * 1024) {
      this.error.set('Choose a photo smaller than 10 MB.');
      return;
    }
    this.busy.set(true);
    try {
      const body = new FormData();
      body.append('file', this.file);
      body.append('caption', this.form.controls.caption.value);
      body.append('taken_at', isoDate(this.form.controls.taken_at.value));
      await this.api.send(`/plants/${this.data.plantId}/photos`, body);
      this.api.notify('Photo added.');
      this.ref.close(true);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
@Component({
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    DatePipe,
    DecimalPipe,
    Icon,
    State,
    Pager,
    MeasurementChart,
  ],
  template: `@if (loading() || error()) {
      <pm-state [loading]="loading()" [error]="error()" (retry)="load()" />
    } @else if (plant()) {
      <a class="back-link" [routerLink]="['/spaces', plant().space_id]"
        ><pm-icon name="back" />{{ plant().space_name }}</a
      >
      <header class="plant-heading">
        <div class="plant-cover">
          @if (plant().main_photo_url) {
            <img [src]="plant().main_photo_url" [alt]="plant().title" width="200" height="200" />
          } @else {
            <pm-icon name="leaf" />
          }
        </div>
        <div class="plant-description">
          <span class="eyebrow">{{ plant().species || 'PART OF YOUR HOME' }}</span>
          <h1>{{ plant().title }}</h1>
          <p>{{ plant().description }}</p>
          <div class="action-group">
            <a class="badge" [routerLink]="['/spaces', plant().space_id]"
              ><pm-icon name="spaces" />{{ plant().space_name }}</a
            >
            @if (plant().has_alert) {
              <a class="badge danger" routerLink="/monitoring"
                ><pm-icon name="alert" />Needs attention</a
              >
            }
          </div>
        </div>
        <div class="action-group">
          <button class="btn" (click)="edit()"><pm-icon name="edit" />Edit</button
          ><button class="btn" (click)="move()"><pm-icon name="arrow" />Move</button
          ><button class="btn primary" (click)="record()">
            <pm-icon name="plus" />Record measurement
          </button>
        </div>
      </header>
      <div class="tabs" role="tablist" aria-label="Plant journal">
        @for (tab of tabs; track tab.key) {
          <button
            role="tab"
            [id]="'tab-' + tab.key"
            [attr.aria-controls]="'panel-' + tab.key"
            [attr.aria-selected]="active() === tab.key"
            [attr.tabindex]="active() === tab.key ? 0 : -1"
            [class.active]="active() === tab.key"
            (click)="select(tab.key)"
            (keydown.arrowright)="stepTab(1)"
            (keydown.arrowleft)="stepTab(-1)"
          >
            {{ tab.label }}
          </button>
        }
      </div>
      <section
        role="tabpanel"
        [id]="'panel-' + active()"
        [attr.aria-labelledby]="'tab-' + active()"
        tabindex="0"
      >
        @switch (active()) {
          @case ('overview') {
            <div class="reading-grid">
              @for (reading of plant().latest_measurements; track reading.id) {
                <article class="panel reading-card">
                  <span class="eyebrow">{{ reading.label }}</span
                  ><strong
                    >{{
                      reading.data_type === 'event'
                        ? 'Recorded'
                        : reading.data_type === 'boolean'
                          ? reading.value
                            ? 'Yes'
                            : 'No'
                          : (reading.value | number: '1.0-2')
                    }}
                    <small>{{ reading.unit }}</small></strong
                  ><span class="muted">{{ reading.recorded_at | date: 'medium' }}</span>
                </article>
              }
            </div>
            @if (!plant().latest_measurements.length) {
              <pm-state
                title="Get to know your plant"
                message="Record a first observation to start its journal."
                action="Record a measurement"
                (act)="record()"
              />
            }
            <section class="panel">
              <div class="section-heading">
                <h2>Its recent story</h2>
                <span class="muted">Last 7 days</span>
              </div>
              <pm-chart [points]="chart().points || []" [events]="chart().events || []" />
            </section>
          }
          @case ('measurements') {
            <div class="section-heading">
              <h2>Measurement history</h2>
              <button class="btn primary" (click)="record()">
                <pm-icon name="plus" />Record measurement
              </button>
            </div>
            <form class="filter-bar" [formGroup]="filters" (ngSubmit)="loadTab(1)">
              <div class="field">
                <label for="type-filter">Measurement type</label
                ><select id="type-filter" formControlName="type">
                  <option value="">All types</option>
                  @for (type of types; track type.id) {
                    <option [value]="type.id">{{ type.label }}</option>
                  }
                </select>
              </div>
              <div class="field">
                <label for="from-filter">From</label
                ><input id="from-filter" type="datetime-local" formControlName="from" />
              </div>
              <div class="field">
                <label for="to-filter">To</label
                ><input id="to-filter" type="datetime-local" formControlName="to" />
              </div>
              <button class="btn" type="submit">Apply filters</button>
            </form>
            @if (tabLoading() || tabError()) {
              <pm-state
                [loading]="tabLoading()"
                [error]="tabError()"
                (retry)="loadTab(currentPage)"
              />
            } @else if (items().length) {
              <div class="panel table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Observation</th>
                      <th scope="col">Value</th>
                      <th scope="col">Recorded at</th>
                      <th scope="col">Source</th>
                      <th scope="col"><span class="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (item of items(); track item.id) {
                      <tr>
                        <td>
                          <strong>{{ item.label }}</strong>
                        </td>
                        <td>
                          {{
                            item.data_type === 'event'
                              ? 'Event'
                              : item.data_type === 'boolean'
                                ? item.value
                                  ? 'Yes'
                                  : 'No'
                                : (item.value | number: '1.0-2')
                          }}
                          {{ item.unit }}
                        </td>
                        <td>{{ item.recorded_at | date: 'medium' }}</td>
                        <td>
                          <span class="badge">{{ item.source }}</span>
                        </td>
                        <td>
                          <button
                            class="icon-btn"
                            aria-label="Remove measurement"
                            (click)="removeRecord(item, 'measurements')"
                          >
                            <pm-icon name="trash" />
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <pm-state
                title="No measurements here yet"
                message="Record an observation or adjust the filters."
              />
            }
          }
          @case ('photos') {
            <div class="section-heading">
              <h2>Growing, frame by frame</h2>
              <button class="btn primary" (click)="upload()">
                <pm-icon name="camera" />Add photo
              </button>
            </div>
            @if (tabLoading() || tabError()) {
              <pm-state
                [loading]="tabLoading()"
                [error]="tabError()"
                (retry)="loadTab(currentPage)"
              />
            } @else if (items().length) {
              <div class="photo-grid">
                @for (photo of items(); track photo.id; let index = $index) {
                  <article class="photo-card">
                    <button
                      class="photo-open"
                      (click)="viewPhoto(index)"
                      [attr.aria-label]="'View ' + (photo.caption || 'plant photo')"
                    >
                      <img
                        [src]="photo.thumbnail_url"
                        [attr.srcset]="photo.thumbnail_url + ' 480w, ' + photo.url + ' 2000w'"
                        sizes="(max-width: 600px) 45vw, 260px"
                        [alt]="photo.caption || plant().title"
                        loading="lazy"
                        width="480"
                        height="480"
                      />
                    </button>
                    <div class="photo-copy">
                      <p>{{ photo.caption || 'A moment of growth' }}</p>
                      <small>{{ photo.taken_at | date: 'mediumDate' }}</small>
                      <div class="card-actions">
                        <button
                          class="btn small"
                          [disabled]="plant().main_photo_id === photo.id"
                          (click)="mainPhoto(photo.id)"
                        >
                          {{
                            plant().main_photo_id === photo.id ? 'Main photo' : 'Set as main'
                          }}</button
                        ><button
                          class="icon-btn"
                          aria-label="Remove photo"
                          (click)="removeRecord(photo, 'photos')"
                        >
                          <pm-icon name="trash" />
                        </button>
                      </div>
                    </div>
                  </article>
                }
              </div>
            } @else {
              <pm-state
                icon="camera"
                title="A story worth keeping"
                message="Take a photo today and watch your plant change over time."
                action="Add the first photo"
                (act)="upload()"
              />
            }
          }
          @case ('comments') {
            <div class="section-heading">
              <h2>A little plant diary</h2>
              <button class="btn primary" (click)="comment()">
                <pm-icon name="plus" />Add comment
              </button>
            </div>
            @if (tabLoading() || tabError()) {
              <pm-state
                [loading]="tabLoading()"
                [error]="tabError()"
                (retry)="loadTab(currentPage)"
              />
            } @else if (items().length) {
              @for (item of items(); track item.id) {
                <article class="panel journal-entry">
                  <div class="section-heading">
                    <time>{{ item.created_at | date: 'medium' }}</time>
                    <div>
                      <button class="icon-btn" aria-label="Edit comment" (click)="comment(item)">
                        <pm-icon name="edit" /></button
                      ><button
                        class="icon-btn"
                        aria-label="Remove comment"
                        (click)="removeRecord(item, 'comments')"
                      >
                        <pm-icon name="trash" />
                      </button>
                    </div>
                  </div>
                  <p>{{ item.content }}</p>
                </article>
              }
            } @else {
              <pm-state
                title="Start its story"
                message="New leaves, a new spot, a little discovery — write it down."
                action="Add a comment"
                (act)="comment()"
              />
            }
          }
          @case ('space-history') {
            <div class="section-heading"><h2>Places it’s called home</h2></div>
            @if (tabLoading() || tabError()) {
              <pm-state
                [loading]="tabLoading()"
                [error]="tabError()"
                (retry)="loadTab(currentPage)"
              />
            } @else {
              <div class="panel timeline">
                @for (item of items(); track item.id) {
                  <article>
                    <span class="timeline-dot"></span>
                    <h3>{{ item.space_name }}</h3>
                    <p>
                      {{ item.moved_in_at | date: 'medium' }} →
                      {{ item.moved_out_at ? (item.moved_out_at | date: 'medium') : 'Here now' }}
                    </p>
                  </article>
                }
              </div>
            }
          }
        }
        @if (active() !== 'overview') {
          <pm-pager [page]="currentPage" [total]="total()" (change)="loadTab($event)" />
        }
      </section>
      <div class="danger-zone">
        <button class="btn danger-text" (click)="removePlant()">
          <pm-icon name="trash" />Remove plant and journal
        </button>
      </div>
    }`,
})
export class PlantDetail {
  api = inject(Api);
  dialog = inject(MatDialog);
  router = inject(Router);
  id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  plant = signal<any>(null);
  loading = signal(true);
  error = signal('');
  tabLoading = signal(false);
  tabError = signal('');
  active = signal('overview');
  chart = signal<any>({});
  items = signal<any[]>([]);
  total = signal(0);
  currentPage = 1;
  types: any[] = [];
  spaces: any[] = [];
  tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'measurements', label: 'Measurements' },
    { key: 'photos', label: 'Photos' },
    { key: 'comments', label: 'Comments' },
    { key: 'space-history', label: 'Space history' },
  ];
  filters = inject(FormBuilder).nonNullable.group({ type: [''], from: [''], to: [''] });
  constructor() {
    void this.load();
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      const [p, t, s] = await Promise.all([
        this.api.get(`/plants/${this.id}`),
        this.api.all('/measurement-types'),
        this.api.all('/spaces'),
      ]);
      this.plant.set(p);
      this.types = t;
      this.spaces = s;
      await this.loadTab(1);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
  select(tab: string) {
    this.active.set(tab);
    void this.loadTab(1);
  }
  stepTab(step: number) {
    const index = this.tabs.findIndex((t) => t.key === this.active());
    const next = this.tabs[(index + step + this.tabs.length) % this.tabs.length];
    this.select(next.key);
    setTimeout(() => document.getElementById('tab-' + next.key)?.focus());
  }
  async loadTab(page: number) {
    this.currentPage = page;
    this.tabLoading.set(true);
    this.tabError.set('');
    try {
      if (this.active() === 'overview') {
        const numeric =
          this.types.find((t) => t.key === 'soil_humidity') ??
          this.types.find((t) => t.data_type === 'numeric');
        this.chart.set(
          await this.api.get(
            `/monitoring/charts?plant_id=${this.id}${numeric ? '&measurement_type=' + numeric.id : ''}`,
          ),
        );
      } else {
        let query = `?page=${page}`;
        if (this.active() === 'measurements') {
          const f = this.filters.getRawValue();
          if (f.type) query += '&type=' + f.type;
          if (f.from) query += '&from=' + encodeURIComponent(isoDate(f.from));
          if (f.to) query += '&to=' + encodeURIComponent(isoDate(f.to));
        }
        const result = await this.api.get(`/plants/${this.id}/${this.active()}${query}`);
        this.items.set(result.items);
        this.total.set(result.total);
      }
    } catch (e) {
      this.tabError.set((e as Error).message);
    } finally {
      this.tabLoading.set(false);
    }
  }
  edit() {
    const p = this.plant();
    openEditor(this.dialog, {
      title: 'Edit plant',
      fields: [
        { key: 'title', label: 'Plant name', required: true, value: p.title },
        {
          key: 'description',
          label: 'Description',
          kind: 'textarea',
          required: true,
          value: p.description,
        },
        { key: 'species', label: 'Species', value: p.species },
      ],
      save: (v) => this.api.patch(`/plants/${this.id}`, v),
    }).subscribe((saved) => {
      if (saved) void this.load();
    });
  }
  move() {
    openEditor(this.dialog, {
      title: 'Move to a new space',
      fields: [
        {
          key: 'space_id',
          label: 'Destination',
          kind: 'select',
          required: true,
          value: this.plant().space_id,
          options: this.spaces.map((s) => ({ value: s.id, label: s.name })),
        },
      ],
      save: (v) => this.api.send(`/plants/${this.id}/move`, v),
    }).subscribe((saved) => {
      if (saved) {
        this.api.notify('Plant moved.');
        void this.load();
      }
    });
  }
  record() {
    recordMeasurement(this.dialog, {
      plants: [this.plant()],
      plantId: this.id,
      types: this.types,
    }).subscribe((saved) => {
      if (saved) void this.load();
    });
  }
  upload() {
    this.dialog
      .open(UploadDialog, {
        data: { plantId: this.id },
        width: '520px',
        maxWidth: 'calc(100vw - 24px)',
        disableClose: true,
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) void this.load();
      });
  }
  viewPhoto(index: number) {
    this.dialog.open(PhotoViewer, {
      data: { photos: this.items(), index, title: this.plant().title },
      width: '960px',
      maxWidth: '96vw',
      maxHeight: '95dvh',
      panelClass: 'photo-viewer-dialog',
    });
  }
  async mainPhoto(id: string) {
    try {
      await this.api.patch(`/plants/${this.id}`, { main_photo_id: id });
      this.api.notify('Main photo updated.');
      await this.load();
    } catch (e) {
      this.api.notify((e as Error).message);
    }
  }
  comment(item?: any) {
    openEditor(this.dialog, {
      title: item ? 'Edit comment' : 'Add a comment',
      fields: [
        {
          key: 'content',
          label: 'Your note',
          kind: 'textarea',
          required: true,
          value: item?.content,
        },
      ],
      save: (v) =>
        item
          ? this.api.patch(`/plants/${this.id}/comments/${item.id}`, v)
          : this.api.send(`/plants/${this.id}/comments`, v),
    }).subscribe((saved) => {
      if (saved) void this.loadTab(1);
    });
  }
  removeRecord(item: any, kind: string) {
    confirm(this.dialog, {
      message: `Remove this ${kind === 'photos' ? 'photo and its image files' : kind === 'comments' ? 'comment' : 'measurement'}?`,
      remove: () => this.api.delete(`/plants/${this.id}/${kind}/${item.id}`),
    }).subscribe((saved) => {
      if (saved) void this.load();
    });
  }
  removePlant() {
    confirm(this.dialog, {
      title: 'Remove this plant?',
      message:
        'Its measurements, photos, comments and location history will be removed permanently.',
      remove: () => this.api.delete(`/plants/${this.id}`),
    }).subscribe((saved) => {
      if (saved) void this.router.navigate(['/spaces', this.plant().space_id]);
    });
  }
}
