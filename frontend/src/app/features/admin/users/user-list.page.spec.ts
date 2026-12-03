import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiClient } from '../../../core/api/api-client';
import { AdminUserDto } from '../../../core/api/generated';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Notify } from '../../../core/feedback/notify';
import { I18n } from '../../../core/i18n/i18n';
import { UserListPage } from './user-list.page';
import { amigosFlavor, provideTestFlavor, setTestFlavor } from '../../../core/flavor/testing';

function user(id: number, username: string, over: Partial<AdminUserDto> = {}): AdminUserDto {
  return { id, username, firstName: 'Vor', lastName: `Name${id}`, displayName: `Vor Name${id}`, male: true, isAdmin: false, commentReader: false, rfeg: null, memberNumber: null, phone: null, handicap: null, priority: null, nameConflict: false, ...over };
}

describe('UserListPage', () => {
  let api: Record<'get' | 'put' | 'post' | 'delete', ReturnType<typeof vi.fn>>;
  let confirm: { ask: ReturnType<typeof vi.fn> };
  let notify: { success: ReturnType<typeof vi.fn> };
  const users = [user(1, 'anna', { isAdmin: true }), user(2, 'bert')];

  afterEach(() => setTestFlavor(null));

  beforeEach(() => {
    api = { get: vi.fn().mockResolvedValue(users), put: vi.fn(), post: vi.fn(), delete: vi.fn() };
    confirm = { ask: vi.fn().mockResolvedValue(true) };
    notify = { success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideTestFlavor(), { provide: ApiClient, useValue: api }, { provide: ConfirmService, useValue: confirm }, { provide: Notify, useValue: notify }],
    });
    TestBed.inject(I18n).use('de', {
      users: {
        title: 'Benutzer', username: 'Benutzername', admin: 'Administrator', add_user: 'Benutzer hinzufügen', edit: 'Bearbeiten', delete: 'Löschen',
        give_admin_rights: 'Admin-Rechte geben', remove_admin_rights: 'Admin-Rechte entziehen',
        search: 'Benutzer suchen', no_users_found: 'Keine Benutzer gefunden.',
        give_admin_rights_confirm: ':username Admin rechte geben?', remove_admin_rights_confirm: ':username Admin rechte entnehmen?',
        comment_reader: 'Kommentare lesen', give_comment_reader: 'Darf Kommentare lesen', remove_comment_reader: 'Kommentare lesen entziehen',
        give_comment_reader_confirm: ':username darf Kommentare lesen?', remove_comment_reader_confirm: ':username Kommentare entziehen?',
        delete_confirm: ':username definitiv löschen?', first_name: 'Vorname', last_name: 'Nachname', all_letters: 'Alle', name_conflict_short: 'Doppelter Name',
      },
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(UserListPage);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const row = (username: string) => Array.from(el.querySelectorAll<HTMLElement>('[data-user]')).find((r) => r.querySelector('[data-username]')?.textContent?.trim() === username)!;
    // Row actions are icon buttons; they are found by their aria-label.
    const buttonIn = (root: ParentNode, label: string) => root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`) ?? undefined;
    const click = async (b: HTMLElement) => {
      b.click();
      await fixture.whenStable();
    };
    const search = async (text: string) => {
      const input = el.querySelector<HTMLInputElement>('[data-user-search]')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    return { el, row, buttonIn, click, search };
  }

  it('lists users with username, display name and an admin badge only for admins; links to add and edit', async () => {
    const { el, row } = await render();

    expect(api.get).toHaveBeenCalledWith('/users', expect.anything());
    expect(el.querySelector('h1')?.textContent).toContain('Benutzer');
    expect(el.querySelectorAll('[data-user]')).toHaveLength(2);
    expect(row('anna').textContent).toContain('Vor Name1');
    expect(row('anna').querySelector('[data-admin-badge]')?.textContent).toContain('Administrator');
    expect(row('bert').querySelector('[data-admin-badge]')).toBeNull();
    const hrefs = Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/users/new');
    expect(hrefs).toContain('/users/2/edit');
    // the name is the link; no pencil/trash icons in the rows any more
    expect(row('bert').querySelector('a[href="/users/2/edit"]')?.textContent?.trim()).toBe('Vor Name2');
    expect(row('bert').querySelector('button')).toBeNull();
  });

  it('offers the CSV export of all users as a download link', async () => {
    const { el } = await render();

    const link = el.querySelector<HTMLAnchorElement>('[data-export-users]')!;
    expect(link.getAttribute('href')).toBe('/api/users/export');
    expect(link.hasAttribute('download')).toBe(true);
  });

  it('filters by display name or username; shows a message when nothing matches', async () => {
    const { el, search } = await render();

    await search('name2');
    expect(Array.from(el.querySelectorAll('[data-username]')).map((u) => u.textContent?.trim())).toEqual(['bert']);
    await search('ANNA');
    expect(Array.from(el.querySelectorAll('[data-username]')).map((u) => u.textContent?.trim())).toEqual(['anna']);
    await search('zzz');
    expect(el.querySelectorAll('[data-user]')).toHaveLength(0);
    expect(el.textContent).toContain('Keine Benutzer gefunden.');
    await search('');
    expect(el.querySelectorAll('[data-user]')).toHaveLength(2);
  });

  it('role toggles live on the edit page, not as look-alike icons in the list; badges stay', async () => {
    const { row, buttonIn } = await render();

    expect(buttonIn(row('bert'), 'Admin-Rechte geben')).toBeUndefined();
    expect(buttonIn(row('bert'), 'Darf Kommentare lesen')).toBeUndefined();
    expect(row('anna').querySelector('[data-admin-badge]')).not.toBeNull();
  });

  it('a row click opens the user; A–Z by last name filters the list', async () => {
    api.get.mockResolvedValue([user(1, 'anna', { lastName: 'Becker' }), user(2, 'bert', { lastName: 'Meier' }), user(3, 'carl', { lastName: 'Müller' })]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { el, row, click } = await render();

    row('bert').click();
    expect(navigate).toHaveBeenCalledWith(['/users', 2, 'edit']);

    expect(Array.from(el.querySelectorAll('[data-letter]')).map((b) => b.textContent?.trim())).toEqual(['Alle', 'B', 'M']);
    await click(el.querySelector<HTMLElement>('[data-letter="M"]')!);
    expect(Array.from(el.querySelectorAll('[data-username]')).map((u) => u.textContent?.trim())).toEqual(['bert', 'carl']);
    await click(el.querySelector<HTMLElement>('[data-letter="all"]')!);
    expect(el.querySelectorAll('[data-user]')).toHaveLength(3);
  });

  it('shows the username only when it differs from the display name', async () => {
    api.get.mockResolvedValue([user(1, 'anna'), user(2, 'Vor Name2')]);
    const { el } = await render();

    expect(Array.from(el.querySelectorAll('[data-username]')).map((u) => u.textContent?.trim())).toEqual(['anna']);
  });

  it('marks name conflicts; shows phone and priority only in the Amigos flavour', async () => {
    api.get.mockResolvedValue([user(1, 'anna', { nameConflict: true, phone: '+34 600', priority: 1000 }), user(2, 'bert')]);
    const elfaro = await render();
    expect(elfaro.row('anna').querySelector('[data-name-conflict]')).not.toBeNull();
    expect(elfaro.row('bert').querySelector('[data-name-conflict]')).toBeNull();
    expect(elfaro.el.querySelector('[data-phone]')).toBeNull();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideTestFlavor(), { provide: ApiClient, useValue: api }, { provide: ConfirmService, useValue: confirm }, { provide: Notify, useValue: notify }] });
    setTestFlavor(amigosFlavor);
    const amigos = await render();
    expect(amigos.row('anna').querySelector('[data-phone]')?.getAttribute('href')).toBe('tel:+34 600');
    expect(amigos.row('anna').querySelector('[data-priority]')?.textContent).toContain('1000');
  });
});
