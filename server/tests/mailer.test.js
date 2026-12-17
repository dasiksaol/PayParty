const { sendMail } = require('../src/utils/mailer');

test('without SMTP settings, emails are printed instead of sent', async () => {
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  await sendMail({ to: 'a@test.com', subject: 'Hi', text: 'link: http://x/reset-password?token=1' });
  expect(log.mock.calls[0][0]).toContain('reset-password?token=1');
  log.mockRestore();
});
