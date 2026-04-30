const {
  getEnv,
  getSessionFromRequest,
  hasAuthConfig,
  writeJson,
} = require('../_lib/adminAuth');

module.exports = (req, res) => {
  if (req.method !== 'GET') {
    return writeJson(res, 405, { error: 'Method not allowed.' });
  }

  if (!hasAuthConfig()) {
    return writeJson(res, 503, {
      error: 'Admin authentication is not configured on the server yet.',
      configured: false,
    });
  }

  const session = getSessionFromRequest(req);
  const { adminEmail } = getEnv();

  if (!session || session.email !== adminEmail.toLowerCase()) {
    return writeJson(res, 401, { authenticated: false, configured: true });
  }

  return writeJson(res, 200, {
    authenticated: true,
    configured: true,
    email: session.email,
  });
};
