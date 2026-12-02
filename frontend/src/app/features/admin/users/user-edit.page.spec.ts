import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiClient } from '../../../core/api/api-client';
import { AdminUserDto } from '../../../core/api/generated';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Notify } from '../../../core/feedback/notify';
import { provideTestFlavor } from '../../../core/flavor/testing';
import { I18n } from '../../../core/i18n/i18n';
import { UserEditPage } from './user-edit.page';

function user(over: Partial<AdminUserDto> = {}): AdminUserDto {
  return { id: 2, username: 'bert', firstName: 'Vor', lastName: 'Name2', displayName: 'Vor Name2', male: true, isAdmin: false, commentReader: false, rfeg: null, memberNumber: null, phone: null, handicap: null, priority: null, nameConflict: false, ...over };
}

describe('UserEditPage permissions', () => {
  let api: Record<'get' | 'put' | 'post' | 'delete', ReturnType<typeof vi.fn>>;
  let confirm: { ask: ReturnType<typeof vi.fn> };
  let notify: { success: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = { get: vi.fn().mockResolvedValue(user()), put: vi.fn(), post: vi.fn(), delete: vi.fn() };
    confirm = { ask: vi.fn().mockResolvedValue(true) };
    notify = { success: vi.fn(), info: vi.fn() };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideTestFlavor(), { provide: ApiClient, useValue: api }, { provide: ConfirmService, useValue: confirm }, { provide: Notify, useValue: notify }],
    });
    TestBed.inject(I18n).use('de', {
      users: {
        edit: 'Bearbeiten', admin: 'Administrator', permissions: 'Berechtigungen',
        has_admin_rights: 'Hat Admin-Rechte.', no_admin_rights: 'Keine Admin-Rechte.',
        give_admin_rights: 'Admin-Rechte geben', remove_admin_rights: 'Admin-Rechte entziehen',
        give_admin_rights_confirm: ':username Admin rechte geben?', remove_admin_rights_confirm: ':username Admin rechte entnehmen?',
        comment_reader: 'Kommentare lesen', give_comment_reader: 'Darf Kommentare lesen', remove_comment_reader: 'Kommentare lesen entziehen',
        give_comment_reader_confirm: ':username darf Kommentare lesen?', remove_comment_reader_confirm: ':username Kommentare entziehen?',
        delete_confirm: ':username definitiv löschen?', delete: 'Löschen',
        has_comment_reader: 'Darf alle Kommentare lesen.', no_comment_reader: 'Nur eigener Kommentar.', comment_reader_admin: 'Admins lesen immer.',
      },
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(UserEditPage);
    fixture.componentRef.setInput('id', '2');
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const role = (name: string) => el.querySelector<HTMLElement>(`[data-permissions] [data-role="${name}"]`)!;
    const button = (text: string) =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('[data-permissions] button')).find((b) => b.textContent?.trim() === text);
    const click = async (text: string) => {
      button(text)!.click();
      await fixture.whenStable();
    };
    return { el, role, button, click };
  }

  it('spells out the current roles and offers labelled buttons', async () => {
    const { el, role, button } = await render();

    expect(el.querySelector('[data-permissions] h2')?.textContent).toContain('Berechtigungen');
    expect(role('admin').textContent).toContain('Keine Admin-Rechte.');
    expect(role('comment-reader').textContent).toContain('Nur eigener Kommentar.');
    expect(button('Admin-Rechte geben')).toBeDefined();
    expect(button('Darf Kommentare lesen')).toBeDefined();
  });

  it('grants and revokes admin rights after confirming', async () => {
    const { role, click } = await render();

    api.put.mockResolvedValue(user({ isAdmin: true }));
    await click('Admin-Rechte geben');
    expect(confirm.ask).toHaveBeenCalledWith('bert Admin rechte geben?');
    expect(api.put).toHaveBeenCalledWith('/users/2/admin', undefined, undefined);
    expect(notify.success).toHaveBeenCalledWith('users.admin_update_success');
    expect(role('admin').textContent).toContain('Hat Admin-Rechte.');
    // admins read comments anyway: no comment-reader button
    expect(role('comment-reader').textContent).toContain('Admins lesen immer.');
    expect(role('comment-reader').querySelector('button')).toBeNull();

    api.delete.mockResolvedValue(user());
    await click('Admin-Rechte entziehen');
    expect(confirm.ask).toHaveBeenCalledWith('bert Admin rechte entnehmen?');
    expect(api.delete).toHaveBeenCalledWith('/users/2/admin', undefined);
    expect(role('admin').textContent).toContain('Keine Admin-Rechte.');
  });

  it('grants and revokes "Kommentare lesen"', async () => {
    const { role, click } = await render();

    api.put.mockResolvedValue(user({ commentReader: true }));
    await click('Darf Kommentare lesen');
    expect(confirm.ask).toHaveBeenCalledWith('Vor Name2 darf Kommentare lesen?');
    expect(api.put).toHaveBeenCalledWith('/users/2/comment-reader', undefined, undefined);
    expect(notify.success).toHaveBeenCalledWith('users.comment_reader_update_success');
    expect(role('comment-reader').textContent).toContain('Darf alle Kommentare lesen.');

    api.delete.mockResolvedValue(user());
    await click('Kommentare lesen entziehen');
    expect(api.delete).toHaveBeenCalledWith('/users/2/comment-reader', undefined);
    expect(role('comment-reader').textContent).toContain('Nur eigener Kommentar.');
  });

  it('does nothing when the confirmation is cancelled', async () => {
    confirm.ask.mockResolvedValue(false);
    const { click } = await render();

    await click('Admin-Rechte geben');
    await click('Darf Kommentare lesen');

    expect(api.put).not.toHaveBeenCalled();
    expect(notify.success).not.toHaveBeenCalled();
  });

  it('deleting lives at the end of the edit page: danger confirmation, delete, back to the list', async () => {
    api.delete.mockResolvedValue(undefined);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const { el } = await render();
    const remove = el.querySelector<HTMLButtonElement>('[data-danger-zone] button')!;

    remove.click();
    await new Promise((r) => setTimeout(r));
    expect(confirm.ask).toHaveBeenCalledWith('bert definitiv löschen?', { danger: true });
    expect(api.delete).toHaveBeenCalledWith('/users/2', undefined);
    expect(notify.success).toHaveBeenCalledWith('users.delete_success');
    expect(navigate).toHaveBeenCalledWith('/users');
  });

  it('cancelling the delete confirmation deletes nothing', async () => {
    confirm.ask.mockResolvedValue(false);
    const { el } = await render();

    el.querySelector<HTMLButtonElement>('[data-danger-zone] button')!.click();
    await new Promise((r) => setTimeout(r));
    expect(api.delete).not.toHaveBeenCalled();
  });
});
