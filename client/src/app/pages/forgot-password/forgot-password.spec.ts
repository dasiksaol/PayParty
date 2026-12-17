import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ForgotPassword } from './forgot-password';

describe('ForgotPassword', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPassword],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('does not send when the email is invalid', () => {
    const fixture = TestBed.createComponent(ForgotPassword);
    const http = TestBed.inject(HttpTestingController);
    fixture.componentInstance.form.setValue({ email: 'nope' });
    fixture.componentInstance.submit();
    http.expectNone(() => true);
  });

  it('shows the server message after sending', () => {
    const fixture = TestBed.createComponent(ForgotPassword);
    const http = TestBed.inject(HttpTestingController);
    fixture.componentInstance.form.setValue({ email: 'a@b.com' });
    fixture.componentInstance.submit();

    const req = http.expectOne((r) => r.url.endsWith('/auth/forgot-password'));
    expect(req.request.body).toEqual({ email: 'a@b.com' });
    req.flush({ message: 'If an account uses that email, we sent a link.' });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('we sent a link');
    http.verify();
  });
});
