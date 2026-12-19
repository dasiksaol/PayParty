import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ProfilePage } from './profile';

describe('ProfilePage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('loads the profile and saves name, note and links', () => {
    const fixture = TestBed.createComponent(ProfilePage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/profile') && r.method === 'GET').flush({
      id: '1', name: 'Cole', email: 'c@x.com', payNote: '', payLinks: [{ label: 'PayPal', url: 'https://paypal.me/c' }], payQrs: [],
    });
    fixture.detectChanges();
    const page = fixture.componentInstance;
    expect(page.links.length).toBe(1);

    page.form.controls.name.setValue('Cole O');
    page.save();
    const req = http.expectOne((r) => r.url.endsWith('/profile') && r.method === 'PATCH');
    expect(req.request.body.name).toBe('Cole O');
    expect(req.request.body.payLinks).toEqual([{ label: 'PayPal', url: 'https://paypal.me/c' }]);
    http.verify();
  });

  it('blocks links that are not web addresses', () => {
    const fixture = TestBed.createComponent(ProfilePage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(() => true).flush({ id: '1', name: 'Cole', email: 'c@x.com', payNote: '', payLinks: [], payQrs: [] });
    const page = fixture.componentInstance;
    page.addLink();
    page.links.at(0).setValue({ label: 'Bad', url: 'javascript:alert(1)' });
    page.save();
    http.expectNone(() => true);
    expect(page.submitHint()).toContain('highlighted');
  });

  it('needs a name before uploading a QR code', async () => {
    const fixture = TestBed.createComponent(ProfilePage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(() => true).flush({ id: '1', name: 'Cole', email: 'c@x.com', payNote: '', payLinks: [], payQrs: [] });
    const page = fixture.componentInstance;
    const file = new File(['x'], 'qr.png', { type: 'image/png' });
    const input = { files: [file], value: 'qr.png' } as unknown as HTMLInputElement;
    await page.pickQr({ target: input } as unknown as Event);
    expect(page.qrError()).toContain('name');
    http.expectNone(() => true);
  });

  it('removes one QR code by id', () => {
    const fixture = TestBed.createComponent(ProfilePage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const qrs = [{ id: 'a', label: 'ABA', image: 'data:image/png;base64,x' }, { id: 'b', label: 'Wing', image: 'data:image/png;base64,x' }];
    http.expectOne(() => true).flush({ id: '1', name: 'Cole', email: 'c@x.com', payNote: '', payLinks: [], payQrs: qrs });
    const page = fixture.componentInstance;
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    page.removeQr(qrs[1]);
    const req = http.expectOne((r) => r.url.endsWith('/profile/qrs/b') && r.method === 'DELETE');
    req.flush({ id: '1', name: 'Cole', email: 'c@x.com', payNote: '', payLinks: [], payQrs: [qrs[0]] });
    expect(page.qrs().length).toBe(1);
  });
});
