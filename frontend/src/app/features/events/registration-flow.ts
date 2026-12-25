import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ApiClient } from '../../core/api/api-client';
import { EventDetailDto, SocialEventSummaryDto, eventsApi, socialEventsApi } from '../../core/api/generated';
import { ConfirmRequest, ConfirmService } from '../../core/feedback/confirm.service';
import { Notify } from '../../core/feedback/notify';
import { I18n } from '../../core/i18n/i18n';

/**
 * Register / unregister with confirmations, toasts and the dinner prompt.
 * Every method resolves with the fresh detail, or null when the user cancelled.
 * API errors propagate (the global handler shows them); callers use try/finally for busy state.
 */
@Injectable({ providedIn: 'root' })
export class RegistrationFlow {
  private readonly api = inject(ApiClient);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(Notify);
  private readonly i18n = inject(I18n);
  private readonly router = inject(Router);

  /**
   * With `cart` the member asks for one of the limited carts; if none is left they are registered without. With
   * `birdiePool` they join the tournament's birdie pool. With `event.rulesUrl` (a rules PDF is uploaded) the confirmation
   * asks to read it first and links it.
   */
  async register(
    eventId: number,
    comment: string,
    event?: { available: number; isLocked: boolean; capacity?: number; rulesUrl?: string | null },
    cart = false,
    birdiePool = false,
  ): Promise<EventDetailDto | null> {
    const full = event !== undefined && event.available <= 0;
    const rulesUrl = event?.rulesUrl ?? null;
    const link = rulesUrl ? { href: rulesUrl, label: this.i18n.t('events.rules_open') } : undefined;
    const withRules = (message: string) => (rulesUrl ? `${message}\n\n${this.i18n.t('events.rules_before_register')}` : message);
    const confirmed = full
      ? await this.confirmWaitlist(event.capacity, withRules, link)
      : link
        ? await this.confirm.ask(withRules(this.i18n.t('events.register_confirm')), { link })
        : await this.confirm.ask(this.i18n.t('events.register_confirm'));
    if (!confirmed) {
      return null;
    }
    const detail = await eventsApi(this.api).register(eventId, { comment, cart, birdiePool });
    if (detail.myRegistration?.state === 'waitlist') {
      // Not "Erfolgreich angemeldet": on the waitlist the member is not registered (a dialog with the hourglass that has
      // to be acknowledged, not a toast), and gets no dinner offer yet
      await this.confirm.choose({
        icon: 'waitlist',
        title: this.i18n.t('events.status_waitlist'),
        message: this.i18n.t('events.waitlist_success', { position: detail.myRegistration.waitlistPosition ?? '?' }),
        actions: [],
        cancelLabel: this.i18n.t('actions.understood'),
      });
      return detail;
    }
    if (cart && !detail.myRegistration?.cart) {
      this.notify.warning('events.registered_without_cart');
    } else {
      this.notify.success('events.registration_success');
    }
    await this.offerDinner(detail);
    return detail;
  }

  /** Full tournament: its own dialog (hourglass, amber button "Auf die Warteliste"), not the green "Bestätigen". */
  private async confirmWaitlist(
    capacity: number | undefined,
    withRules: (message: string) => string,
    link: ConfirmRequest['link'],
  ): Promise<boolean> {
    const answer = await this.confirm.choose({
      icon: 'waitlist',
      title: this.i18n.t('events.waitlist_title'),
      message: withRules(this.i18n.t(capacity ? 'events.waitlist_message' : 'events.waitlist_message_plain', { capacity: capacity ?? 0 })),
      actions: [{ value: 'join', label: this.i18n.t('events.waitlist_join'), warning: true }],
      ...(link ? { link } : {}),
    });
    return answer === 'join';
  }

  async unregister(eventId: number, social: SocialEventSummaryDto | null): Promise<EventDetailDto | null> {
    if (social?.userRegistered) {
      const choice = await this.confirm.choose({
        title: this.i18n.t('events.unregister_choice_title'),
        message: this.i18n.t('events.unregister_choice_message'),
        actions: [
          { value: 'tournament', label: this.i18n.t('events.unregister_tournament_only'), danger: true },
          { value: 'both', label: this.i18n.t('events.unregister_both'), danger: true },
        ],
      });
      if (choice === null) {
        return null;
      }
      if (choice === 'both') {
        await socialEventsApi(this.api).unregister(social.id);
      }
    } else if (!(await this.confirm.ask(this.i18n.t('events.unregister_confirm'), { danger: true }))) {
      return null;
    }
    const detail = await eventsApi(this.api).unregister(eventId);
    this.notify.success('events.unregistration_success');
    return detail;
  }

  async updateComment(eventId: number, comment: string): Promise<EventDetailDto | null> {
    if (!(await this.confirm.ask(this.i18n.t('events.comment_update_confirm')))) {
      return null;
    }
    const detail = await eventsApi(this.api).updateComment(eventId, { comment });
    this.notify.success('events.comment_update_success');
    return detail;
  }

  private async offerDinner(detail: EventDetailDto): Promise<void> {
    const social = detail.socialEvent;
    if (!social || social.userRegistered || social.isLocked || (social.available !== null && social.available <= 0)) {
      return;
    }
    const answer = await this.confirm.choose({
      message: this.i18n.t('events.social_prompt_message', { name: social.name }),
      actions: [{ value: 'yes', label: this.i18n.t('events.social_prompt_yes') }],
      cancelLabel: this.i18n.t('events.social_prompt_no'),
    });
    if (answer === 'yes') {
      // "Zurück" on the dinner page then leads back to this tournament
      await this.router.navigate(['/social-events', social.id], { queryParams: { from: 'event' } });
    }
  }
}
