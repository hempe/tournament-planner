import { LoadError } from '../../../shared/ui/load-error';
import { Component, inject, input, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HlmCardImports } from '@ui/card';
import { HlmButtonImports } from '@ui/button';
import { HlmSpinner } from '@ui/spinner';
import { ApiClient, ApiError } from '../../../core/api/api-client';
import { AdminUserDto, UserCreateRequest, UserUpdateRequest, userAdminApi } from '../../../core/api/generated';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Notify } from '../../../core/feedback/notify';
import { I18n } from '../../../core/i18n/i18n';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { UserForm } from './user-form';
import { BackLink } from '../../../shared/ui/back-link';
import { Page, PageHeader } from '../../../shared/ui/page';

@Component({
  selector: 'app-user-edit-page',
  imports: [LoadError, RouterLink, HlmButtonImports, HlmSpinner, UserForm, TranslatePipe, HlmCardImports, BackLink, Page, PageHeader],
  template: `
    <div appPage>
      <app-back-link link="/users" />
      @if (user.hasValue()) {
        <app-page-header [title]="user.value().displayName" [subtitle]="'users.edit' | t" />
        @let u = user.value();
        <section hlmCard>
          <div hlmCardContent>
            <app-user-form mode="edit" [initial]="u" [error]="error()" [busy]="busy()" (save)="update($event)" />
          </div>
        </section>
        <!-- Roles as labelled buttons with the current state spelled out (no look-alike icons in the user list) -->
        <section hlmCard data-permissions>
          <div hlmCardHeader><h2 hlmCardTitle>{{ 'users.permissions' | t }}</h2></div>
          <div hlmCardContent class="flex flex-col divide-y">
            <div data-role="admin" class="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center">
              <div class="flex flex-col sm:flex-1">
                <span class="font-medium">{{ 'users.admin' | t }}</span>
                <span class="text-muted-foreground">{{ (u.isAdmin ? 'users.has_admin_rights' : 'users.no_admin_rights') | t }}</span>
              </div>
              <button hlmBtn variant="outline" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="toggleAdmin()">
                {{ (u.isAdmin ? 'users.remove_admin_rights' : 'users.give_admin_rights') | t }}
              </button>
            </div>
            <div data-role="comment-reader" class="flex flex-col gap-2 pt-3 sm:flex-row sm:items-center">
              <div class="flex flex-col sm:flex-1">
                <span class="font-medium">{{ 'users.comment_reader' | t }}</span>
                <span class="text-muted-foreground">
                  {{ (u.isAdmin ? 'users.comment_reader_admin' : u.commentReader ? 'users.has_comment_reader' : 'users.no_comment_reader') | t }}
                </span>
              </div>
              @if (!u.isAdmin) {
                <button hlmBtn variant="outline" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="toggleCommentReader()">
                  {{ (u.commentReader ? 'users.remove_comment_reader' : 'users.give_comment_reader') | t }}
                </button>
              }
            </div>
          </div>
        </section>
        <!-- Deleting lives here, at the end – not as a trash icon on every row of the list (C9) -->
        <section data-danger-zone class="flex flex-col gap-3 rounded-xl border border-destructive/30 p-4 sm:flex-row sm:items-center">
          <div class="flex-1">
            <h2 class="text-lg font-semibold">{{ 'users.delete_user' | t }}</h2>
            <p class="text-muted-foreground">{{ 'users.delete_user_hint' | t }}</p>
          </div>
          <button hlmBtn variant="destructive" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="remove()">
            {{ 'users.delete' | t }}
          </button>
        </section>
      } @else if (user.error()) {
        <app-load-error [error]="user.error()" notFoundKey="users.not_found" (retry)="user.reload()" />
        <a hlmBtn variant="outline" class="self-start" routerLink="/users">{{ 'nav.users' | t }}</a>
      } @else {
        <div class="flex justify-center p-8"><hlm-spinner /></div>
      }
    </div>
  `,
})
export class UserEditPage {
  /** From the route (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly notify = inject(Notify);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);

  protected readonly user = resource({
    params: () => this.id(),
    loader: ({ params, abortSignal }) => userAdminApi(this.api).show(params, { signal: abortSignal }),
  });

  protected readonly error = signal<ApiError | null>(null);
  protected readonly busy = signal(false);

  protected async update(body: UserCreateRequest | UserUpdateRequest): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    try {
      const updated = await userAdminApi(this.api).update(this.id(), body as UserUpdateRequest);
      this.notify.success('users.update_success');
      if (updated.nameConflict) {
        this.notify.warning('users.name_conflict');
      }
      await this.router.navigateByUrl('/users');
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) {
        this.error.set(e);
        return;
      }
      throw e;
    } finally {
      this.busy.set(false);
    }
  }

  protected async toggleAdmin(): Promise<void> {
    const u = this.user.value()!;
    const key = u.isAdmin ? 'users.remove_admin_rights_confirm' : 'users.give_admin_rights_confirm';
    if (!(await this.confirm.ask(this.i18n.t(key, { username: u.username })))) {
      return;
    }
    await this.setRole(() => (u.isAdmin ? userAdminApi(this.api).revokeAdmin(u.id) : userAdminApi(this.api).grantAdmin(u.id)), 'users.admin_update_success');
  }

  /** Role "Kommentare lesen" (admins read comments anyway, so there is no button for them). */
  protected async toggleCommentReader(): Promise<void> {
    const u = this.user.value()!;
    const key = u.commentReader ? 'users.remove_comment_reader_confirm' : 'users.give_comment_reader_confirm';
    if (!(await this.confirm.ask(this.i18n.t(key, { username: u.displayName })))) {
      return;
    }
    await this.setRole(
      () => (u.commentReader ? userAdminApi(this.api).revokeCommentReader(u.id) : userAdminApi(this.api).grantCommentReader(u.id)),
      'users.comment_reader_update_success',
    );
  }

  protected async remove(): Promise<void> {
    const u = this.user.value()!;
    if (!(await this.confirm.ask(this.i18n.t('users.delete_confirm', { username: u.username }), { danger: true }))) {
      return;
    }
    this.busy.set(true);
    try {
      await userAdminApi(this.api).delete(u.id);
      this.notify.success('users.delete_success');
      await this.router.navigateByUrl('/users');
    } finally {
      this.busy.set(false);
    }
  }

  private async setRole(call: () => Promise<AdminUserDto>, successKey: string): Promise<void> {
    this.busy.set(true);
    try {
      this.user.value.set(await call());
      this.notify.success(successKey);
    } finally {
      this.busy.set(false);
    }
  }
}
