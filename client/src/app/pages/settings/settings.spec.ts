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

  it('lets a Google-only account set a first password without the current one', () => {
    const fixture = TestBed.createComponent(SettingsPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/profile') && r.method === 'GET').flush({
      id: '1', name: 'Cole', email: 'c@x.com', payNote: '', payLinks: [], payQrs: [], hasPassword: false,
    });
    const page = fixture.componentInstance;
    expect(page.hasPassword()).toBe(false);
    page.form.patchValue({ newPassword: 'new-pass-1', confirm: 'new-pass-1' });
    page.changePassword();
    const req = http.expectOne((r) => r.url.endsWith('/profile/password'));
    expect(req.request.body.newPassword).toBe('new-pass-1');
  });
});
