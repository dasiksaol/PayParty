import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { InviteService } from './invite.service';
import { environment } from '../../environments/environment';

describe('InviteService', () => {
  let service: InviteService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/invites`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(InviteService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('list() sends GET /invites', () => {
    let count = -1;
    service.list().subscribe((list) => (count = list.length));
    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush([{ partyId: 'p1', partyName: 'Trip', memberName: 'Sean', ownerName: 'Cole' }]);
    expect(count).toBe(1);
  });

  it('accept() sends POST /invites/:partyId/accept', () => {
    service.accept('p1').subscribe();
    const req = http.expectOne(`${url}/p1/accept`);
    expect(req.request.method).toBe('POST');
    req.flush({ partyId: 'p1', partyName: 'Trip' });
  });

  it('requestToJoin() sends POST /invites/code/:code/request', () => {
    service.requestToJoin('abc123').subscribe();
    const req = http.expectOne(`${url}/code/abc123/request`);
    expect(req.request.method).toBe('POST');
    req.flush({ partyName: 'Trip' });
  });
});
