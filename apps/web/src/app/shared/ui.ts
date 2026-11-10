import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { Icon } from './icon';
@Component({
  selector: 'pm-state',
  standalone: true,
  imports: [Icon],
  template: `@if (loading()) {
      <div class="skeleton" role="status" aria-label="Loading">
        <span></span><span></span><span></span>
      </div>
    } @else if (error()) {
      <div class="empty error" role="alert">
        <pm-icon name="alert" />
        <h3>Something needs attention</h3>
        <p>{{ error() }}</p>
        <button class="btn" (click)="retry.emit()">Try again</button>
      </div>
    } @else {
      <div class="empty">
        <div class="empty-icon"><pm-icon [name]="icon()" /></div>
        <h3>{{ title() }}</h3>
        <p>{{ message() }}</p>
        @if (action()) {
          <button class="btn primary" (click)="act.emit()">
            <pm-icon name="plus" />{{ action() }}
          </button>
        }
      </div>
    }`,
})
export class State {
  loading = input(false);
  error = input('');
  title = input('A little room to grow');
  message = input('Your collection will appear here.');
  action = input('');
  icon = input('leaf');
  act = output();
  retry = output();
}
@Component({
  selector: 'pm-pager',
  standalone: true,
  template: `@if (total() > size()) {
    <div class="pager">
      <button class="btn" [disabled]="page() <= 1" (click)="change.emit(page() - 1)">
        Previous</button
      ><span>Page {{ page() }} · {{ total() }} records</span
      ><button
        class="btn"
        [disabled]="page() * size() >= total()"
        (click)="change.emit(page() + 1)"
      >
        Next
      </button>
    </div>
  }`,
})
export class Pager {
  page = input(1);
  size = input(50);
  total = input(0);
  change = output<number>();
}
@Component({
  selector: 'pm-plant-cards',
  standalone: true,
  imports: [RouterLink, Icon],
  template: `<div class="plant-grid">
    @for (plant of plants(); track plant.id) {
      <a class="plant-card" [routerLink]="['/plants', plant.id]">
        @if (plant.main_photo_url) {
          <img
            [src]="plant.main_photo_url"
            [alt]="plant.title"
            loading="lazy"
            width="480"
            height="360"
          />
        } @else {
          <div class="plant-art"><pm-icon name="leaf" /></div>
        }
        <div class="plant-card-copy">
          <div class="eyebrow">{{ plant.species || 'Your green companion' }}</div>
          <h3>{{ plant.title }}</h3>
          <p>{{ plant.space_name || 'View plant journal' }}</p>
          @if (plant.has_alert) {
            <span class="badge danger"><pm-icon name="alert" />Needs attention</span>
          } @else {
            <span class="badge"><pm-icon name="leaf" />Growing with you</span>
          }
          <span class="card-arrow"><pm-icon name="arrow" /></span></div
      ></a>
    }
  </div>`,
})
export class PlantCards {
  plants = input<any[]>([]);
}
@Component({
  selector: 'pm-alert-events',
  standalone: true,
  imports: [RouterLink, DatePipe],
  template: `<div class="event-list">
    @for (event of events(); track event.id) {
      <article class="alert-row">
        <span class="status-dot" [class.resolved]="event.status === 'resolved'"></span>
        <div>
          <a [routerLink]="['/plants', event.plant_id]"
            ><strong>{{ event.alert_name }}</strong> · {{ event.plant_title }}</a
          >
          <p>
            {{ event.triggered_value }} · {{ event.triggered_at | date: 'medium' }} ·
            {{ event.status }}
          </p>
        </div>
        @if (event.status === 'active') {
          <button class="btn small" (click)="resolve.emit(event.id)">Resolve</button>
        }
      </article>
    }
  </div>`,
})
export class AlertEvents {
  events = input<any[]>([]);
  resolve = output<string>();
}
