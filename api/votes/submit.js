const {
  assertVotingOpenForStudents,
  assertVotingServerEnv,
  clearVoterSessionCookie,
  getVoterSessionFromRequest,
  inactiveVotingSessionMessage,
  logInternalVotingError,
  normalizeEmail,
  normalizeRegNumber,
  readJsonBody,
  submitBallot,
  toSafeVotingErrorMessage,
  writeJson,
} = require('../_lib/voting');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return writeJson(res, 405, { error: 'Method not allowed.' });
  }

  const contentType = String(req.headers['content-type'] || '').toLowerCase();

  if (!contentType.includes('application/json')) {
    return writeJson(res, 415, { error: 'Content-Type must be application/json.' });
  }

  try {
    const env = assertVotingServerEnv({ requireSessionSecret: true });
    assertVotingOpenForStudents();
    const session = getVoterSessionFromRequest(req);

    if (!session?.email || !session?.regNumber || !session?.sessionId) {
      return writeJson(
        res,
        401,
        {
          error: inactiveVotingSessionMessage,
        },
        {
          'Set-Cookie': clearVoterSessionCookie(),
        }
      );
    }

    const body = await readJsonBody(req);
    const email = normalizeEmail(body?.email);
    const regNumber = normalizeRegNumber(body?.regNumber);

    if (
      (email && email !== session.email) ||
      (regNumber && regNumber !== session.regNumber)
    ) {
      return writeJson(
        res,
        403,
        {
          error: 'This ballot does not match the verified student session. Please request a new voucher and try again.',
        },
        {
          'Set-Cookie': clearVoterSessionCookie(),
        }
      );
    }

    const submissionMeta = await submitBallot(
      env.supabaseUrl,
      env.serviceRoleKey,
      session.email,
      session.regNumber,
      session.sessionId,
      body?.votesByPosition
    );

    return writeJson(
      res,
      200,
      submissionMeta,
      {
        'Set-Cookie': clearVoterSessionCookie(),
      }
    );
  } catch (error) {
    logInternalVotingError('votes-submit', error);
    return writeJson(
      res,
      error?.statusCode || 500,
      {
        error: toSafeVotingErrorMessage(
          error,
          'We could not submit your ballot right now. Please try again in a moment.'
        ),
      },
      error?.statusCode === 401 || error?.statusCode === 409 || error?.statusCode >= 500
        ? { 'Set-Cookie': clearVoterSessionCookie() }
        : {}
    );
  }
};
