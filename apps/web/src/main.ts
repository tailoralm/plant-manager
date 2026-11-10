import { bootstrapApplication } from '@angular/platform-browser';
import { inject, provideAppInitializer } from '@angular/core';
import {
  provideRouter,
  PreloadAllModules,
  withPreloading,
  Router,
  CanActivateFn,
} from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { App } from './app/app';
import { Api } from './app/core/api';
const authenticated: CanActivateFn = () =>
  inject(Api).user() ? true : inject(Router).createUrlTree(['/login']);
bootstrapApplication(App, {
  providers: [
    provideAnimationsAsync(),
    provideAppInitializer(() => inject(Api).init()),
    provideRouter(
      [
        { path: 'login', loadComponent: () => import('./app/pages/auth').then((m) => m.AuthPage) },
        {
          path: 'register',
          loadComponent: () => import('./app/pages/auth').then((m) => m.AuthPage),
          data: { register: true },
        },
        {
          path: '',
          canActivate: [authenticated],
          loadComponent: () => import('./app/pages/dashboard').then((m) => m.Dashboard),
        },
        {
          path: 'monitoring',
          canActivate: [authenticated],
          loadComponent: () => import('./app/pages/monitoring').then((m) => m.Monitoring),
        },
        {
          path: 'spaces',
          canActivate: [authenticated],
          loadComponent: () => import('./app/pages/spaces').then((m) => m.Spaces),
        },
        {
          path: 'spaces/:id',
          canActivate: [authenticated],
          loadComponent: () => import('./app/pages/spaces').then((m) => m.SpaceDetail),
        },
        {
          path: 'plants/:id',
          canActivate: [authenticated],
          loadComponent: () => import('./app/pages/plant').then((m) => m.PlantDetail),
        },
        {
          path: 'settings/sensors',
          canActivate: [authenticated],
          loadComponent: () => import('./app/pages/sensors').then((m) => m.Sensors),
        },
        {
          path: 'settings',
          canActivate: [authenticated],
          loadComponent: () => import('./app/pages/settings').then((m) => m.Settings),
        },
        { path: '**', redirectTo: '' },
      ],
      withPreloading(PreloadAllModules),
    ),
  ],
}).catch(console.error);
