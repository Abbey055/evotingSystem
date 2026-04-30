const {
  createSessionCookie,
  hasAuthConfig,
  readJsonBody,
  validateAdminCredentials,
  writeJson,
} = require('../_lib/adminAuth');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return writeJson(res, 405, { error: 'Method not allowed.' });
  }

  if (!hasAuthConfig()) {
    return writeJson(res, 503, {
      error: 'Admin authentication is not configured on the server yet.',
    });
  }

  const contentType = String(req.headers['content-type'] || '').toLowerCase();

  if (!contentType.includes('application/json')) {
    return writeJson(res, 415, { error: 'Content-Type must be application/json.' });
  }

  try {
    const body = await readJsonBody(req);
    const email = body?.email || '';
    const password = body?.password || '';

    if (!email || !password) {
      return writeJson(res, 400, { error: 'Admin email and password are required.' });
    }

    if (!validateAdminCredentials(email, password)) {
      return writeJson(res, 401, { error: 'Invalid admin email or password.' });
    }

    return writeJson(
      res,
      200,
      { success: true },
      {
        'Set-Cookie': createSessionCookie(email),
      }
    );
  } catch {
    return writeJson(res, 400, { error: 'Invalid JSON payload.' });
  }
};
