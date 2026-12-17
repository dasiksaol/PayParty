import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ResetPassword } from './reset-password';

@Component({ template: '' })
class Blank {}

function setup(token: string | null) {
  TestBed.configureTestingModule({
    imports: [ResetPassword],
    providers: [
      provideRouter([{ path: 'parties', component: Blank }]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(token ? { token } : {}) } },
      },
    ],
  });
  const fixture = TestBed.createComponent(ResetPassword);
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController) };
}

describe('ResetPassword', () => {
  afterEach(() => localStorage.clear());

  it('shows an error when the link has no token', () => {
    const { fixture } = setup(null);
    expect(fixture.nativeElement.textContent).toContain('missing its code');
  });

  it('blocks submit when the passwords do not match', () => {
    const { fixture, http } = setup('abc');
    fixture.componentInstance.form.setValue({ password: 'password1', confirm: 'password2' });
    fixture.componentInstance.submit();
    http.expectNone(() => true);
  });

  it('sends the token and new password, then saves the session', () => {
    const { fixture, http } = setup('abc');
    fixture.componentInstance.form.setValue({ password: 'password1', confirm: 'password1' });
    fixture.componentInstance.submit();

    const req = http.expectOne((r) => r.url.endsWith('/auth/reset-password'));
    expect(req.request.body).toEqual({ token: 'abc', password: 'password1' });
    req.flush({ token: 'jwt', user: { id: '1', name: 'Cole', email: 'a@b.com' } });

    expect(localStorage.getItem('payparty_token')).toBe('jwt');
    http.verify();
  });
});
