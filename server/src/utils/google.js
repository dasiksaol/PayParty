const AppError = require('./AppError');

let client = null;

// Check the token the "Sign in with Google" button gave the browser.
// Google signs it; we make sure it was made for OUR app and the email is verified.
async function verifyGoogleToken(idToken) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new AppError("Google sign-in isn't set up on this server yet", 503);
  if (!client) {
    // Loaded only when Google sign-in is turned on, so the package is optional until then
    const { OAuth2Client } = require('google-auth-library');
    client = new OAuth2Client(clientId);
  }

  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken, audience: clientId });
    payload = ticket.getPayload();
  } catch {
    throw new AppError('Google sign-in failed. Try again.', 401);
  }
  if (!payload?.email || !payload.email_verified) {
    throw new AppError('Your Google email is not verified', 401);
  }
  return { email: payload.email.toLowerCase(), name: payload.name || '', sub: payload.sub };
}

module.exports = { verifyGoogleToken };
