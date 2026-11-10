import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { MatDialog, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { Api } from '../core/api';
import { Icon } from '../shared/icon';
import { State, Pager } from '../shared/ui';
import { openEditor, confirm, Field } from '../shared/dialogs';
import { targetOptions, expandTarget } from './monitoring';
@Component({
  standalone: true,
  imports: [MatDialogModule, DatePipe, State, Pager],
  template: `<h2 mat-dialog-title>{{ data.name }} · Reading history</h2>
    <mat-dialog-content>
      @if (loading() || error()) {
        <pm-state [loading]="loading()" [error]="error()" (retry)="load(page)" />
      } @else if (items().length) {
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Value</th>
                <th>Observed at</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              @for (item of items(); track item.id) {
                <tr>
                  <td>{{ item.value }}</td>
                  <td>{{ item.recorded_at | date: 'medium' }}</td>
                  <td>{{ item.target_type }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <pm-pager [page]="page" [total]="total" (change)="load($event)" />
      } @else {
        <p>No readings have arrived yet.</p>
      }</mat-dialog-content
    ><mat-dialog-actions><button class="btn" mat-dialog-close>Close</button></mat-dialog-actions>`,
})
export class SensorHistory {
  api = inject(Api);
  data = inject(MAT_DIALOG_DATA);
  items = signal<any[]>([]);
  loading = signal(true);
  error = signal('');
  page = 1;
  total = 0;
  constructor() {
    void this.load(1);
  }
  async load(page: number) {
    this.page = page;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await this.api.get(`/sensors/${this.data.id}/readings?page=${page}`);
      this.items.set(result.items);
      this.total = result.total;
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
}
@Component({
  standalone: true,
  imports: [RouterLink, DatePipe, Icon, State],
  template: `<a class="back-link" routerLink="/settings"><pm-icon name="back" />Settings</a>
    <header class="page-heading">
      <div>
        <span class="eyebrow">A LITTLE MORE CONNECTED</span>
        <h1>Sensors and integrations</h1>
        <p>Let small observations come to you.</p>
      </div>
      <button class="btn primary" (click)="editSensor()"><pm-icon name="plus" />Add sensor</button>
    </header>
    @if (loading() || error()) {
      <pm-state [loading]="loading()" [error]="error()" (retry)="load()" />
    } @else {
      <section class="panel tuya-panel">
        <div class="section-heading">
          <div class="integration-title">
            <span class="integration-logo">T</span>
            <div>
              <h2>Tuya Cloud</h2>
              <p>
                {{
                  integration().connected ? 'Connected · ' + integration().region : 'Not connected'
                }}
              </p>
            </div>
          </div>
          <span class="badge" [class.danger]="integration().last_error">{{
            integration().last_error
              ? 'Needs attention'
              : integration().connected
                ? 'Connected'
                : 'Optional integration'
          }}</span>
        </div>
        <p class="muted">
          Automatic observations from your home sensors. Polling runs every five minutes by default.
        </p>
        @if (integration().last_error) {
          <p class="form-error" role="status">{{ integration().last_error }}</p>
        }
        @if (integration().last_poll_at) {
          <p class="muted">
            Last attempt: {{ integration().last_poll_at | date: 'medium' }}<br />Last successful
            poll: {{ (integration().last_success_at | date: 'medium') || 'Not yet' }}
          </p>
        }
        <div class="action-group">
          @if (integration().connected) {
            <button class="btn" (click)="discover()" [disabled]="discovering()">
              {{ discovering() ? 'Discovering…' : 'Discover devices' }}</button
            ><button class="btn" (click)="connect()">Update credentials</button
            ><button class="btn danger-text" (click)="disconnect()">Disconnect</button>
          } @else {
            <button class="btn primary" (click)="connect()">Connect Tuya</button>
          }
        </div>
      </section>
      @if (deviceError()) {
        <p class="form-error" role="alert">{{ deviceError() }}</p>
      }
      @if (devices().length) {
        <section class="panel">
          <div class="section-heading">
            <h2>Available devices</h2>
            <span class="muted">{{ devices().length }} discovered</span>
          </div>
          <div class="device-list">
            @for (device of devices(); track device.id) {
              <div class="list-row">
                <pm-icon name="sensor" />
                <div>
                  <strong>{{ device.name || device.id }}</strong>
                  <p class="code">{{ device.id }}</p>
                  <span class="badge" [class.danger]="device.online === false">{{
                    device.online === false ? 'Offline' : 'Available'
                  }}</span>
                </div>
                <button class="btn small" (click)="mapDevice(device)">Map sensor</button>
              </div>
            }
          </div>
        </section>
      }
      <div class="section-heading">
        <div>
          <span class="eyebrow">YOUR QUIET HELPERS</span>
          <h2>Registered sensors</h2>
        </div>
        <button class="btn" (click)="load()">Refresh status</button>
      </div>
      @if (sensors().length) {
        <div class="rule-grid">
          @for (sensor of sensors(); track sensor.id) {
            <article class="panel rule-card">
              <div class="section-heading">
                <span class="rule-icon"><pm-icon name="sensor" /></span
                ><label class="switch-label"
                  ><input
                    type="checkbox"
                    [checked]="sensor.is_active"
                    (change)="toggle(sensor, $any($event.target).checked)"
                    [attr.aria-label]="'Enable ' + sensor.name"
                  /><span>{{ sensor.is_active ? 'Active' : 'Paused' }}</span></label
                >
              </div>
              <h3>{{ sensor.name }}</h3>
              <p>
                {{ targetName(sensor) }}<br />{{ typeName(sensor.measurement_type_id) }} ·
                <span class="code">{{ sensor.status_code }}</span>
              </p>
              <div class="sensor-reading">
                <strong
                  >{{ sensor.latest_reading ? sensor.latest_reading.value : '—' }}
                  <small>{{ unit(sensor.measurement_type_id) }}</small></strong
                ><span>{{
                  sensor.latest_reading
                    ? (sensor.latest_reading.recorded_at | date: 'medium')
                    : 'Waiting for its first reading'
                }}</span>
                @if (sensor.latest_reading && stale(sensor.latest_reading.recorded_at)) {
                  <span class="badge danger">Reading is stale</span>
                }
              </div>
              <div class="card-actions">
                <button class="btn small" (click)="editSensor(sensor)">Edit</button
                ><button class="btn small" (click)="history(sensor)">History</button
                ><button
                  class="icon-btn"
                  [attr.aria-label]="'Remove ' + sensor.name"
                  (click)="remove(sensor)"
                >
                  <pm-icon name="trash" />
                </button>
              </div>
            </article>
          }
        </div>
      } @else {
        <pm-state
          title="A helping hand, when you’re ready"
          message="Connect Tuya or register a device mapping. Manual care works anytime."
          action="Add a sensor"
          icon="sensor"
          (act)="editSensor()"
        />
      }
    }`,
})
export class Sensors {
  api = inject(Api);
  dialog = inject(MatDialog);
  loading = signal(true);
  error = signal('');
  integration = signal<any>({ connected: false });
  sensors = signal<any[]>([]);
  devices = signal<any[]>([]);
  discovering = signal(false);
  deviceError = signal('');
  plants: any[] = [];
  spaces: any[] = [];
  types: any[] = [];
  constructor() {
    void this.load();
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      const [i, s, p, sp, t] = await Promise.all([
        this.api.get('/integrations/tuya'),
        this.api.all('/sensors'),
        this.api.all('/plants'),
        this.api.all('/spaces'),
        this.api.all('/measurement-types'),
      ]);
      this.integration.set(i);
      this.sensors.set(s);
      this.plants = p;
      this.spaces = sp;
      this.types = t.filter((x) => x.data_type === 'numeric');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
  connect() {
    openEditor(this.dialog, {
      title: 'Connect Tuya Cloud',
      description:
        'Use your Cloud Development project credentials and linked app user UID. Secrets are encrypted on your server.',
      fields: [
        {
          key: 'region',
          label: 'Data center',
          kind: 'select',
          value: this.integration().region ?? 'eu',
          options: [
            { value: 'eu', label: 'Central Europe' },
            { value: 'eu-west', label: 'Western Europe' },
            { value: 'us', label: 'Western America' },
            { value: 'us-east', label: 'Eastern America' },
            { value: 'cn', label: 'China' },
            { value: 'in', label: 'India' },
          ],
        },
        { key: 'client_id', label: 'Access ID / Client ID', required: true },
        {
          key: 'client_secret',
          label: 'Access Secret / Client Secret',
          kind: 'password',
          required: true,
        },
        { key: 'uid', label: 'Linked app user UID', required: true },
      ],
      submit: 'Connect and verify',
      save: (v) => this.api.send('/integrations/tuya/connect', v),
    }).subscribe((saved) => {
      if (saved) {
        this.api.notify('Tuya connected.');
        void this.load();
      }
    });
  }
  disconnect() {
    confirm(this.dialog, {
      title: 'Disconnect Tuya?',
      message:
        'Automatic polling will stop and credentials will be deleted. Your plant and sensor history will stay.',
      action: 'Disconnect',
      remove: () => this.api.delete('/integrations/tuya/disconnect'),
    }).subscribe((saved) => {
      if (saved) {
        this.devices.set([]);
        void this.load();
      }
    });
  }
  async discover() {
    this.discovering.set(true);
    this.deviceError.set('');
    try {
      const result = await this.api.get('/integrations/tuya/devices');
      this.devices.set(result.items);
      if (!result.items.length) this.api.notify('No devices found. Check the linked Tuya account.');
    } catch (e) {
      this.deviceError.set((e as Error).message);
    } finally {
      this.discovering.set(false);
    }
  }
  async mapDevice(device: any) {
    let codes: any[] = [];
    try {
      const spec = await this.api.get(
        `/integrations/tuya/devices/${encodeURIComponent(device.id)}/specification`,
      );
      codes = (spec.status ?? []).filter(
        (s: any) => s.type === 'Integer' || s.type === 'Value' || s.type === 'Float',
      );
    } catch {
      this.api.notify('Device metadata is unavailable. Enter the status code and scale manually.');
    }
    this.editSensor(undefined, device, codes);
  }
  editSensor(sensor?: any, device?: any, codes: any[] = []) {
    if (!this.plants.length && !this.spaces.length) {
      this.api.notify('Create a space or plant first.');
      return;
    }
    let scale = 0;
    try {
      scale = JSON.parse(codes[0]?.values ?? '{}').scale ?? 0;
    } catch {}
    const fields: Field[] = [
      { key: 'name', label: 'Sensor name', required: true, value: sensor?.name ?? device?.name },
      {
        key: 'external_id',
        label: 'Tuya device ID',
        required: true,
        value: sensor?.external_id ?? device?.id,
      },
      {
        key: 'status_code',
        label: 'Numeric status code',
        required: true,
        value: sensor?.status_code ?? codes[0]?.code,
        ...(codes.length
          ? {
              kind: 'select' as const,
              options: codes.map((c) => ({
                value: c.code,
                label: c.name ? `${c.name} (${c.code})` : c.code,
              })),
            }
          : { help: 'For example temp_current or humidity_value.' }),
      },
      {
        key: 'scale',
        label: 'Decimal scale',
        kind: 'number',
        required: true,
        value: sensor?.scale ?? scale,
        min: 0,
        max: 9,
        help: 'Raw values are divided by 10 to this power. Verify against the device specification.',
      },
      {
        key: 'measurement_type_id',
        label: 'Measurement type',
        kind: 'select',
        required: true,
        value: sensor?.measurement_type_id,
        options: this.types.map((t) => ({
          value: t.id,
          label: `${t.label} (${t.unit || 'value'})`,
        })),
      },
      {
        key: 'target',
        label: 'Assign to',
        kind: 'select',
        required: true,
        value: sensor ? `${sensor.target_type}:${sensor.target_id}` : undefined,
        options: targetOptions(this.plants, this.spaces),
      },
    ];
    openEditor(this.dialog, {
      title: sensor ? 'Edit sensor' : 'Add a sensor mapping',
      fields,
      save: (v) =>
        sensor
          ? this.api.patch(`/sensors/${sensor.id}`, expandTarget(v))
          : this.api.send('/sensors', expandTarget(v)),
    }).subscribe((saved) => {
      if (saved) {
        this.api.notify('Sensor mapping saved.');
        void this.load();
      }
    });
  }
  typeName(id: string) {
    return this.types.find((t) => t.id === id)?.label ?? 'Measurement';
  }
  unit(id: string) {
    return this.types.find((t) => t.id === id)?.unit ?? '';
  }
  targetName(sensor: any) {
    return (
      (sensor.target_type === 'plant'
        ? this.plants.find((p) => p.id === sensor.target_id)?.title
        : this.spaces.find((s) => s.id === sensor.target_id)?.name) ?? 'Historical target'
    );
  }
  stale(date: string) {
    return Date.now() - new Date(date).getTime() > 15 * 60000;
  }
  async toggle(sensor: any, enabled: boolean) {
    try {
      await this.api.patch(`/sensors/${sensor.id}`, { is_active: enabled });
      await this.load();
    } catch (e) {
      this.api.notify((e as Error).message);
      void this.load();
    }
  }
  remove(sensor: any) {
    confirm(this.dialog, {
      message: `Remove ${sensor.name}? Reading history will be retained.`,
      remove: () => this.api.delete(`/sensors/${sensor.id}`),
    }).subscribe((saved) => {
      if (saved) void this.load();
    });
  }
  history(sensor: any) {
    this.dialog.open(SensorHistory, {
      data: sensor,
      width: '760px',
      maxWidth: 'calc(100vw - 24px)',
    });
  }
}
