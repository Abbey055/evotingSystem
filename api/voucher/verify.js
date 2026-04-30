const {
  activeVotingSessionMessage,
  alreadyVotedMessage,
  assertVotingOpenForStudents,
  assertValidStudentCredentials,
  assertValidVoucherCode,
  assertVotingServerEnv,
  clearVoterSessionCookie,
  createSessionId,
  createVoterSessionCookie,
  fetchStudentVoteState,
  getAccessStatusCode,
  lookupVoucherByCode,
  markAllStudentVouchersAsUsed,
  markStudentIdentityAsVoted,
  normalizeEmail,
  normalizeRegNumber,
  normalizeVoucher,
  readJsonBody,
  verifyVoucherSession,
  logInternalVotingError,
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
    const body = await readJsonBody(req);
    const email = normalizeEmail(body?.email);
    const regNumber = normalizeRegNumber(body?.regNumber);
    const voucherCode = normalizeVoucher(body?.voucherCode);

    assertVotingOpenForStudents();
    assertValidStudentCredentials(email, regNumber);
    assertValidVoucherCode(voucherCode);

    const voteState = await fetchStudentVoteState(env.supabaseUrl, env.serviceRoleKey, email, regNumber);

    if (!voteState.student) {
      return writeJson(
        res,
        getAccessStatusCode(voteState.accessStatus),
        { error: voteState.accessMessage },
        { 'Set-Cookie': clearVoterSessionCookie() }
      );
    }

    if (voteState.hasVoted || voteState.voteCount > 0) {
      await Promise.allSettled([
        markStudentIdentityAsVoted(env.supabaseUrl, env.serviceRoleKey, email, regNumber),
        markAllStudentVouchersAsUsed(env.supabaseUrl, env.serviceRoleKey, email),
      ]);

      return writeJson(
        res,
        409,
        { error: alreadyVotedMessage },
        { 'Set-Cookie': clearVoterSessionCookie() }
      );
    }

    const sessionId = createSessionId();
    const verificationStatus = await verifyVoucherSession(
      env.supabaseUrl,
      env.serviceRoleKey,
      email,
      regNumber,
      voucherCode,
      sessionId
    );

    if (verificationStatus !== 'VERIFIED') {
      if (verificationStatus === 'ALREADY_VOTED') {
        await Promise.allSettled([
          markStudentIdentityAsVoted(env.supabaseUrl, env.serviceRoleKey, email, regNumber),
          markAllStudentVouchersAsUsed(env.supabaseUrl, env.serviceRoleKey, email),
        ]);

        return writeJson(
          res,
          409,
          { error: alreadyVotedMessage },
          { 'Set-Cookie': clearVoterSessionCookie() }
        );
      }

      if (verificationStatus === 'ACTIVE_SESSION') {
        return writeJson(res, 409, {
          error: activeVotingSessionMessage,
        });
      }

      const existingVoucher = await lookupVoucherByCode(env.supabaseUrl, env.serviceRoleKey, voucherCode);

      if (existingVoucher) {
        if (existingVoucher.is_used) {
          const refreshedVoteState = await fetchStudentVoteState(
            env.supabaseUrl,
            env.serviceRoleKey,
            email,
            regNumber
          );

          if (refreshedVoteState.hasVoted || refreshedVoteState.voteCount > 0) {
            await Promise.allSettled([
              markStudentIdentityAsVoted(env.supabaseUrl, env.serviceRoleKey, email, regNumber),
              markAllStudentVouchersAsUsed(env.supabaseUrl, env.serviceRoleKey, email),
            ]);

            return writeJson(
              res,
              409,
              { error: alreadyVotedMessage },
              { 'Set-Cookie': clearVoterSessionCookie() }
            );
          }

          return writeJson(res, 409, {
            error:
              'This voucher code has already been used. Please request a new voucher if you have not voted yet.',
          });
        }

        if (String(existingVoucher.email || '').toLowerCase() !== email) {
          return writeJson(res, 403, {
            error: `This voucher was issued to ${existingVoucher.email}. Please login with that email or request a new voucher.`,
          });
        }
      }

      return writeJson(res, 403, {
        error: 'That voucher code is not valid for this session. Please use the latest voucher request that reaches your email inbox.',
      });
    }

    return writeJson(
      res,
        200,
        {
          success: true,
        },
      {
        'Set-Cookie': createVoterSessionCookie(email, regNumber, sessionId),
      }
    );
  } catch (error) {
    logInternalVotingError('voucher-verify', error);
    return writeJson(
      res,
      error?.statusCode || 500,
      {
        error: toSafeVotingErrorMessage(
          error,
          'We could not verify your voucher right now. Please try again in a moment.'
        ),
      },
      error?.statusCode >= 500 ? { 'Set-Cookie': clearVoterSessionCookie() } : {}
    );
  }
};
