import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { Api, RequestError } from '../core/api';
import { Icon } from '../shared/icon';
@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, Icon],
  template: `<div class="auth-layout">
    <section class="auth-story">
      <a class="brand" routerLink="/"
        ><span class="brand-mark"><pm-icon name="leaf" /></span><span>Plant Manager</span></a
      >
      <div>
        <span class="eyebrow">A HOME FOR YOUR GREEN THINGS</span>
        <h1>A little care.<br />A lot of growth.</h1>
        <p>
          Keep your plants, their stories, and the small details that help them thrive — together in
          one place.
        </p>
        <div class="botanical-illustration" aria-hidden="true">
          <svg viewBox="0 0 400 350" fill="none">
            <path d="M199 263V87" stroke="currentColor" stroke-width="4" />
            <path
              d="M198 174C106 179 80 129 87 79c66-6 109 34 111 95ZM202 213c88 8 123-40 116-91-67-11-108 30-116 91ZM201 134c61-4 86-44 76-87-57 2-83 42-76 87Z"
              fill="currentColor"
              opacity=".65"
            />
            <path d="M137 253h126l-17 78h-92z" fill="currentColor" opacity=".9" />
            <path d="M126 250h148v18H126z" fill="currentColor" />
          </svg>
        </div>
      </div>
      <p class="auth-caption">Your plants. Your server. Your little corner of green.</p>
    </section>
    <section class="auth-form-section">
      <div class="auth-card">
        <span class="eyebrow">{{ register ? 'LET’S PLANT THE FIRST SEED' : 'WELCOME BACK' }}</span>
        <h2>{{ register ? 'Start your collection' : 'Come on in.' }}</h2>
        <p class="muted">
          {{
            register
              ? 'Create an account for your home garden.'
              : 'Your green companions are waiting for you.'
          }}
        </p>
        @if (register && !api.registrationOpen()) {
          <p class="info-note">
            Registration is closed. Ask the server owner to enable additional accounts.
          </p>
          <a class="btn" routerLink="/login">Back to sign in</a>
        } @else {
          <form [formGroup]="form" (ngSubmit)="submit()">
            @if (error()) {
              <div class="form-error" tabindex="-1" id="auth-error" role="alert">{{ error() }}</div>
            }
            @if (register) {
              <div class="field">
                <label for="name">Your name</label
                ><input id="name" formControlName="name" autocomplete="name" /><small
                  class="field-error"
                  >{{ fieldError('name') }}</small
                >
              </div>
            }
            <div class="field">
              <label for="email">Email address</label
              ><input
                id="email"
                type="email"
                formControlName="email"
                autocomplete="email"
                aria-describedby="email-error"
              /><small class="field-error" id="email-error">{{ fieldError('email') }}</small>
            </div>
            <div class="field">
              <label for="password">Password</label>
              <div class="password-field">
                <input
                  id="password"
                  [type]="showPassword() ? 'text' : 'password'"
                  formControlName="password"
                  [attr.autocomplete]="register ? 'new-password' : 'current-password'"
                  aria-describedby="password-error"
                /><button
                  class="password-toggle"
                  type="button"
                  (click)="showPassword.set(!showPassword())"
                  [attr.aria-pressed]="showPassword()"
                >
                  {{ showPassword() ? 'Hide' : 'Show' }}
                </button>
              </div>
              <small id="password-error" [class.field-error]="submitted">{{
                fieldError('password') || (register ? 'At least 10 characters.' : '')
              }}</small>
            </div>
            @if (register) {
              <div class="field">
                <label for="confirm">Confirm password</label
                ><input
                  id="confirm"
                  type="password"
                  formControlName="confirm"
                  autocomplete="new-password"
                />
              </div>
            }
            <button class="btn primary full" type="submit" [disabled]="busy()">
              {{ busy() ? 'One moment…' : register ? 'Create account' : 'Sign in'
              }}<pm-icon name="arrow" />
            </button>
          </form>
          @if (!register) {
            @if (api.registrationOpen()) {
              <p class="auth-switch">New here? <a routerLink="/register">Create your account</a></p>
            }
            <details class="recovery">
              <summary>Forgot your password?</summary>
              <p>
                Ask your server owner to reset your password using the account recovery command in
                the deployment guide.
              </p>
            </details>
          } @else {
            <p class="auth-switch">Already have an account? <a routerLink="/login">Sign in</a></p>
          }
        }
      </div>
    </section>
  </div>`,
})
export class AuthPage {
  api = inject(Api);
  router = inject(Router);
  register = !!inject(ActivatedRoute).snapshot.data['register'];
  fb = inject(FormBuilder);
  error = signal('');
  busy = signal(false);
  showPassword = signal(false);
  submitted = false;
  fields: Record<string, string[]> = {};
  form = this.fb.nonNullable.group({
    name: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(10)]],
    confirm: [''],
  });
  fieldError(key: string) {
    return (
      this.fields[key]?.join(' ') ||
      (this.submitted && this.form.get(key)?.invalid ? 'Please enter a valid ' + key + '.' : '')
    );
  }
  async submit() {
    this.submitted = true;
    this.fields = {};
    const v = this.form.getRawValue();
    if (this.form.invalid || (this.register && (!v.name.trim() || v.password !== v.confirm))) {
      this.error.set(
        this.register && v.password !== v.confirm
          ? 'Passwords must match.'
          : 'Please complete the required fields.',
      );
      setTimeout(() => document.getElementById('auth-error')?.focus());
      return;
    }
    this.busy.set(true);
    try {
      this.api.user.set(await this.api.send(this.register ? '/auth/register' : '/auth/login', v));
      const preferences = await this.api.get('/settings');
      this.api.setTheme(preferences.theme ?? 'system', false);
      if (this.register)
        this.api.registrationOpen.set((await this.api.get('/auth/status')).registration_open);
      void this.router.navigate(['/']);
    } catch (e) {
      const error = e as RequestError;
      this.error.set(error.message);
      this.fields = error.fields;
      setTimeout(() => document.getElementById('auth-error')?.focus());
    } finally {
      this.busy.set(false);
    }
  }
}
