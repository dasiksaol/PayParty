// These tests call the real Express app in memory (no server, no port).
// None of them reach MongoDB, so they run without a database connection.
process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const app = require('../src/app');

describe('API', () => {
  test('GET /api/v1/health returns 200 { status: "ok" }', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  test('an unknown route returns 404 JSON', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });

  test('parties need a login: no token gives 401', async () => {
    const res = await request(app).get('/api/v1/parties');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('You must be signed in');
  });

  test('a fake or expired token gives 401', async () => {
    const res = await request(app)
      .get('/api/v1/parties')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Your session is invalid or has expired');
  });

  test('receipts and payments are protected too', async () => {
    const receipts = await request(app).get('/api/v1/parties/123/receipts');
    const balances = await request(app).get('/api/v1/parties/123/balances');
    expect(receipts.status).toBe(401);
    expect(balances.status).toBe(401);
  });

  test('broken JSON in the body gives 400', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "cole@example.com",'); // cut off half way
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Request body is not valid JSON');
  });

  test('invites need a login too', async () => {
    expect((await request(app).get('/api/v1/invites')).status).toBe(401);
    expect((await request(app).get('/api/v1/invites/code/abc')).status).toBe(401);
    expect((await request(app).post('/api/v1/parties/x/invite-link')).status).toBe(401);
  });

  test('forgot password needs an email (400)', async () => {
    const res = await request(app).post('/api/v1/auth/forgot-password').send({});
    expect(res.status).toBe(400);
  });

  test('reset password rejects a missing token or short password (400)', async () => {
    let res = await request(app).post('/api/v1/auth/reset-password').send({ password: 'longenough' });
    expect(res.status).toBe(400);
    res = await request(app).post('/api/v1/auth/reset-password').send({ token: 'abc', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/at least 8/);
  });
});

test('profile needs a login (401)', async () => {
  const request = require('supertest');
  const app = require('../src/app');
  const res = await request(app).get('/api/v1/profile');
  expect(res.status).toBe(401);
});
