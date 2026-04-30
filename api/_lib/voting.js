const crypto = require('node:crypto');

const VOTER_SESSION_COOKIE = 'mesa_voter_session';
const authorizedFacultyName = 'school of education';
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const regNumberPattern = /^[A-Z0-9/-]{5,32}$/;
const voucherPattern = /^[A-Z0-9]{6}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const alreadyVotedMessage = 'You have already submitted a ballot with this student record.';
const activeVotingSessionMessage =
  'Another verified voting session is already active for this student on a different device. Finish that session first, or wait for it to expire before requesting a new voucher.';
const inactiveVotingSessionMessage =
  'This voting session is no longer active. Please request a new voucher and try again.';
const missingDatabaseObjectPattern =
  /could not find the function|could not find the table|schema cache|pgrst\d+|function .* does not exist|relation .* does not exist|column .* does not exist/i;
const technicalErrorPattern =
  /row-level security|new row violates|permission denied|duplicate key|postgres|postgrest|supabase|syntaxerror|typeerror|nullreference|unexpected server error|internal server error|stack trace|sql state|jwt/i;
const voterSessionTtlSeconds = Math.max(
  5 * 60,
  Number.parseInt(process.env.VOTER_SESSION_TTL_SECONDS || '1800', 10) || 1800
);
const voucherReuseWindowMs = Math.max(
  60 * 1000,
  (Number.parseInt(process.env.VOUCHER_REUSE_WINDOW_SECONDS || '900', 10) || 900) * 1000
);
const voucherEmailRetryAttempts = Math.max(
  1,
  Math.min(3, Number.parseInt(process.env.VOUCHER_EMAIL_RETRY_ATTEMPTS || '2', 10) || 2)
);
const voucherEmailRetryBaseDelayMs = Math.max(
  500,
  Number.parseInt(process.env.VOUCHER_EMAIL_RETRY_BASE_DELAY_MS || '1500', 10) || 1500
);
const voucherEmailMinIntervalMs = Math.max(
  0,
  Number.parseInt(process.env.VOUCHER_EMAIL_MIN_INTERVAL_MS || '250', 10) || 250
);

const cleanEnvValue = (value = '') => String(value).replace(/[\r\n]+$/g, '').trim();
const sleep = (delayMs) => new Promise((resolve) => setTimeout(resolve, delayMs));
const votingEndAt = cleanEnvValue(process.env.VOTING_END_AT || '2026-04-28T17:40:00+03:00');
const votingEndAtMs = Date.parse(votingEndAt);
const votingClosedMessage =
  'Student voting closed at 5:40 PM EAT on April 28, 2026. The student voting portal is no longer available. The admin portal remains open for monitoring and results.';
let voucherEmailQueue = Promise.resolve();
let lastVoucherEmailRequestAt = 0;

const queueVoucherEmailRequest = async (task) => {
  const runTask = async () => {
    const waitMs = Math.max(0, lastVoucherEmailRequestAt + voucherEmailMinIntervalMs - Date.now());

    if (waitMs > 0) {
      await sleep(waitMs);
    }

    try {
      return await task();
    } finally {
      lastVoucherEmailRequestAt = Date.now();
    }
  };

  const queuedTask = voucherEmailQueue.then(runTask, runTask);
  voucherEmailQueue = queuedTask.catch(() => undefined);
  return queuedTask;
};

const getEnv = () => ({
  supabaseUrl: cleanEnvValue(process.env.SUPABASE_URL || process.env.REACT_APP_SUPABASE_URL || ''),
  serviceRoleKey: cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY || ''),
  resendApiKey: cleanEnvValue(process.env.RESEND_API_KEY || ''),
  senderEmail: cleanEnvValue(process.env.VOUCHER_FROM_EMAIL || ''),
  replyToEmail: cleanEnvValue(process.env.VOUCHER_REPLY_TO_EMAIL || ''),
  appName: cleanEnvValue(process.env.VOUCHER_APP_NAME || 'MESA Voting Portal'),
  voterSessionSecret: cleanEnvValue(
    process.env.VOTER_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET || ''
  ),
});

const buildHttpError = (message, statusCode, extra = {}) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.isPublic = extra.isPublic !== false;
  Object.assign(error, extra);
  return error;
};

const writeJson = (res, statusCode, body, headers = {}) => {
  res.statusCode = statusCode;
  Object.entries({
    'Cache-Control': 'no-store, max-age=0',
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  }).forEach(([key, value]) => {
    res.setHeader(key, value);
  });
  res.end(JSON.stringify(body));
};

const readJsonBody = async (req) => {
  const chunks = [];

  for await (const chunk of req) {
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString('utf8');

  if (!raw) {
    return {};
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw buildHttpError('Request body must be valid JSON.', 400);
  }
};

const normalizeErrorText = (message = '') => String(message || '').trim();

const isTechnicalErrorMessage = (message) => technicalErrorPattern.test(normalizeErrorText(message));
const isMissingDatabaseObjectMessage = (message) =>
  missingDatabaseObjectPattern.test(normalizeErrorText(message));

const toSafeVotingErrorMessage = (
  error,
  fallbackMessage = 'We could not complete your request right now. Please try again in a moment.'
) => {
  const message = normalizeErrorText(error?.message);

  if (!message) {
    return fallbackMessage;
  }

  if (/failed to fetch|load failed|networkerror/i.test(message)) {
    return 'We could not reach the voting server right now. Please try again in a moment.';
  }

  if (error?.isPublic && !isTechnicalErrorMessage(message) && message.length <= 220) {
    return message;
  }

  return fallbackMessage;
};

const logInternalVotingError = (scope, error) => {
  const message = normalizeErrorText(error?.message);

  if (error?.isPublic && !isTechnicalErrorMessage(message) && (error?.statusCode || 500) < 500) {
    return;
  }

  console.error(`[${scope}]`, {
    message: message || 'Unknown error',
    statusCode: error?.statusCode || 500,
    providerMessage: error?.providerMessage || '',
    stack: error?.stack,
  });
};

const normalizeEmail = (value = '') => String(value).trim().toLowerCase();
const normalizeRegNumber = (value = '') =>
  String(value)
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
const normalizeVoucher = (value = '') =>
  String(value)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

const escapeHtml = (value = '') =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const parseCookies = (headerValue = '') =>
  headerValue.split(';').reduce((cookies, pair) => {
    const [key, ...valueParts] = pair.trim().split('=');

    if (!key) {
      return cookies;
    }

    return {
      ...cookies,
      [key]: decodeURIComponent(valueParts.join('=')),
    };
  }, {});

const base64UrlEncode = (value) =>
  Buffer.from(value)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

const base64UrlDecode = (value) => {
  const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(`${normalized}${padding}`, 'base64').toString('utf8');
};

const safeEqual = (left, right) => {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
};

const sign = (payload) => {
  const { voterSessionSecret } = getEnv();
  return base64UrlEncode(
    crypto.createHmac('sha256', voterSessionSecret).update(payload).digest()
  );
};

const buildCookie = (token, maxAgeSeconds) =>
  [
    `${VOTER_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    ...(process.env.NODE_ENV === 'development' ? [] : ['Secure']),
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
  ].join('; ');

const createSessionId = () => crypto.randomUUID();

const createVoterSessionCookie = (email, regNumber, sessionId) => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({
    email: normalizeEmail(email),
    regNumber: normalizeRegNumber(regNumber),
    sessionId: String(sessionId || '').trim(),
    iat: nowSeconds,
    exp: nowSeconds + voterSessionTtlSeconds,
  });
  const encodedPayload = base64UrlEncode(payload);
  const signature = sign(encodedPayload);

  return buildCookie(`${encodedPayload}.${signature}`, voterSessionTtlSeconds);
};

const clearVoterSessionCookie = () => buildCookie('', 0);

const getVoterSessionFromRequest = (req) => {
  const token = parseCookies(req.headers.cookie || '')[VOTER_SESSION_COOKIE];

  if (!token || !token.includes('.')) {
    return null;
  }

  const [encodedPayload, signature] = token.split('.');

  if (!encodedPayload || !signature || !safeEqual(sign(encodedPayload), signature)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(encodedPayload));
    const nowSeconds = Math.floor(Date.now() / 1000);

    if (
      !payload?.email ||
      !payload?.regNumber ||
      !payload?.sessionId ||
      !uuidPattern.test(payload.sessionId) ||
      !payload?.exp ||
      payload.exp < nowSeconds
    ) {
      return null;
    }

    return {
      email: normalizeEmail(payload.email),
      regNumber: normalizeRegNumber(payload.regNumber),
      sessionId: String(payload.sessionId).trim(),
    };
  } catch {
    return null;
  }
};

const assertValidStudentCredentials = (email, regNumber) => {
  if (!email || !regNumber) {
    throw buildHttpError('Email and registration number are required.', 400);
  }

  if (!emailPattern.test(email) || !regNumberPattern.test(regNumber)) {
    throw buildHttpError('Enter a valid email and registration number.', 400);
  }
};

const assertValidVoucherCode = (voucherCode) => {
  if (!voucherPattern.test(voucherCode)) {
    throw buildHttpError('Please enter a valid 6-character voucher code.', 400);
  }
};

const assertVotingOpenForStudents = () => {
  if (Number.isFinite(votingEndAtMs) && Date.now() >= votingEndAtMs) {
    throw buildHttpError(votingClosedMessage, 403);
  }
};

const assertVotingOpenForVoucherRequests = () => {
  assertVotingOpenForStudents();
};

const assertVotingServerEnv = ({ requireEmailDelivery = false, requireSessionSecret = false } = {}) => {
  const env = getEnv();

  if (!env.supabaseUrl || !env.serviceRoleKey) {
    throw buildHttpError(
      'The voting service is temporarily unavailable. Please contact the election administrator.',
      500
    );
  }

  if (requireEmailDelivery && (!env.resendApiKey || !env.senderEmail)) {
    throw buildHttpError(
      'Voucher email delivery is not available right now. Please contact the election administrator.',
      503
    );
  }

  if (requireSessionSecret && !env.voterSessionSecret) {
    throw buildHttpError(
      'The voting session service is temporarily unavailable. Please contact the election administrator.',
      500
    );
  }

  return env;
};

const getSupabaseHeaders = (serviceRoleKey, includeJson = false, extraHeaders = {}) => ({
  apikey: serviceRoleKey,
  Authorization: `Bearer ${serviceRoleKey}`,
  ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
  ...extraHeaders,
});

const readResponseBody = async (response) => {
  const contentType = String(response.headers.get('content-type') || '').toLowerCase();

  if (contentType.includes('application/json')) {
    return response.json().catch(() => null);
  }

  return response.text().catch(() => '');
};

const fetchSupabaseJson = async (url, options, fallbackMessage) => {
  const response = await fetch(url, options);

  if (!response.ok) {
    throw buildHttpError(fallbackMessage, 503);
  }

  return readResponseBody(response);
};

const getStudentSchoolLabel = (student) => {
  const schoolLabel = (student?.school || student?.faculty || '').trim();
  return schoolLabel || 'another school';
};

const isAuthorizedStudentRecord = (student) => {
  if (!student) {
    return false;
  }

  const normalizedSchool = (student.school || '').trim().toLowerCase();
  const normalizedFaculty = (student.faculty || '').trim().toLowerCase();

  return normalizedSchool === authorizedFacultyName || normalizedFaculty === authorizedFacultyName;
};

const getStudentAccessMessage = (accessStatus, email, student) => {
  switch (accessStatus) {
    case 'not-registered':
      return `Access denied. ${email} is not recorded in the School of Education voter register.`;
    case 'reg-mismatch':
      return `Access denied. The registration number does not match the voter register for ${email}. Please check your email and registration number and try again.`;
    case 'wrong-school':
      return `Access denied. This portal is only for students from the School of Education. Your register record is listed under ${getStudentSchoolLabel(student)}.`;
    case 'duplicate-register-records':
      return 'Access denied. We found more than one voter-register record for this email address. Please contact the election administrator.';
    default:
      return 'Access denied. Your student record could not be verified.';
  }
};

const getAccessStatusCode = (accessStatus) => {
  switch (accessStatus) {
    case 'wrong-school':
      return 403;
    case 'duplicate-register-records':
      return 409;
    case 'reg-mismatch':
    case 'not-registered':
    default:
      return 404;
  }
};

const fetchStudentVoteState = async (supabaseUrl, serviceRoleKey, email, regNumber) => {
  const studentUrl = new URL(`${supabaseUrl}/rest/v1/students`);
  studentUrl.searchParams.set('select', 'email,reg_number,has_voted,school,faculty,full_name');
  studentUrl.searchParams.set('email', `eq.${email}`);
  studentUrl.searchParams.set('limit', '2');

  const votesUrl = new URL(`${supabaseUrl}/rest/v1/votes`);
  votesUrl.searchParams.set('select', 'id');
  votesUrl.searchParams.set('student_email', `eq.${email}`);
  votesUrl.searchParams.set('limit', '1');

  const [registerRecords, voteRows] = await Promise.all([
    fetchSupabaseJson(
      studentUrl,
      { headers: getSupabaseHeaders(serviceRoleKey) },
      'We could not verify the student register right now. Please try again in a moment.'
    ),
    fetchSupabaseJson(
      votesUrl,
      { headers: getSupabaseHeaders(serviceRoleKey) },
      'We could not verify whether this student has already voted right now. Please try again in a moment.'
    ),
  ]);

  const registerList = Array.isArray(registerRecords) ? registerRecords : [];
  const studentRecord = registerList[0] || null;
  const normalizedStoredRegNumber = normalizeRegNumber(studentRecord?.reg_number || '');
  const registrationMatches =
    Boolean(studentRecord) && (!regNumber || normalizedStoredRegNumber === regNumber);

  let accessStatus = 'authorized';

  if (registerList.length > 1) {
    accessStatus = 'duplicate-register-records';
  } else if (!studentRecord) {
    accessStatus = 'not-registered';
  } else if (!registrationMatches) {
    accessStatus = 'reg-mismatch';
  } else if (!isAuthorizedStudentRecord(studentRecord)) {
    accessStatus = 'wrong-school';
  }

  return {
    student: accessStatus === 'authorized' ? studentRecord : null,
    studentRecord,
    accessStatus,
    accessMessage: getStudentAccessMessage(accessStatus, email, studentRecord),
    hasVoted: Boolean(studentRecord?.has_voted),
    voteCount: Array.isArray(voteRows) ? voteRows.length : 0,
  };
};

const fetchVotingSessionLock = async (supabaseUrl, serviceRoleKey, email) => {
  const sessionUrl = new URL(`${supabaseUrl}/rest/v1/voting_session_locks`);
  sessionUrl.searchParams.set('select', 'email,reg_number,session_id,created_at,last_seen_at,expires_at');
  sessionUrl.searchParams.set('email', `eq.${email}`);
  sessionUrl.searchParams.set('limit', '1');

  const response = await fetch(sessionUrl, {
    headers: getSupabaseHeaders(serviceRoleKey),
  });

  if (!response.ok) {
    const errorBody = await readResponseBody(response);
    const errorText =
      typeof errorBody === 'string'
        ? errorBody
        : [errorBody?.message, errorBody?.details, errorBody?.hint].filter(Boolean).join(' ');

    if (isMissingDatabaseObjectMessage(errorText)) {
      return { unsupported: true };
    }

    throw buildHttpError(
      'We could not verify the current voting session right now. Please try again in a moment.',
      503
    );
  }

  const rows = await readResponseBody(response);

  return Array.isArray(rows) ? rows[0] || null : null;
};

const isVotingSessionLockActive = (sessionLock) => {
  if (!sessionLock?.session_id || !sessionLock?.expires_at) {
    return false;
  }

  const expiresAt = Date.parse(sessionLock.expires_at);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
};

const ensureVotingSessionLockMatches = async (
  supabaseUrl,
  serviceRoleKey,
  email,
  sessionId
) => {
  const sessionLock = await fetchVotingSessionLock(supabaseUrl, serviceRoleKey, email);

  if (sessionLock?.unsupported) {
    return null;
  }

  if (!isVotingSessionLockActive(sessionLock)) {
    throw buildHttpError(inactiveVotingSessionMessage, 409);
  }

  if (String(sessionLock.session_id || '').trim() !== String(sessionId || '').trim()) {
    throw buildHttpError(activeVotingSessionMessage, 409);
  }

  return sessionLock;
};

const releaseVotingSession = async (supabaseUrl, serviceRoleKey, email, sessionId = '') => {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/release_voting_session`, {
    method: 'POST',
    headers: getSupabaseHeaders(serviceRoleKey, true),
    body: JSON.stringify({
      student_email: email,
      requested_session_id: sessionId || null,
    }),
  });

  if (!response.ok) {
    const errorBody = await readResponseBody(response);
    const errorText =
      typeof errorBody === 'string'
        ? errorBody
        : [errorBody?.message, errorBody?.details, errorBody?.hint].filter(Boolean).join(' ');

    if (isMissingDatabaseObjectMessage(errorText)) {
      return false;
    }

    throw buildHttpError(
      'The active voting session could not be cleared right now. Please contact the election administrator.',
      503
    );
  }

  return response.json();
};

const markStudentIdentityAsVoted = async (supabaseUrl, serviceRoleKey, email, regNumber = '') => {
  const studentUrl = new URL(`${supabaseUrl}/rest/v1/students`);
  studentUrl.searchParams.set('email', `eq.${email}`);

  if (regNumber) {
    studentUrl.searchParams.set('reg_number', `eq.${regNumber}`);
  }

  const response = await fetch(studentUrl, {
    method: 'PATCH',
    headers: getSupabaseHeaders(serviceRoleKey, true, {
      Prefer: 'return=minimal',
    }),
    body: JSON.stringify({ has_voted: true }),
  });

  if (!response.ok) {
    throw buildHttpError(
      'The student voting state could not be updated right now. Please contact the election administrator.',
      503
    );
  }
};

const markAllStudentVouchersAsUsed = async (supabaseUrl, serviceRoleKey, email) => {
  const voucherUrl = new URL(`${supabaseUrl}/rest/v1/vouchers`);
  voucherUrl.searchParams.set('email', `eq.${email}`);
  voucherUrl.searchParams.set('is_used', 'eq.false');

  const response = await fetch(voucherUrl, {
    method: 'PATCH',
    headers: getSupabaseHeaders(serviceRoleKey, true, {
      Prefer: 'return=minimal',
    }),
    body: JSON.stringify({ is_used: true }),
  });

  if (!response.ok) {
    throw buildHttpError(
      'The remaining student vouchers could not be updated right now. Please contact the election administrator.',
      503
    );
  }
};

const generateVoucher = async (supabaseUrl, serviceRoleKey, email) => {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/generate_voucher`, {
    method: 'POST',
    headers: getSupabaseHeaders(serviceRoleKey, true),
    body: JSON.stringify({
      student_email: email,
    }),
  });

  if (response.ok) {
    return response.json();
  }

  const errorBody = await readResponseBody(response);
  const errorText =
    typeof errorBody === 'string'
      ? errorBody
      : [errorBody?.message, errorBody?.details, errorBody?.hint].filter(Boolean).join(' ');

  if (errorText.includes('ALREADY_VOTED')) {
    throw buildHttpError(alreadyVotedMessage, 409);
  }

  if (errorText.includes('ACTIVE_SESSION')) {
    throw buildHttpError(activeVotingSessionMessage, 409);
  }

  if (errorText.includes('INVALID_STUDENT')) {
    throw buildHttpError(
      `Access denied. ${email} is not recorded in the School of Education voter register.`,
      404
    );
  }

  throw buildHttpError(
    'We could not generate a voting voucher right now. Please try again shortly.',
    503
  );
};

const consumeVoucher = async (supabaseUrl, serviceRoleKey, email, voucherCode) => {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_voucher`, {
    method: 'POST',
    headers: getSupabaseHeaders(serviceRoleKey, true),
    body: JSON.stringify({
      student_email: email,
      input_voucher: voucherCode,
    }),
  });

  if (!response.ok) {
    throw buildHttpError(
      'We could not verify your voucher right now. Please try again in a moment.',
      503
    );
  }

  return response.json();
};

const verifyVoucherSession = async (
  supabaseUrl,
  serviceRoleKey,
  email,
  regNumber,
  voucherCode,
  sessionId
) => {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/verify_voucher_session`, {
    method: 'POST',
    headers: getSupabaseHeaders(serviceRoleKey, true),
    body: JSON.stringify({
      student_email: email,
      student_reg_number: regNumber,
      input_voucher: voucherCode,
      requested_session_id: sessionId,
      session_ttl_seconds: voterSessionTtlSeconds,
    }),
  });

  if (!response.ok) {
    const errorBody = await readResponseBody(response);
    const errorText =
      typeof errorBody === 'string'
        ? errorBody
        : [errorBody?.message, errorBody?.details, errorBody?.hint].filter(Boolean).join(' ');

    if (isMissingDatabaseObjectMessage(errorText)) {
      const isValidVoucher = await consumeVoucher(supabaseUrl, serviceRoleKey, email, voucherCode);
      return isValidVoucher === true ? 'VERIFIED' : 'INVALID_VOUCHER';
    }

    throw buildHttpError(
      'We could not verify your voucher right now. Please try again in a moment.',
      503
    );
  }

  return response.json();
};

const lookupVoucherByCode = async (supabaseUrl, serviceRoleKey, voucherCode) => {
  const voucherUrl = new URL(`${supabaseUrl}/rest/v1/vouchers`);
  voucherUrl.searchParams.set('select', 'email,is_used,created_at');
  voucherUrl.searchParams.set('voucher_code', `eq.${voucherCode}`);
  voucherUrl.searchParams.set('limit', '1');

  const rows = await fetchSupabaseJson(
    voucherUrl,
    { headers: getSupabaseHeaders(serviceRoleKey) },
    'We could not inspect the voucher record right now. Please try again in a moment.'
  );

  return Array.isArray(rows) ? rows[0] || null : null;
};

const findLatestUnusedVoucher = async (supabaseUrl, serviceRoleKey, email) => {
  const voucherUrl = new URL(`${supabaseUrl}/rest/v1/vouchers`);
  voucherUrl.searchParams.set('select', 'voucher_code,created_at');
  voucherUrl.searchParams.set('email', `eq.${email}`);
  voucherUrl.searchParams.set('is_used', 'eq.false');
  voucherUrl.searchParams.set('order', 'created_at.desc');
  voucherUrl.searchParams.set('limit', '1');

  const rows = await fetchSupabaseJson(
    voucherUrl,
    { headers: getSupabaseHeaders(serviceRoleKey) },
    'We could not inspect the latest voucher right now. Please try again in a moment.'
  );

  return Array.isArray(rows) ? rows[0] || null : null;
};

const findReusableVoucher = async (supabaseUrl, serviceRoleKey, email) => {
  const voucher = await findLatestUnusedVoucher(supabaseUrl, serviceRoleKey, email);

  if (!voucher?.voucher_code) {
    return null;
  }

  const createdAtMs = Date.parse(voucher.created_at || '');

  if (!Number.isFinite(createdAtMs) || Date.now() - createdAtMs > voucherReuseWindowMs) {
    return null;
  }

  return voucher;
};

const fetchBallotPositionIds = async (supabaseUrl, serviceRoleKey) => {
  const positionsUrl = new URL(`${supabaseUrl}/rest/v1/positions`);
  positionsUrl.searchParams.set('select', 'id');

  const positions = await fetchSupabaseJson(
    positionsUrl,
    { headers: getSupabaseHeaders(serviceRoleKey) },
    'We could not verify the ballot offices right now. Please try again in a moment.'
  );

  return Array.isArray(positions) ? positions.map((position) => position.id).filter(Boolean) : [];
};

const fetchCandidatesByIds = async (supabaseUrl, serviceRoleKey, candidateIds) => {
  const candidatesUrl = new URL(`${supabaseUrl}/rest/v1/candidates`);
  candidatesUrl.searchParams.set('select', 'id,position_id');
  candidatesUrl.searchParams.set('id', `in.(${candidateIds.join(',')})`);

  const candidates = await fetchSupabaseJson(
    candidatesUrl,
    { headers: getSupabaseHeaders(serviceRoleKey) },
    'We could not verify the selected candidates right now. Please try again in a moment.'
  );

  return Array.isArray(candidates) ? candidates : [];
};

const normalizeVotesPayload = (votesByPosition) => {
  if (!votesByPosition || typeof votesByPosition !== 'object' || Array.isArray(votesByPosition)) {
    throw buildHttpError('Please review your ballot before submitting.', 400);
  }

  const entries = Object.entries(votesByPosition)
    .map(([positionId, candidateId]) => [
      String(positionId || '').trim(),
      String(candidateId || '').trim(),
    ])
    .filter(([positionId, candidateId]) => Boolean(positionId && candidateId));

  if (!entries.length) {
    throw buildHttpError('Please select at least one candidate before submitting your ballot.', 400);
  }

  for (const [positionId, candidateId] of entries) {
    if (!uuidPattern.test(positionId) || !uuidPattern.test(candidateId)) {
      throw buildHttpError('One or more vote selections are invalid. Please refresh and try again.', 400);
    }
  }

  if (new Set(entries.map(([positionId]) => positionId)).size !== entries.length) {
    throw buildHttpError('Duplicate office selections are not allowed.', 400);
  }

  return new Map(entries);
};

const validateBallotSelections = async (supabaseUrl, serviceRoleKey, normalizedVotes) => {
  const positionIds = await fetchBallotPositionIds(supabaseUrl, serviceRoleKey);

  if (!positionIds.length) {
    throw buildHttpError('The ballot is not available right now. Please contact the election administrator.', 503);
  }

  const validPositionIds = new Set(positionIds);
  const submittedPositionIds = [...normalizedVotes.keys()];

  if (submittedPositionIds.some((positionId) => !validPositionIds.has(positionId))) {
    throw buildHttpError('One or more selected offices are invalid. Please refresh and try again.', 400);
  }

  const candidateIds = [...normalizedVotes.values()];
  const candidates = await fetchCandidatesByIds(supabaseUrl, serviceRoleKey, candidateIds);

  if (candidates.length !== candidateIds.length) {
    throw buildHttpError('One or more selected candidates could not be verified. Please refresh and try again.', 400);
  }

  const candidatePositionMap = new Map(
    candidates.map((candidate) => [candidate.id, candidate.position_id])
  );

  for (const [positionId, candidateId] of normalizedVotes.entries()) {
    if (candidatePositionMap.get(candidateId) !== positionId) {
      throw buildHttpError('One or more selected candidates do not match their offices. Please review your ballot and try again.', 400);
    }
  }
};

const insertVotes = async (supabaseUrl, serviceRoleKey, payload) => {
  const response = await fetch(`${supabaseUrl}/rest/v1/votes`, {
    method: 'POST',
    headers: getSupabaseHeaders(serviceRoleKey, true, {
      Prefer: 'return=minimal',
    }),
    body: JSON.stringify(payload),
  });

  if (response.ok) {
    return;
  }

  const errorBody = await readResponseBody(response);
  const errorCode = typeof errorBody === 'object' && errorBody ? errorBody.code : '';
  const errorMessage =
    typeof errorBody === 'string'
      ? errorBody
      : [errorBody?.message, errorBody?.details, errorBody?.hint].filter(Boolean).join(' ');

  if (errorCode === '23505' || errorMessage.includes('duplicate key value')) {
    throw buildHttpError('DUPLICATE_VOTE_CONFLICT', 409);
  }

  throw buildHttpError('We could not submit your ballot right now.', 503);
};

const submitBallot = async (
  supabaseUrl,
  serviceRoleKey,
  email,
  regNumber,
  sessionId,
  votesByPosition
) => {
  const normalizedVotes = normalizeVotesPayload(votesByPosition);
  await ensureVotingSessionLockMatches(supabaseUrl, serviceRoleKey, email, sessionId);
  await validateBallotSelections(supabaseUrl, serviceRoleKey, normalizedVotes);

  const voteState = await fetchStudentVoteState(supabaseUrl, serviceRoleKey, email, regNumber);

  if (!voteState.student) {
    throw buildHttpError(
      voteState.accessMessage || 'Your student record could not be verified. Please sign in again.',
      getAccessStatusCode(voteState.accessStatus)
    );
  }

  if (voteState.hasVoted || voteState.voteCount > 0) {
    await Promise.allSettled([
      markStudentIdentityAsVoted(supabaseUrl, serviceRoleKey, email, regNumber),
      markAllStudentVouchersAsUsed(supabaseUrl, serviceRoleKey, email),
      releaseVotingSession(supabaseUrl, serviceRoleKey, email, sessionId),
    ]);

    return {
      status: 'already-voted',
      warning: '',
    };
  }

  const payload = [...normalizedVotes.entries()].map(([positionId, candidateId]) => ({
    student_email: email,
    candidate_id: candidateId,
    position_id: positionId,
  }));

  try {
    await insertVotes(supabaseUrl, serviceRoleKey, payload);
  } catch (error) {
    if (error?.message === 'DUPLICATE_VOTE_CONFLICT') {
      const postConflictState = await fetchStudentVoteState(supabaseUrl, serviceRoleKey, email, regNumber);

      if (postConflictState.hasVoted || postConflictState.voteCount > 0) {
        await Promise.allSettled([
          markStudentIdentityAsVoted(supabaseUrl, serviceRoleKey, email, regNumber),
          markAllStudentVouchersAsUsed(supabaseUrl, serviceRoleKey, email),
          releaseVotingSession(supabaseUrl, serviceRoleKey, email, sessionId),
        ]);

        return {
          status: 'already-voted',
          warning: '',
        };
      }

      throw buildHttpError(
        'Your ballot could not be submitted right now. Please contact the election administrator.',
        409
      );
    }

    throw error;
  }

  const [studentUpdate, voucherUpdate, sessionRelease] = await Promise.allSettled([
    markStudentIdentityAsVoted(supabaseUrl, serviceRoleKey, email, regNumber),
    markAllStudentVouchersAsUsed(supabaseUrl, serviceRoleKey, email),
    releaseVotingSession(supabaseUrl, serviceRoleKey, email, sessionId),
  ]);

  if (studentUpdate.status === 'rejected') {
    return {
      status: 'submitted',
      warning:
        'Your votes were recorded, but the student status could not be updated immediately. An administrator may need to review this record.',
    };
  }

  if (voucherUpdate.status === 'rejected') {
    return {
      status: 'submitted',
      warning:
        'Your votes were recorded, but the remaining vouchers for this student could not be closed immediately.',
    };
  }

  if (sessionRelease.status === 'rejected') {
    return {
      status: 'submitted',
      warning:
        'Your votes were recorded, but the active session could not be closed immediately. Please close the ballot on any other open devices.',
    };
  }

  return {
    status: 'submitted',
    warning: '',
  };
};

const sendVoucherEmail = async (env, email, voucherCode) => {
  const safeAppName = escapeHtml(env.appName);
  const emailPayload = {
    from: env.senderEmail,
    to: [email],
    subject: `${env.appName} voting voucher`,
    text: [
      `Your ${env.appName} voucher code is ${voucherCode}.`,
      '',
      'Copy and paste this code into the voucher field to continue to the ballot.',
      'This voucher can be used only once, and only the latest email sent to you remains valid.',
    ].join('\n'),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a;">
        <h2 style="margin-bottom: 12px;">${safeAppName}</h2>
        <p>Your voting voucher code is:</p>
        <div style="margin: 24px 0; padding: 16px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 0.25em; background: #eff6ff; border-radius: 14px; color: #1d4ed8;">
          ${escapeHtml(voucherCode)}
        </div>
        <p>Copy and paste this code into the voucher field to continue to the ballot.</p>
        <p>This voucher can be used only once, and only the latest email sent to you remains valid.</p>
      </div>
    `,
  };

  if (env.replyToEmail) {
    emailPayload.reply_to = env.replyToEmail;
  }

  const getRetryDelayMs = (response, attemptNumber) => {
    const retryAfter = String(response.headers.get('retry-after') || '').trim();

    if (/^\d+$/.test(retryAfter)) {
      return Math.max(500, Number.parseInt(retryAfter, 10) * 1000);
    }

    const retryAtMs = Date.parse(retryAfter);

    if (Number.isFinite(retryAtMs) && retryAtMs > Date.now()) {
      return Math.max(500, retryAtMs - Date.now());
    }

    return Math.min(5000, voucherEmailRetryBaseDelayMs * attemptNumber);
  };

  for (let attemptNumber = 1; attemptNumber <= voucherEmailRetryAttempts; attemptNumber += 1) {
    const response = await queueVoucherEmailRequest(() =>
      fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(emailPayload),
      })
    );

    if (response.ok) {
      return;
    }

    const payload = await readResponseBody(response);
    const message =
      payload?.message ||
      payload?.error?.message ||
      (typeof payload === 'string' ? payload : 'Unknown email provider error.');
    const errorType = String(
      payload?.name || payload?.type || payload?.error?.name || payload?.error?.type || ''
    )
      .trim()
      .toLowerCase();
    const normalizedProviderMessage = String(message || '').trim().toLowerCase();
    const quotaExceeded =
      errorType === 'daily_quota_exceeded' ||
      errorType === 'monthly_quota_exceeded' ||
      normalizedProviderMessage.includes('daily email quota') ||
      normalizedProviderMessage.includes('monthly email quota') ||
      normalizedProviderMessage.includes('daily quota') ||
      normalizedProviderMessage.includes('monthly quota');

    if (response.status === 429 && quotaExceeded) {
      throw buildHttpError(
        'Voucher email sending quota has been reached for now. Please contact the election administrator or try again later.',
        503,
        {
          isPublic: false,
          providerMessage: message,
        }
      );
    }

    if (response.status === 429 && attemptNumber < voucherEmailRetryAttempts) {
      await sleep(getRetryDelayMs(response, attemptNumber));
      continue;
    }

    if (response.status === 429) {
      throw buildHttpError(
        'Voucher email delivery is busy right now. Please wait a moment and try again.',
        429,
        {
          providerMessage: message,
        }
      );
    }

    throw buildHttpError(
      'We could not send your voucher email right now. Please try again in a moment. If this keeps happening, contact the election administrator.',
      503,
      {
        providerMessage: message,
      }
    );
  }
};

module.exports = {
  activeVotingSessionMessage,
  alreadyVotedMessage,
  assertVotingOpenForStudents,
  assertValidStudentCredentials,
  assertValidVoucherCode,
  assertVotingOpenForVoucherRequests,
  assertVotingServerEnv,
  clearVoterSessionCookie,
  createSessionId,
  createVoterSessionCookie,
  fetchStudentVoteState,
  generateVoucher,
  getAccessStatusCode,
  getVoterSessionFromRequest,
  findReusableVoucher,
  inactiveVotingSessionMessage,
  lookupVoucherByCode,
  findLatestUnusedVoucher,
  markAllStudentVouchersAsUsed,
  markStudentIdentityAsVoted,
  normalizeEmail,
  normalizeRegNumber,
  normalizeVoucher,
  readJsonBody,
  releaseVotingSession,
  sendVoucherEmail,
  submitBallot,
  logInternalVotingError,
  toSafeVotingErrorMessage,
  verifyVoucherSession,
  writeJson,
};
