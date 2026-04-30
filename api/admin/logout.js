const {
  clearSessionCookie,
  writeJson,
} = require('../_lib/adminAuth');

module.exports = (req, res) => {
  if (req.method !== 'POST') {
    return writeJson(res, 405, { error: 'Method not allowed.' });
  }

  return writeJson(
    res,
    200,
    { success: true },
    {
      'Set-Cookie': clearSessionCookie(),
    }
  );
};
