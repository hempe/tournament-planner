import {
  ApplicationConfig,
  ErrorHandler,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { API_HOOKS } from './core/api/api-client';
import { AppErrorHandler } from './core/errors/app-error-handler';
import { apiHooks, initializeApp } from './core/init';
import { scrollToTopOnPageChange } from './core/layout/scroll-to-top';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideAppInitializer(scrollToTopOnPageChange),
    { provide: ErrorHandler, useClass: AppErrorHandler },
    { provide: API_HOOKS, useFactory: apiHooks },
    provideAppInitializer(initializeApp),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
