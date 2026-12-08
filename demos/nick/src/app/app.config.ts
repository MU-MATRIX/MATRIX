import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Hash URLs (/#/assets) let GitHub Pages serve the app from any folder without 404s on refresh.
    provideRouter(routes, withComponentInputBinding(), withHashLocation()),
  ],
};
