const {
  getEnv,
  getSessionFromRequest,
  hasAuthConfig,
  readJsonBody,
  writeJson,
} = require('../_lib/adminAuth');
const {
  assertValidStudentCredentials,
  assertVotingServerEnv,
  fetchStudentVoteState,
  findLatestUnusedVoucher,
  normalizeEmail,
  normalizeRegNumber,
} = require('../_lib/voting');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return writeJson(res, 405, { error: 'Method not allowed.' });
  }

  if (!hasAuthConfig()) {
    return writeJson(res, 503, {
      error: 'Admin authentication is not configured on the server yet.',
    });
  }

  const session = getSessionFromRequest(req);
  const { adminEmail } = getEnv();

  if (!session || session.email !== adminEmail.toLowerCase()) {
    return writeJson(res, 401, { error: 'Admin authentication is required.' });
  }

  const contentType = String(req.headers['content-type'] || '').toLowerCase();

  if (!contentType.includes('application/json')) {
    return writeJson(res, 415, { error: 'Content-Type must be application/json.' });
  }

  try {
    const env = assertVotingServerEnv();
    const body = await readJsonBody(req);
    const email = normalizeEmail(body?.email);
    const regNumber = normalizeRegNumber(body?.regNumber);

    assertValidStudentCredentials(email, regNumber);

    const voteState = await fetchStudentVoteState(env.supabaseUrl, env.serviceRoleKey, email, regNumber);

    if (!voteState.student) {
      return writeJson(res, 404, {
        error: voteState.accessMessage,
      });
    }

    if (voteState.hasVoted || voteState.voteCount > 0) {
      return writeJson(res, 200, {
        success: true,
        student: {
          email,
          regNumber,
          fullName: voteState.student.full_name || '',
        },
        hasVoted: true,
        voteCount: voteState.voteCount,
        voucher: null,
        message: 'This student has already voted. No voucher should be issued.',
      });
    }

    const currentVoucher = await findLatestUnusedVoucher(env.supabaseUrl, env.serviceRoleKey, email);

    return writeJson(res, 200, {
      success: true,
      student: {
        email,
        regNumber,
        fullName: voteState.student.full_name || '',
      },
      hasVoted: voteState.hasVoted,
      voteCount: voteState.voteCount,
      voucher: currentVoucher?.voucher_code
        ? {
            code: String(currentVoucher.voucher_code).trim().toUpperCase(),
            createdAt: currentVoucher.created_at || '',
          }
        : null,
      message: currentVoucher?.voucher_code
        ? 'Current valid voucher loaded for admin support.'
        : 'No active unused voucher is currently recorded for this student.',
    });
  } catch (error) {
    return writeJson(res, error?.statusCode || 500, {
      error:
        error?.message ||
        'We could not inspect the student voucher right now. Please try again in a moment.',
    });
  }
};
