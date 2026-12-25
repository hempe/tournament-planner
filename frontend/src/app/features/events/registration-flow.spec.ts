import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ApiClient } from '../../core/api/api-client';
import { EventDetailDto, SocialEventSummaryDto } from '../../core/api/generated';
import { ConfirmService } from '../../core/feedback/confirm.service';
import { Notify } from '../../core/feedback/notify';
import { I18n } from '../../core/i18n/i18n';
import { RegistrationFlow } from './registration-flow';

function social(over: Partial<SocialEventSummaryDto> = {}): SocialEventSummaryDto {
  return {
    id: 9, tournamentId: 3, name: 'Dinner', date: '2099-06-01', isLocked: false,
    totalCapacity: 10, registered: 2, available: 8, userRegistered: false, ...over,
  };
}

function detail(over: Partial<EventDetailDto> = {}, eventOver: Partial<EventDetailDto['event']> = {}): EventDetailDto {
  return {
    event: {
      id: 3, name: 'Cup', date: '2099-06-01', capacity: 10, joined: 1, waitlist: 0,
      available: 5, isLocked: false, manuallyLocked: false, userState: 'registered', carts: null, cartsAvailable: null, description: null, socialEventId: null, startTime: null, location: null, handicapRelevant: true, birdiePar: null, hasRules: false, photosUrl: null, ...eventOver,
    },
    description: null, priceMembers: null, priceGuests: null, registrationClose: null, startTime: null, location: null, handicapRelevant: true,
    myRegistration: { state: 'registered', comment: '', cart: false, waitlistPosition: null, birdiePool: false }, participants: [], guests: [], socialEvent: null,
    ...over,
  };
}

describe('RegistrationFlow', () => {
  let api: { get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn>; patch: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
  let confirm: { ask: ReturnType<typeof vi.fn>; choose: ReturnType<typeof vi.fn> };
  let notify: { success: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.fn>;
  let flow: RegistrationFlow;

  beforeEach(() => {
    api = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    confirm = { ask: vi.fn().mockResolvedValue(true), choose: vi.fn().mockResolvedValue(null) };
    notify = { success: vi.fn(), info: vi.fn(), warning: vi.fn() };
    navigate = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiClient, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: Notify, useValue: notify },
        { provide: Router, useValue: { navigate } },
      ],
    });
    TestBed.inject(I18n).use('de', {
      events: {
        rules_before_register: 'Bitte zuerst die Spielregeln lesen.',
        rules_open: 'Spielregeln ansehen',
        waitlist_title: 'Turnier ist voll',
        waitlist_message: 'Alle :capacity Plätze sind vergeben.',
        waitlist_message_plain: 'Alle Plätze sind vergeben.',
        waitlist_join: 'Auf die Warteliste',
        status_waitlist: 'Du stehst auf der Warteliste',
        waitlist_success: 'Platz :position – noch nicht angemeldet.',
        register_confirm: 'REGISTER?',
        unregister_confirm: 'UNREGISTER?',
        comment_update_confirm: 'COMMENT?',
        social_prompt_message: 'Auch :name?',
        social_prompt_yes: 'Ja',
        social_prompt_no: 'Nein',
        unregister_choice_title: 'Abmeldung',
        unregister_choice_message: 'Von welchem?',
        unregister_tournament_only: 'Nur Turnier',
        unregister_both: 'Beide',
      },
    });
    flow = TestBed.inject(RegistrationFlow);
  });

  describe('register', () => {
    it('full: its own waitlist dialog (hourglass, amber "Auf die Warteliste"), not the green "Bestätigen"', async () => {
      confirm.choose.mockResolvedValue('join');
      api.post.mockResolvedValue(detail({ myRegistration: { state: 'waitlist', comment: '', cart: false, waitlistPosition: 3, birdiePool: false } }));

      await flow.register(3, 'hi', { available: 0, isLocked: false, capacity: 80 });

      expect(confirm.ask).not.toHaveBeenCalled();
      expect(confirm.choose).toHaveBeenCalledWith({
        icon: 'waitlist',
        title: 'Turnier ist voll',
        message: 'Alle 80 Plätze sind vergeben.',
        actions: [{ value: 'join', label: 'Auf die Warteliste', warning: true }],
      });
      expect(api.post).toHaveBeenCalled();
    });

    it('not full: the normal question', async () => {
      api.post.mockResolvedValue(detail());

      await flow.register(3, 'hi', { available: 2, isLocked: false, capacity: 80 });

      expect(confirm.ask).toHaveBeenLastCalledWith('REGISTER?');
    });

    it('with a rules PDF: the question asks to read it first and links it (also on the waitlist)', async () => {
      api.post.mockResolvedValue(detail());
      const link = { href: '/api/events/3/rules', label: 'Spielregeln ansehen' };

      await flow.register(3, 'hi', { available: 2, isLocked: false, capacity: 80, rulesUrl: '/api/events/3/rules' });
      expect(confirm.ask).toHaveBeenLastCalledWith('REGISTER?\n\nBitte zuerst die Spielregeln lesen.', { link });

      confirm.choose.mockResolvedValue(null);
      await flow.register(3, 'hi', { available: 0, isLocked: false, capacity: 80, rulesUrl: '/api/events/3/rules' });
      expect(confirm.choose).toHaveBeenLastCalledWith(expect.objectContaining({ link, message: expect.stringContaining('Bitte zuerst die Spielregeln lesen.') }));
    });

    it('cancelling the waitlist dialog sends nothing', async () => {
      confirm.choose.mockResolvedValue(null);

      await expect(flow.register(3, 'hi', { available: 0, isLocked: false })).resolves.toBeNull();

      expect(api.post).not.toHaveBeenCalled();
    });

    it('on the waitlist: a dialog with the hourglass and the place instead of "Erfolgreich angemeldet", no dinner offer', async () => {
      confirm.choose.mockResolvedValueOnce('join').mockResolvedValueOnce(null);
      api.post.mockResolvedValue(
        detail({ myRegistration: { state: 'waitlist', comment: '', cart: false, waitlistPosition: 3, birdiePool: false }, socialEvent: social() }),
      );

      await flow.register(3, 'hi', { available: 0, isLocked: false, capacity: 80 });

      expect(confirm.choose).toHaveBeenLastCalledWith(
        expect.objectContaining({ icon: 'waitlist', title: 'Du stehst auf der Warteliste', message: 'Platz 3 – noch nicht angemeldet.', actions: [] }),
      );
      expect(notify.success).not.toHaveBeenCalled();
      // the join dialog and the waitlist dialog – no dinner prompt after them
      expect(confirm.choose).toHaveBeenCalledTimes(2);
    });

    it('a server-side waitlist (place taken meanwhile) also gets the waitlist dialog', async () => {
      api.post.mockResolvedValue(detail({ myRegistration: { state: 'waitlist', comment: '', cart: false, waitlistPosition: 1, birdiePool: false } }));

      await flow.register(3, 'hi', { available: 1, isLocked: false, capacity: 80 });

      expect(confirm.choose).toHaveBeenLastCalledWith(expect.objectContaining({ icon: 'waitlist', message: 'Platz 1 – noch nicht angemeldet.' }));
      expect(notify.success).not.toHaveBeenCalled();
    });

    it('does nothing when the confirmation is cancelled', async () => {
      confirm.ask.mockResolvedValue(false);

      await expect(flow.register(3, 'hi')).resolves.toBeNull();

      expect(api.post).not.toHaveBeenCalled();
    });

    it('with a cart: sends it; if none was left the toast says so', async () => {
      api.post.mockResolvedValue(detail());

      await flow.register(3, '', undefined, true);

      expect(api.post).toHaveBeenCalledWith('/events/3/registrations', { comment: '', cart: true, birdiePool: false }, undefined);
      expect(notify.warning).toHaveBeenCalledWith('events.registered_without_cart');
      expect(notify.success).not.toHaveBeenCalled();

      const withCart = detail();
      withCart.myRegistration = { state: 'registered', comment: '', cart: true, waitlistPosition: null, birdiePool: false };
      api.post.mockResolvedValue(withCart);
      await flow.register(3, '', undefined, true);
      expect(notify.success).toHaveBeenCalledWith('events.registration_success');
    });

    it('registers with the comment, toasts and returns the fresh detail', async () => {
      const fresh = detail();
      api.post.mockResolvedValue(fresh);

      await expect(flow.register(3, 'hi')).resolves.toBe(fresh);

      expect(api.post).toHaveBeenCalledWith('/events/3/registrations', { comment: 'hi', cart: false, birdiePool: false }, undefined);
      expect(notify.success).toHaveBeenCalledWith('events.registration_success');
      expect(confirm.choose).not.toHaveBeenCalled();
    });

    it.each([
      ['no social event', detail()],
      ['already registered for the dinner', detail({ socialEvent: social({ userRegistered: true }) })],
      ['dinner locked', detail({ socialEvent: social({ isLocked: true }) })],
      ['dinner full', detail({ socialEvent: social({ available: 0 }) })],
    ])('offers no dinner prompt: %s', async (_name, fresh) => {
      api.post.mockResolvedValue(fresh);

      await flow.register(3, '');

      expect(confirm.choose).not.toHaveBeenCalled();
    });

    it('offers the dinner and navigates on yes', async () => {
      api.post.mockResolvedValue(detail({ socialEvent: social() }));
      confirm.choose.mockResolvedValue('yes');

      await flow.register(3, '');

      expect(confirm.choose).toHaveBeenCalledWith({
        message: 'Auch Dinner?',
        actions: [{ value: 'yes', label: 'Ja' }],
        cancelLabel: 'Nein',
      });
      expect(navigate).toHaveBeenCalledWith(['/social-events', 9], { queryParams: { from: 'event' } });
    });

    it('stays put when the dinner is declined; unlimited dinners are offered', async () => {
      api.post.mockResolvedValue(detail({ socialEvent: social({ available: null }) }));

      await flow.register(3, '');

      expect(confirm.choose).toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('unregister', () => {
    it('uses a plain confirmation without a dinner registration', async () => {
      api.delete.mockResolvedValue(detail());

      await flow.unregister(3, social({ userRegistered: false }));

      expect(confirm.ask).toHaveBeenCalledWith('UNREGISTER?', { danger: true });
      expect(confirm.choose).not.toHaveBeenCalled();
      expect(api.delete).toHaveBeenCalledTimes(1);
      expect(api.delete).toHaveBeenCalledWith('/events/3/registrations/me', undefined);
      expect(notify.success).toHaveBeenCalledWith('events.unregistration_success');
    });

    it('both: unregisters the dinner first, then the tournament', async () => {
      confirm.choose.mockResolvedValue('both');
      api.delete.mockResolvedValue(detail());

      await flow.unregister(3, social({ userRegistered: true }));

      expect(api.delete.mock.calls.map((c) => c[0])).toEqual([
        '/social-events/9/registrations/me',
        '/events/3/registrations/me',
      ]);
      expect(confirm.choose).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Abmeldung',
          message: 'Von welchem?',
          actions: [
            { value: 'tournament', label: 'Nur Turnier', danger: true },
            { value: 'both', label: 'Beide', danger: true },
          ],
        }),
      );
    });

    it('tournament only: leaves the dinner alone', async () => {
      confirm.choose.mockResolvedValue('tournament');
      api.delete.mockResolvedValue(detail());

      await flow.unregister(3, social({ userRegistered: true }));

      expect(api.delete.mock.calls.map((c) => c[0])).toEqual(['/events/3/registrations/me']);
    });

    it('cancel: no calls, returns null', async () => {
      confirm.choose.mockResolvedValue(null);
      await expect(flow.unregister(3, social({ userRegistered: true }))).resolves.toBeNull();

      confirm.ask.mockResolvedValue(false);
      await expect(flow.unregister(3, null)).resolves.toBeNull();

      expect(api.delete).not.toHaveBeenCalled();
    });
  });

  describe('updateComment', () => {
    it('confirms, patches and toasts', async () => {
      const fresh = detail();
      api.patch.mockResolvedValue(fresh);

      await expect(flow.updateComment(3, 'new')).resolves.toBe(fresh);

      expect(confirm.ask).toHaveBeenCalledWith('COMMENT?');
      expect(api.patch).toHaveBeenCalledWith('/events/3/registrations/me', { comment: 'new' }, undefined);
      expect(notify.success).toHaveBeenCalledWith('events.comment_update_success');
    });

    it('does nothing when cancelled', async () => {
      confirm.ask.mockResolvedValue(false);

      await expect(flow.updateComment(3, 'new')).resolves.toBeNull();

      expect(api.patch).not.toHaveBeenCalled();
    });
  });
});
