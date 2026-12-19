import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SettingsPage } from './settings';

describe('SettingsPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SettingsPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('blocks mismatched new passwords', () => {
    const fixture = TestBed.createComponent(SettingsPage);
    const http = TestBed.inject(HttpTestingController);
    const page = fixture.componentInstance;
    page.form.setValue({ currentPassword: 'old-pass-1', newPassword: 'new-pass-1', confirm: 'new-pass-2' });
    page.changePassword();
    http.expectNone(() => true);
    expect(page.submitHint()).toContain('highlighted');
  });

  it('changes the password and keeps the new token', () => {
    const fixture = TestBed.createComponent(SettingsPage);
    const http = TestBed.inject(HttpTestingController);
    const page = fixture.componentInstance;
    page.form.setValue({ currentPassword: 'old-pass-1', newPassword: 'new-pass-1', confirm: 'new-pass-1' });
    page.changePassword();
    const req = http.expectOne((r) => r.url.endsWith('/profile/password') && r.method === 'POST');
    expect(req.request.body).toEqual({ currentPassword: 'old-pass-1', newPassword: 'new-pass-1' });
    req.flush({ token: 'new-token', user: { id: '1', name: 'Cole', email: 'c@x.com' } });
    expect(localStorage.getItem('payparty_token')).toBe('new-token');
    expect(page.notice()).toContain('changed');
  });
});
