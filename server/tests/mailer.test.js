const { sendMail } = require('../src/utils/mailer');

test('without SMTP settings, emails are printed instead of sent', async () => {
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  await sendMail({ to: 'a@test.com', subject: 'Hi', text: 'link: http://x/reset-password?token=1' });
  expect(log.mock.calls[0][0]).toContain('reset-password?token=1');
  log.mockRestore();
});

test('with BREVO_API_KEY, emails go to the Brevo API', async () => {
  process.env.BREVO_API_KEY = 'test-key';
  process.env.MAIL_FROM_EMAIL = 'sender@test.com';
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true });
  await sendMail({ to: 'a@test.com', subject: 'Hi', text: 'hello' });
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe('https://api.brevo.com/v3/smtp/email');
  expect(options.headers['api-key']).toBe('test-key');
  const body = JSON.parse(options.body);
  expect(body.sender.email).toBe('sender@test.com');
  expect(body.to).toEqual([{ email: 'a@test.com' }]);
  fetchMock.mockRestore();
  delete process.env.BREVO_API_KEY;
  delete process.env.MAIL_FROM_EMAIL;
});
