import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { User, Page } from '@plant-manager/contracts';
export class RequestError extends Error {
  constructor(
    message: string,
    public fields: Record<string, string[]> = {},
    public status = 400,
  ) {
    super(message);
  }
}
@Injectable({ providedIn: 'root' })
export class Api {
  user = signal<User | null>(null);
  registrationOpen = signal(false);
  ready = signal(false);
  effectiveTheme = signal('light');
  theme = signal(localStorage.getItem('pm_theme') ?? 'system');
  private csrf = '';
  private refreshPromise: Promise<any> | null = null;
  private router = inject(Router);
  private snack = inject(MatSnackBar);
  constructor() {
    this.applyTheme();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.applyTheme());
  }
  async init() {
    try {
      const status = await this.get('/auth/status');
      this.csrf = status.csrf_token;
      this.registrationOpen.set(status.registration_open);
      try {
        await this.send('/auth/refresh', {}, 'POST', false);
        this.user.set(await this.get('/users/me'));
        const settings = await this.get('/settings');
        this.setTheme(settings.theme ?? this.theme(), false);
      } catch {
        this.user.set(null);
      }
    } catch {
      this.notify('The server is unavailable. Reload to try again.');
    } finally {
      this.ready.set(true);
    }
  }
  async send(path: string, body?: any, method = 'POST', retry = true): Promise<any> {
    if (!['GET', 'HEAD'].includes(method) && !this.csrf) {
      const status = await this.get('/auth/status');
      this.csrf = status.csrf_token;
      this.registrationOpen.set(status.registration_open);
    }
    const headers: Record<string, string> = {};
    if (body !== undefined && !(body instanceof FormData))
      headers['Content-Type'] = 'application/json';
    if (this.csrf) headers['X-CSRF-Token'] = this.csrf;
    let response: Response;
    try {
      response = await fetch(`/api${path}`, {
        method,
        headers,
        credentials: 'same-origin',
        body:
          body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      });
    } catch {
      throw new RequestError('The server could not be reached. Check your connection.', {}, 0);
    }
    if (response.status === 401 && retry && !path.startsWith('/auth/')) {
      try {
        this.refreshPromise ??= this.send('/auth/refresh', {}, 'POST', false).finally(
          () => (this.refreshPromise = null),
        );
        await this.refreshPromise;
        return this.send(path, body, method, false);
      } catch {
        this.user.set(null);
        void this.router.navigate(['/login']);
      }
    }
    if (response.status === 204) return null;
    const data = await response.json();
    if (!response.ok)
      throw new RequestError(
        data.error?.message ?? 'The request failed.',
        data.error?.fields ?? {},
        response.status,
      );
    return data;
  }
  get(path: string) {
    return this.send(path, undefined, 'GET');
  }
  patch(path: string, body: any) {
    return this.send(path, body, 'PATCH');
  }
  delete(path: string) {
    return this.send(path, undefined, 'DELETE');
  }
  async all(path: string): Promise<any[]> {
    let items: any[] = [];
    let page = 1;
    while (true) {
      const data: Page<any> = await this.get(
        `${path}${path.includes('?') ? '&' : '?'}page=${page}&page_size=200`,
      );
      items.push(...data.items);
      if (items.length >= data.total || !data.items.length) return items;
      page++;
    }
  }
  notify(message: string) {
    this.snack.open(message, 'Close', { duration: 5000, politeness: 'polite' });
  }
  async logout() {
    try {
      await this.send('/auth/logout', {});
    } finally {
      this.user.set(null);
      void this.router.navigate(['/login']);
    }
  }
  setTheme(theme: string, persist = true) {
    this.theme.set(theme);
    localStorage.setItem('pm_theme', theme);
    this.applyTheme();
    if (persist && this.user())
      this.patch('/settings', { theme }).catch((e) => this.notify(e.message));
  }
  private applyTheme() {
    const theme =
      this.theme() === 'system'
        ? matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : this.theme();
    this.effectiveTheme.set(theme);
    document.documentElement.dataset['theme'] = theme;
  }
}
export function localDate(value: Date | string = new Date()) {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export const isoDate = (value: string) => new Date(value).toISOString();
