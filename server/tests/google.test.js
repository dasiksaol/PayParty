// Sign in with Google: token checks (Google's library is faked, no network)
const mockVerifyIdToken = jest.fn();
jest.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken(args) {
      return mockVerifyIdToken(args);
    }
  },
}));
const { verifyGoogleToken } = require('../src/utils/google');

describe('verifyGoogleToken', () => {
  afterEach(() => {
    delete process.env.GOOGLE_CLIENT_ID;
    mockVerifyIdToken.mockReset();
  });

  test('503 when the server has no Google client id', async () => {
    await expect(verifyGoogleToken('x')).rejects.toMatchObject({ statusCode: 503 });
  });

  test('returns the verified email, lower case', async () => {
    process.env.GOOGLE_CLIENT_ID = 'abc.apps.googleusercontent.com';
    mockVerifyIdToken.mockResolvedValue({ getPayload: () => ({ email: 'Cole@Gmail.com', email_verified: true, name: 'Cole', sub: '123' }) });
    await expect(verifyGoogleToken('good')).resolves.toEqual({ email: 'cole@gmail.com', name: 'Cole', sub: '123' });
    expect(mockVerifyIdToken).toHaveBeenCalledWith({ idToken: 'good', audience: 'abc.apps.googleusercontent.com' });
  });

  test('refuses unverified emails and bad tokens (401)', async () => {
    process.env.GOOGLE_CLIENT_ID = 'abc';
    mockVerifyIdToken.mockResolvedValueOnce({ getPayload: () => ({ email: 'a@b.com', email_verified: false }) });
    await expect(verifyGoogleToken('t')).rejects.toMatchObject({ statusCode: 401 });
    mockVerifyIdToken.mockRejectedValueOnce(new Error('bad signature'));
    await expect(verifyGoogleToken('t')).rejects.toMatchObject({ statusCode: 401 });
  });
});
