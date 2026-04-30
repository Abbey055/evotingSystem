const {
  alreadyVotedMessage,
  assertValidStudentCredentials,
  assertVotingOpenForVoucherRequests,
  assertVotingServerEnv,
  fetchStudentVoteState,
  findReusableVoucher,
  generateVoucher,
  getAccessStatusCode,
  markAllStudentVouchersAsUsed,
  markStudentIdentityAsVoted,
  normalizeEmail,
  normalizeRegNumber,
  readJsonBody,
  sendVoucherEmail,
  logInternalVotingError,
  toSafeVotingErrorMessage,
  writeJson,
} = require('../_lib/voting');

const inflightVoucherRequests = new Map();
const getVoucherStateKey = (email = '') => String(email || '').trim().toLowerCase();

const runSharedVoucherRequest = (email, task) => {
  const key = getVoucherStateKey(email);
  const activeTask = inflightVoucherRequests.get(key);

  if (activeTask) {
    return activeTask;
  }

  const nextTask = Promise.resolve()
    .then(task)
    .finally(() => {
      inflightVoucherRequests.delete(key);
    });

  inflightVoucherRequests.set(key, nextTask);
  return nextTask;
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return writeJson(res, 405, { error: 'Method not allowed.' });
  }

  const contentType = String(req.headers['content-type'] || '').toLowerCase();

  if (!contentType.includes('application/json')) {
    return writeJson(res, 415, { error: 'Content-Type must be application/json.' });
  }

  try {
    const env = assertVotingServerEnv({ requireEmailDelivery: true });
    const body = await readJsonBody(req);
    const email = normalizeEmail(body?.email);
    const regNumber = normalizeRegNumber(body?.regNumber);

    assertValidStudentCredentials(email, regNumber);
    assertVotingOpenForVoucherRequests();

    const result = await runSharedVoucherRequest(email, async () => {
      const voteState = await fetchStudentVoteState(
        env.supabaseUrl,
        env.serviceRoleKey,
        email,
        regNumber
      );

      if (!voteState.student) {
        return {
          statusCode: getAccessStatusCode(voteState.accessStatus),
          body: {
            error: voteState.accessMessage,
          },
        };
      }

      if (voteState.hasVoted || voteState.voteCount > 0) {
        await Promise.allSettled([
          markStudentIdentityAsVoted(env.supabaseUrl, env.serviceRoleKey, email, regNumber),
          markAllStudentVouchersAsUsed(env.supabaseUrl, env.serviceRoleKey, email),
        ]);

        return {
          statusCode: 409,
          body: {
            error: alreadyVotedMessage,
          },
        };
      }

      const reusableVoucher = await findReusableVoucher(env.supabaseUrl, env.serviceRoleKey, email);
      const reusableVoucherCode = String(reusableVoucher?.voucher_code || '').trim();
      const voucherCode =
        reusableVoucherCode || (await generateVoucher(env.supabaseUrl, env.serviceRoleKey, email));

      if (typeof voucherCode !== 'string' || !voucherCode.trim()) {
        return {
          statusCode: 500,
          body: {
            error: 'We could not issue a voucher code right now. Please try again shortly.',
          },
        };
      }

      await sendVoucherEmail(env, email, voucherCode);

      return {
        statusCode: 200,
        body: {
          success: true,
          message: `Your voucher request for ${email} was accepted. Check your inbox, spam, or promotions for the latest 6-character voucher code. Delivery can take a little time during busy periods, and only the latest code will work.`,
        },
      };
    });

    return writeJson(res, result.statusCode, result.body);
  } catch (error) {
    logInternalVotingError('voucher-send', error);
    return writeJson(res, error?.statusCode || 500, {
      error: toSafeVotingErrorMessage(
        error,
        'We could not send your voucher right now. Please try again in a moment.'
      ),
    });
  }
};
