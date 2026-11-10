import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { Api } from './core/api';
import { Icon } from './shared/icon';
@Component({
  selector: 'pm-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `<a class="skip-link" href="#main-content">Skip to content</a>
    @if (api.user()) {
      <aside class="sidebar">
        <a routerLink="/" class="brand"
          ><span class="brand-mark"><pm-icon name="leaf" /></span
          ><span>Plant Manager<small>A little care, every day</small></span></a
        >
        <div class="nav-caption">YOUR GROWING SPACE</div>
        <nav aria-label="Main navigation">
          @for (item of nav; track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: item.path === '/' }"
              #active="routerLinkActive"
              [attr.aria-current]="active.isActive ? 'page' : null"
              ><pm-icon [name]="item.icon" /><span>{{ item.label }}</span></a
            >
          }
        </nav>
        <div class="sidebar-bottom">
          <div class="care-note">
            <pm-icon name="leaf" />
            <p>Good things take a little time.<br /><strong>Keep growing.</strong></p>
          </div>
          <div class="account">
            <span class="avatar">{{ api.user()?.name?.charAt(0) }}</span>
            <div>
              <strong>{{ api.user()?.name }}</strong
              ><small>Your home collection</small>
            </div>
            <button class="icon-btn" aria-label="Log out" (click)="api.logout()">
              <pm-icon name="logout" />
            </button>
          </div>
        </div>
      </aside>
      <div class="workspace">
        <header class="topbar">
          <span class="topbar-title">Your everyday garden</span>
          <div class="header-tools">
            <label class="theme-control"
              ><pm-icon name="sun" /><span class="sr-only">Color theme</span
              ><select
                [value]="api.theme()"
                (change)="api.setTheme($any($event.target).value)"
                aria-label="Color theme"
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select></label
            ><span class="desktop-only user-greeting"
              >Hello, {{ api.user()?.name?.split(' ')?.[0] }}</span
            ><span class="avatar small-avatar">{{ api.user()?.name?.charAt(0) }}</span>
          </div>
        </header>
        <main id="main-content" tabindex="-1"><router-outlet /></main>
        <footer class="page-footer">Grown with care. Kept close to home.</footer>
      </div>
      <nav class="bottom-nav" aria-label="Mobile navigation">
        @for (item of nav; track item.path) {
          <a
            [routerLink]="item.path"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{ exact: item.path === '/' }"
            ><pm-icon [name]="item.icon" /><span>{{ item.label }}</span></a
          >
        }
      </nav>
    } @else {
      <main id="main-content" tabindex="-1" class="auth-main"><router-outlet /></main>
    }`,
})
export class App {
  api = inject(Api);
  router = inject(Router);
  nav = [
    { path: '/', label: 'Dashboard', icon: 'grid' },
    { path: '/monitoring', label: 'Monitoring', icon: 'chart' },
    { path: '/spaces', label: 'Spaces', icon: 'spaces' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];
  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      setTimeout(() => document.getElementById('main-content')?.focus());
    });
  }
}
