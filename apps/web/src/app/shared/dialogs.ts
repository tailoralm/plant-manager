import { Component, inject, signal } from '@angular/core';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormControl,
  FormGroup,
  Validators,
} from '@angular/forms';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { Api, localDate, isoDate, RequestError } from '../core/api';
export interface Field {
  key: string;
  label: string;
  kind?: 'text' | 'textarea' | 'number' | 'select' | 'password' | 'datetime-local' | 'email';
  required?: boolean;
  options?: { value: string; label: string }[];
  value?: any;
  help?: string;
  min?: number;
  max?: number;
}
export interface EditorData {
  title: string;
  description?: string;
  fields: Field[];
  save: (value: any) => Promise<any>;
  submit?: string;
}
@Component({
  standalone: true,
  imports: [MatDialogModule, ReactiveFormsModule],
  template: `<h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content
      ><p class="muted">{{ data.description }}</p>
      <form id="editor" [formGroup]="form" (ngSubmit)="submit()">
        @if (error()) {
          <div tabindex="-1" id="dialog-error" class="form-error" role="alert">{{ error() }}</div>
        }
        @for (field of data.fields; track field.key) {
          <div class="field">
            <label [for]="'f-' + field.key"
              >{{ field.label }}{{ field.required ? ' *' : '' }}</label
            >
            @switch (field.kind) {
              @case ('textarea') {
                <textarea
                  [id]="'f-' + field.key"
                  [formControlName]="field.key"
                  rows="3"
                  [attr.aria-describedby]="'hint-' + field.key"
                ></textarea>
              }
              @case ('select') {
                <select
                  [id]="'f-' + field.key"
                  [formControlName]="field.key"
                  [attr.aria-describedby]="'hint-' + field.key"
                >
                  @for (option of field.options; track option.value) {
                    <option [value]="option.value">{{ option.label }}</option>
                  }
                </select>
              }
              @default {
                <input
                  [id]="'f-' + field.key"
                  [type]="field.kind || 'text'"
                  [formControlName]="field.key"
                  [attr.min]="field.min ?? null"
                  [attr.max]="field.max ?? null"
                  [attr.step]="field.kind === 'number' ? 'any' : null"
                  [attr.autocomplete]="field.kind === 'password' ? 'current-password' : null"
                  [attr.aria-describedby]="'hint-' + field.key"
                />
              }
            }
            <small
              [id]="'hint-' + field.key"
              [class.field-error]="form.get(field.key)?.invalid && submitted"
              >{{
                fieldErrors[field.key] ||
                  (form.get(field.key)?.invalid && submitted
                    ? 'Please provide a valid ' + field.label.toLowerCase() + '.'
                    : field.help)
              }}</small
            >
          </div>
        }
      </form></mat-dialog-content
    ><mat-dialog-actions align="end"
      ><button class="btn" mat-dialog-close [disabled]="busy()">Cancel</button
      ><button class="btn primary" form="editor" type="submit" [disabled]="busy()">
        {{ busy() ? 'Saving…' : data.submit || 'Save changes' }}
      </button></mat-dialog-actions
    >`,
})
export class EditorDialog {
  data = inject<EditorData>(MAT_DIALOG_DATA);
  ref = inject(MatDialogRef);
  form: FormGroup;
  error = signal('');
  busy = signal(false);
  submitted = false;
  fieldErrors: Record<string, string> = {};
  constructor() {
    const controls: Record<string, FormControl> = {};
    for (const field of this.data.fields) {
      const validators = [];
      if (field.required) validators.push(Validators.required);
      if (field.kind === 'email') validators.push(Validators.email);
      controls[field.key] = new FormControl(
        field.value ?? field.options?.[0]?.value ?? '',
        validators,
      );
    }
    this.form = new FormGroup(controls);
  }
  async submit() {
    this.submitted = true;
    this.form.markAllAsTouched();
    this.fieldErrors = {};
    if (this.form.invalid) {
      this.error.set('Please complete the required fields.');
      setTimeout(() => document.getElementById('dialog-error')?.focus());
      return;
    }
    this.busy.set(true);
    this.error.set('');
    const values = { ...this.form.value };
    for (const field of this.data.fields) {
      if (field.kind === 'number')
        values[field.key] = values[field.key] === '' ? null : Number(values[field.key]);
      if (field.kind === 'datetime-local') values[field.key] = isoDate(values[field.key]);
    }
    try {
      const result = await this.data.save(values);
      this.ref.close(result ?? true);
    } catch (e) {
      const error = e as RequestError;
      this.error.set(error.message);
      for (const [key, values] of Object.entries(error.fields ?? {}))
        this.fieldErrors[key] = values.join(' ');
      setTimeout(() => document.getElementById('dialog-error')?.focus());
    } finally {
      this.busy.set(false);
    }
  }
}
@Component({
  standalone: true,
  imports: [MatDialogModule],
  template: `<h2 mat-dialog-title>{{ data.title || 'Remove this record?' }}</h2>
    <mat-dialog-content
      ><p>{{ data.message }}</p>
      @if (error()) {
        <p role="alert" class="form-error">{{ error() }}</p>
      }</mat-dialog-content
    ><mat-dialog-actions align="end"
      ><button class="btn" mat-dialog-close [disabled]="busy()">Cancel</button
      ><button class="btn destructive" (click)="remove()" [disabled]="busy()">
        {{ busy() ? 'Removing…' : data.action || 'Remove' }}
      </button></mat-dialog-actions
    >`,
})
export class ConfirmDialog {
  data = inject(MAT_DIALOG_DATA);
  ref = inject(MatDialogRef);
  error = signal('');
  busy = signal(false);
  async remove() {
    this.busy.set(true);
    try {
      await this.data.remove();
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
  imports: [MatDialogModule, ReactiveFormsModule],
  template: `<h2 mat-dialog-title>Record a measurement</h2>
    <mat-dialog-content
      ><p class="muted">A small observation makes a richer plant story.</p>
      <form id="measurement" [formGroup]="form" (ngSubmit)="submit()">
        @if (error()) {
          <p role="alert" class="form-error" tabindex="-1" id="measurement-error">{{ error() }}</p>
        }
        <div class="field">
          <label for="measurement-plant">Plant *</label
          ><select id="measurement-plant" formControlName="plant_id">
            @for (plant of data.plants; track plant.id) {
              <option [value]="plant.id">{{ plant.title }}</option>
            }
          </select>
        </div>
        <div class="field">
          <label for="measurement-type">Measurement *</label
          ><select id="measurement-type" formControlName="measurement_type_id">
            @for (type of data.types; track type.id) {
              <option [value]="type.id">
                {{ type.label }}{{ type.unit ? ' (' + type.unit + ')' : '' }}
              </option>
            }
          </select>
        </div>
        @if (type()?.data_type === 'numeric') {
          <div class="field">
            <label for="measurement-value">Value {{ type().unit }}</label
            ><input id="measurement-value" type="number" step="any" formControlName="value" />
          </div>
        } @else if (type()?.data_type === 'boolean') {
          <div class="field">
            <label for="measurement-boolean">Observation</label
            ><select id="measurement-boolean" formControlName="boolean_value">
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </div>
        } @else {
          <p class="info-note">This records an event. No value is needed.</p>
        }
        <div class="field">
          <label for="measurement-time">Observed at *</label
          ><input id="measurement-time" type="datetime-local" formControlName="recorded_at" />
        </div></form></mat-dialog-content
    ><mat-dialog-actions align="end"
      ><button class="btn" mat-dialog-close [disabled]="busy()">Cancel</button
      ><button class="btn primary" form="measurement" type="submit" [disabled]="busy()">
        {{ busy() ? 'Saving…' : 'Record measurement' }}
      </button></mat-dialog-actions
    >`,
})
export class MeasurementDialog {
  data = inject(MAT_DIALOG_DATA);
  api = inject(Api);
  ref = inject(MatDialogRef);
  fb = inject(FormBuilder);
  error = signal('');
  busy = signal(false);
  type = signal<any>(null);
  form = this.fb.group({
    plant_id: [this.data.plantId ?? this.data.plants[0]?.id ?? '', Validators.required],
    measurement_type_id: [this.data.types[0]?.id ?? '', Validators.required],
    value: [''],
    boolean_value: ['true'],
    recorded_at: [localDate(), Validators.required],
  });
  constructor() {
    this.type.set(this.data.types[0]);
    this.form.controls.measurement_type_id.valueChanges.subscribe((id) =>
      this.type.set(this.data.types.find((t: any) => t.id === id)),
    );
  }
  async submit() {
    const v = this.form.getRawValue();
    let value: any = null;
    if (this.type()?.data_type === 'numeric') {
      if (v.value === '' || !Number.isFinite(Number(v.value))) {
        this.error.set('Enter a numeric value.');
        return;
      }
      value = Number(v.value);
    } else if (this.type()?.data_type === 'boolean') value = v.boolean_value === 'true';
    if (this.form.invalid) {
      this.error.set('Choose a plant, type and observation time.');
      return;
    }
    this.busy.set(true);
    try {
      await this.api.send(`/plants/${v.plant_id}/measurements`, {
        measurement_type_id: v.measurement_type_id,
        value,
        recorded_at: isoDate(v.recorded_at!),
      });
      this.api.notify('Measurement recorded.');
      this.ref.close(true);
    } catch (e) {
      this.error.set((e as Error).message);
      setTimeout(() => document.getElementById('measurement-error')?.focus());
    } finally {
      this.busy.set(false);
    }
  }
}
export const openEditor = (dialog: MatDialog, data: EditorData) =>
  dialog
    .open(EditorDialog, {
      data,
      width: '540px',
      maxWidth: 'calc(100vw - 24px)',
      autoFocus: 'first-tabbable',
      disableClose: true,
    })
    .afterClosed();
export const confirm = (dialog: MatDialog, data: any) =>
  dialog
    .open(ConfirmDialog, { data, width: '440px', maxWidth: 'calc(100vw - 24px)' })
    .afterClosed();
export const recordMeasurement = (dialog: MatDialog, data: any) =>
  dialog
    .open(MeasurementDialog, {
      data,
      width: '520px',
      maxWidth: 'calc(100vw - 24px)',
      disableClose: true,
    })
    .afterClosed();
