import { Component, computed, inject, input, signal } from '@angular/core';
import { FormField, form, required, submit } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideEye, lucideEyeOff } from '@ng-icons/lucide';
import { HlmButtonImports } from '@ui/button';
import { HlmCardImports } from '@ui/card';
import { HlmInputImports } from '@ui/input';
import { HlmLabelImports } from '@ui/label';
import { ApiError } from '../../core/api/api-client';
import { SessionStore } from '../../core/auth/session.store';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Page } from '../../shared/ui/page';
import { CHECKBOX_CLASSES, CHECKBOX_LABEL_CLASSES } from '../../shared/forms/checkbox';

/** Only same-site paths are allowed as redirect targets (no open redirects). */
export function safeReturnUrl(url: string | undefined): string {
  return url && url.startsWith('/') && !url.startsWith('//') ? url : '/';
}

@Component({
  selector: 'app-login-page',
  providers: [provideIcons({ lucideEye, lucideEyeOff })],
  imports: [FormField, NgIcon, HlmButtonImports, HlmCardImports, HlmInputImports, HlmLabelImports, TranslatePipe, Page],
  template: `
    <div appPage width="narrow" class="sm:mt-8">
      <section hlmCard>
        <div hlmCardHeader>
          <h1 hlmCardTitle>{{ 'auth.login' | t }}</h1>
        </div>
        <form hlmCardContent class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); login()">
          <div class="flex flex-col gap-2">
            <label hlmLabel for="username">{{ 'auth.username' | t }}</label>
            <input hlmInput id="username" autocomplete="username" [formField]="loginForm.username" />
            @if (loginForm.username().touched() && loginForm.username().invalid()) {
              <p class="text-sm text-destructive">{{ requiredMessage('auth.username') }}</p>
            }
          </div>
          <div class="flex flex-col gap-2">
            <label hlmLabel for="password">{{ 'auth.password' | t }}</label>
            <!-- The familiar eye inside the field (as in banking apps), 44 px tap target; crossed out while visible -->
            <div class="relative">
              <input
                hlmInput
                id="password"
                class="pr-12"
                [type]="showPassword() ? 'text' : 'password'"
                autocomplete="current-password"
                [formField]="loginForm.password"
              />
              <button
                type="button"
                data-toggle-password
                aria-controls="password"
                class="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                [attr.aria-pressed]="showPassword()"
                [attr.aria-label]="(showPassword() ? 'auth.hide_password' : 'auth.show_password') | t"
                [attr.title]="(showPassword() ? 'auth.hide_password' : 'auth.show_password') | t"
                (click)="showPassword.set(!showPassword())"
              >
                @if (showPassword()) {
                  <ng-icon name="lucideEyeOff" size="22" aria-hidden="true" />
                } @else {
                  <ng-icon name="lucideEye" size="22" aria-hidden="true" />
                }
              </button>
            </div>
            @if (loginForm.password().touched() && loginForm.password().invalid()) {
              <p class="text-sm text-destructive">{{ requiredMessage('auth.password') }}</p>
            }
          </div>
          <!-- Ticked by default: most members use their own phone and should rarely have to log in again -->
          <div class="flex flex-col">
            <label data-remember [class]="checkboxLabelClasses">
              <input type="checkbox" [class]="checkboxClasses" [checked]="remember()" (change)="remember.set($any($event.target).checked)" />
              <span class="pt-[0.3em]">{{ 'auth.remember_me' | t }}</span>
            </label>
            <p class="pl-9 text-sm text-muted-foreground">{{ 'auth.remember_me_hint' | t }}</p>
          </div>
          @if (error(); as key) {
            <p role="alert" class="text-sm text-destructive">{{ key | t }}</p>
            <!-- Only after a failed login: the club text (e.g. "on your member card"); empty in the base texts = none -->
            @if (credentialsHint(); as hint) {
              <p data-credentials-hint class="text-muted-foreground">{{ hint }}</p>
            }
          }
          <button hlmBtn type="submit" [disabled]="busy()">{{ 'auth.login' | t }}</button>
        </form>
      </section>
    </div>
  `,
})
export class LoginPage {
  /** From the ?returnUrl= query parameter (withComponentInputBinding). */
  readonly returnUrl = input<string>();

  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18n);

  protected readonly model = signal({ username: '', password: '' });
  protected readonly loginForm = form(this.model, (path) => {
    required(path.username);
    required(path.password);
  });
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly remember = signal(true);
  protected readonly checkboxLabelClasses = CHECKBOX_LABEL_CLASSES;
  protected readonly checkboxClasses = CHECKBOX_CLASSES;
  protected readonly credentialsHint = computed(() => this.i18n.t('auth.credentials_hint'));

  protected requiredMessage(labelKey: string): string {
    return this.i18n.t('validation.required', { field: this.i18n.t(labelKey) });
  }

  protected async login(): Promise<void> {
    this.error.set(null);
    await submit(this.loginForm, async () => {
      this.busy.set(true);
      try {
        const { username, password } = this.model();
        await this.session.login(username, password, this.remember());
        await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
      } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
          this.error.set(error.error);
          return undefined;
        }
        throw error;
      } finally {
        this.busy.set(false);
      }
      return undefined;
    });
  }
}
