import { Component, inject, signal } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Api } from '../core/api';
import { Icon } from '../shared/icon';
import { State } from '../shared/ui';
import { openEditor } from '../shared/dialogs';
@Component({
  standalone: true,
  imports: [RouterLink, Icon, State],
  template: `<header class="page-heading">
      <div>
        <span class="eyebrow">MAKE YOURSELF AT HOME</span>
        <h1>Your preferences</h1>
        <p>A few small things to make this space yours.</p>
      </div>
    </header>
    <div class="settings-grid">
      <section class="panel">
        <div class="section-heading">
          <h2>Look and feel</h2>
          <pm-icon name="sun" />
        </div>
        <p class="muted">Choose the light that feels right.</p>
        <div class="theme-options">
          @for (theme of themes; track theme.key) {
            <button
              class="theme-option"
              [class.selected]="api.theme() === theme.key"
              [attr.aria-pressed]="api.theme() === theme.key"
              (click)="api.setTheme(theme.key)"
            >
              <span
                class="theme-sample"
                [class.dark-sample]="theme.key === 'dark'"
                [class.system-sample]="theme.key === 'system'"
              ></span
              ><strong>{{ theme.label }}</strong>
            </button>
          }
        </div>
      </section>
      <section class="panel">
        <div class="section-heading">
          <h2>Your account</h2>
          <pm-icon name="leaf" />
        </div>
        <div class="profile-row">
          <span class="avatar">{{ api.user()?.name?.charAt(0) }}</span>
          <div>
            <strong>{{ api.user()?.name }}</strong>
            <p>{{ api.user()?.email }}</p>
          </div>
        </div>
        <div class="action-group">
          <button class="btn" (click)="profile()">Edit profile</button
          ><button class="btn" (click)="password()">Change password</button>
        </div>
      </section>
    </div>
    <a class="panel integration-link" routerLink="/settings/sensors"
      ><span class="stat-icon"><pm-icon name="sensor" /></span>
      <div>
        <h2>Sensors and integrations</h2>
        <p>Connect Tuya devices and keep observations coming.</p>
      </div>
      <pm-icon name="arrow"
    /></a>
    <section class="panel">
      <div class="section-heading">
        <div>
          <h2>Measurement types</h2>
          <p class="muted">Built-in essentials, plus the things you want to watch.</p>
        </div>
        <button class="btn primary" (click)="addType()"><pm-icon name="plus" />Create type</button>
      </div>
      @if (loading() || error()) {
        <pm-state [loading]="loading()" [error]="error()" (retry)="load()" />
      } @else {
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Measurement</th>
                <th scope="col">Unit</th>
                <th scope="col">Value kind</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              @for (type of types(); track type.id) {
                <tr>
                  <td>
                    <strong>{{ type.label }}</strong
                    ><small class="block muted">{{ type.key }}</small>
                  </td>
                  <td>{{ type.unit || '—' }}</td>
                  <td>{{ type.data_type }}</td>
                  <td>
                    <span class="badge">{{
                      type.is_system ? 'Built-in' : 'Your custom type'
                    }}</span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
    <div class="danger-zone">
      <button class="btn" (click)="api.logout()"><pm-icon name="logout" />Log out</button>
    </div>`,
})
export class Settings {
  api = inject(Api);
  dialog = inject(MatDialog);
  router = inject(Router);
  types = signal<any[]>([]);
  loading = signal(true);
  error = signal('');
  themes = [
    { key: 'light', label: 'Light' },
    { key: 'dark', label: 'Dark' },
    { key: 'system', label: 'System' },
  ];
  constructor() {
    void this.load();
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      this.types.set(await this.api.all('/measurement-types'));
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
  profile() {
    openEditor(this.dialog, {
      title: 'Edit your profile',
      fields: [
        { key: 'name', label: 'Name', required: true, value: this.api.user()?.name },
        {
          key: 'email',
          label: 'Email',
          kind: 'email',
          required: true,
          value: this.api.user()?.email,
        },
        {
          key: 'current_password',
          label: 'Current password',
          kind: 'password',
          required: true,
          help: 'Required when changing your email.',
        },
      ],
      save: (v) => this.api.patch('/users/me', v),
    }).subscribe((saved) => {
      if (saved) {
        this.api.user.set(saved);
        this.api.notify('Profile updated.');
      }
    });
  }
  password() {
    openEditor(this.dialog, {
      title: 'Change password',
      description: 'All sessions will be signed out after this change.',
      fields: [
        { key: 'current_password', label: 'Current password', kind: 'password', required: true },
        {
          key: 'new_password',
          label: 'New password',
          kind: 'password',
          required: true,
          help: 'At least 10 characters.',
        },
      ],
      save: (v) => this.api.patch('/users/me', v),
    }).subscribe((saved) => {
      if (saved) {
        this.api.user.set(null);
        this.api.notify('Password updated. Sign in with the new password.');
        void this.router.navigate(['/login']);
      }
    });
  }
  addType() {
    openEditor(this.dialog, {
      title: 'Create a measurement type',
      fields: [
        { key: 'label', label: 'Display name', required: true },
        {
          key: 'key',
          label: 'Unique key',
          required: true,
          help: 'Lowercase letters, numbers and underscores; for example leaf_count.',
        },
        { key: 'unit', label: 'Unit (optional)', help: 'For example cm, g, % or leaves.' },
        {
          key: 'data_type',
          label: 'Value kind',
          kind: 'select',
          options: [
            { value: 'numeric', label: 'Number' },
            { value: 'boolean', label: 'Yes / no' },
            { value: 'event', label: 'Event (no value)' },
          ],
        },
      ],
      save: (v) => this.api.send('/measurement-types', v),
    }).subscribe((saved) => {
      if (saved) {
        this.api.notify('Measurement type created.');
        void this.load();
      }
    });
  }
}
