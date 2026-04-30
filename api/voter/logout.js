const {
  assertVotingServerEnv,
  clearVoterSessionCookie,
  getVoterSessionFromRequest,
  logInternalVotingError,
  releaseVotingSession,
  toSafeVotingErrorMessage,
  writeJson,
} = require('../_lib/voting');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return writeJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    const env = assertVotingServerEnv({ requireSessionSecret: true });
    const session = getVoterSessionFromRequest(req);

    if (session?.email) {
      await releaseVotingSession(
        env.supabaseUrl,
        env.serviceRoleKey,
        session.email,
        session.sessionId || ''
      );
    }

    return writeJson(
      res,
      200,
      {
        success: true,
      },
      {
        'Set-Cookie': clearVoterSessionCookie(),
      }
    );
  } catch (error) {
    logInternalVotingError('voter-logout', error);
    return writeJson(
      res,
      error?.statusCode || 500,
      {
        error: toSafeVotingErrorMessage(
          error,
          'We could not clear the current voting session right now. Please try again in a moment.'
        ),
      },
      {
        'Set-Cookie': clearVoterSessionCookie(),
      }
    );
  }
};
