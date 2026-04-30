import { createClient } from '@supabase/supabase-js';
import {
  assertValidStudentCredentials,
  assertValidVoucherCode,
  buildRateLimitIdentity,
  clearRateLimit,
  takeRateLimitSlot,
  normalizeRegNumberInput,
  normalizeStudentEmailInput,
  normalizeVoucherInput,
  voucherVerificationGuard,
} from './security';
import { sanitizeStudentErrorMessage } from './errors';

const fallbackSupabaseAnonKey = 'sb_publishable_OfYujI6SpNBKp634lasJ3g_dpzJRF5C';
const RUNTIME_URL_KEY = 'faculty-voting-supabase-url';
const RUNTIME_ANON_KEY = 'faculty-voting-supabase-anon-key';
const votingApiBaseUrl = (process.env.REACT_APP_VOTING_API_BASE_URL || '').replace(/\/+$/g, '');
const votingApiCredentials = votingApiBaseUrl ? 'include' : 'same-origin';

if (typeof window !== 'undefined') {
  window.localStorage.removeItem(RUNTIME_URL_KEY);
  window.localStorage.removeItem(RUNTIME_ANON_KEY);
}

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL || '';
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY || fallbackSupabaseAnonKey;

export const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = hasSupabaseConfig
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

const normalizeEmail = normalizeStudentEmailInput;
const normalizeRegNumber = normalizeRegNumberInput;
const normalizeVoucher = normalizeVoucherInput;
const authorizedFacultyName = 'school of education';

const isAuthorizedStudentRecord = (student) => {
  if (!student) {
    return false;
  }

  const normalizedSchool = (student.school || '').trim().toLowerCase();
  const normalizedFaculty = (student.faculty || '').trim().toLowerCase();

  return normalizedSchool === authorizedFacultyName || normalizedFaculty === authorizedFacultyName;
};

const getStudentSchoolLabel = (student) => {
  const schoolLabel = (student?.school || student?.faculty || '').trim();
  return schoolLabel || 'another school';
};

const getStudentAccessMessage = (accessStatus, normalizedEmail, student) => {
  switch (accessStatus) {
    case 'not-registered':
      return `Access denied. ${normalizedEmail} is not recorded in the School of Education voter register.`;
    case 'reg-mismatch':
      return `Access denied. The registration number does not match the voter register for ${normalizedEmail}. Please check your email and registration number and try again.`;
    case 'wrong-school':
      return `Access denied. This portal is only for students from the School of Education. Your register record is listed under ${getStudentSchoolLabel(student)}.`;
    case 'duplicate-register-records':
      return 'Access denied. We found more than one voter-register record for this email address. Please contact the election administrator.';
    default:
      return 'Access denied. Your student record could not be verified.';
  }
};

const friendlyError = (fallbackMessage, error) => {
  if (
    error instanceof TypeError ||
    error?.message?.includes('Failed to fetch') ||
    error?.message?.includes('Load failed')
  ) {
    return new Error('We could not reach the voting server right now. Please try again in a moment.');
  }

  return new Error(sanitizeStudentErrorMessage(error?.message, fallbackMessage));
};

const getClient = () => {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured yet. Set REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY.'
    );
  }

  return supabase;
};

const getVotingApiUrl = (path) => `${votingApiBaseUrl}${path}`;

const readVotingApiResponse = async (response) => {
  const contentType = String(response.headers.get('content-type') || '').toLowerCase();

  if (contentType.includes('application/json')) {
    return response.json().catch(() => null);
  }

  return response.text().catch(() => '');
};

const postVotingApi = async (path, body, fallbackMessage) => {
  const response = await fetch(getVotingApiUrl(path), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: votingApiCredentials,
    body: JSON.stringify(body),
  });

  const payload = await readVotingApiResponse(response);

  if (!response.ok) {
    if (payload && typeof payload === 'object' && payload.error) {
      throw new Error(sanitizeStudentErrorMessage(payload.error, fallbackMessage));
    }

    throw new Error(sanitizeStudentErrorMessage('', fallbackMessage));
  }

  if (!payload || typeof payload !== 'object') {
    throw new Error(sanitizeStudentErrorMessage('', fallbackMessage));
  }

  return payload;
};

export const clearBallotSession = async () => {
  try {
    await postVotingApi(
      '/api/voter/logout',
      {},
      'We could not clear the previous voting session right now.'
    );
  } catch {
    // Ignore logout cleanup failures so a new voucher request can continue.
  }
};

const getStudentVoteState = async (client, normalizedEmail, normalizedRegNumber = '') => {
  const [studentResponse, existingVotesResponse] = await Promise.all([
    client
    .from('students')
    .select('email, reg_number, has_voted, faculty, school, full_name')
    .eq('email', normalizedEmail)
    .limit(2),
    client.from('votes').select('id', { count: 'exact', head: true }).eq('student_email', normalizedEmail),
  ]);

  if (studentResponse.error) {
    throw friendlyError('We could not verify that student right now.', studentResponse.error);
  }

  if (existingVotesResponse.error) {
    throw friendlyError('Could not verify whether this ballot was already submitted.', existingVotesResponse.error);
  }

  const registerRecords = studentResponse.data || [];
  const studentRecord = registerRecords[0] || null;
  const normalizedStoredRegNumber = normalizeRegNumber(studentRecord?.reg_number || '');
  const registrationMatches =
    Boolean(studentRecord) && (!normalizedRegNumber || normalizedStoredRegNumber === normalizedRegNumber);

  let accessStatus = 'authorized';

  if (registerRecords.length > 1) {
    accessStatus = 'duplicate-register-records';
  } else if (!studentRecord) {
    accessStatus = 'not-registered';
  } else if (!registrationMatches) {
    accessStatus = 'reg-mismatch';
  } else if (!isAuthorizedStudentRecord(studentRecord)) {
    accessStatus = 'wrong-school';
  }

  const authorizedStudent = accessStatus === 'authorized' ? studentRecord : null;

  return {
    student: authorizedStudent,
    studentRecord,
    accessStatus,
    accessMessage: getStudentAccessMessage(accessStatus, normalizedEmail, studentRecord),
    hasVoted: Boolean(studentRecord?.has_voted),
    voteCount: existingVotesResponse.count || 0,
  };
};

const markStudentIdentityAsVoted = async (client, normalizedEmail, normalizedRegNumber = '') => {
  let updateQuery = client.from('students').update({ has_voted: true }).eq('email', normalizedEmail);

  if (normalizedRegNumber) {
    updateQuery = updateQuery.eq('reg_number', normalizedRegNumber);
  }

  return updateQuery;
};

export const saveRuntimeSupabaseConfig = () => {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(RUNTIME_URL_KEY);
  window.localStorage.removeItem(RUNTIME_ANON_KEY);
};

export const getRuntimeSupabaseConfig = () => ({
  url: supabaseUrl || '',
  anonKey: supabaseAnonKey || fallbackSupabaseAnonKey,
});

export const findStudent = async ({ email, regNumber }) => {
  const client = getClient();
  const normalizedEmail = normalizeEmail(email);
  const normalizedRegNumber = normalizeRegNumber(regNumber);
  assertValidStudentCredentials({ email: normalizedEmail, regNumber: normalizedRegNumber });
  const voteState = await getStudentVoteState(client, normalizedEmail, normalizedRegNumber);

  if (!voteState.student) {
    throw new Error(voteState.accessMessage);
  }

  if (!voteState.hasVoted && voteState.voteCount > 0) {
    await markStudentIdentityAsVoted(client, normalizedEmail, normalizedRegNumber);
    return { ...voteState.student, has_voted: true };
  }

  return voteState.student;
};

export const issueVoucher = async ({ email, regNumber }) => {
  const normalizedEmail = normalizeEmail(email);
  const normalizedRegNumber = normalizeRegNumber(regNumber);

  assertValidStudentCredentials({ email: normalizedEmail, regNumber: normalizedRegNumber });

  await clearBallotSession();

  const response = await postVotingApi(
    '/api/voucher/send',
    {
      email: normalizedEmail,
      regNumber: normalizedRegNumber,
    },
    'We could not send your voucher email right now. Please try again in a moment.'
  );

  return {
    message:
      response.message ||
      `Your voucher request for ${normalizedEmail} was accepted. Check your inbox, spam, or promotions for the latest 6-character voucher code. Delivery can take a little time during busy periods, and only the latest code will work.`,
    voucherCode:
      typeof response.voucherCode === 'string' ? normalizeVoucher(response.voucherCode) : '',
  };
};

export const consumeVoucher = async (email, voucherCode, regNumber) => {
  const cleanEmail = normalizeEmail(email);
  const cleanVoucher = normalizeVoucher(voucherCode);
  const cleanRegNumber = normalizeRegNumber(regNumber);
  const verificationIdentity = buildRateLimitIdentity([cleanEmail]);

  assertValidStudentCredentials({ email: cleanEmail, regNumber: cleanRegNumber });
  assertValidVoucherCode(cleanVoucher);
  takeRateLimitSlot('voucher-verify', verificationIdentity, voucherVerificationGuard);

  const response = await postVotingApi(
    '/api/voucher/verify',
    {
      email: cleanEmail,
      regNumber: cleanRegNumber,
      voucherCode: cleanVoucher,
    },
    'We could not verify your voucher right now. Please try again in a moment.'
  );

  if (response.success === true) {
    clearRateLimit('voucher-verify', verificationIdentity);
    return true;
  }

  throw new Error('We could not verify your voucher right now. Please try again in a moment.');
};

export const getBallot = async () => {
  const client = getClient();

  const [positionsResponse, candidatesResponse] = await Promise.all([
    client.from('positions').select('id, name, display_order').order('display_order', { ascending: true }),
    client.from('candidates').select('id, name, bio, image_url, position_id').order('name', { ascending: true }),
  ]);

  if (positionsResponse.error) {
    throw friendlyError('We could not load the ballot offices right now.', positionsResponse.error);
  }

  if (candidatesResponse.error) {
    throw friendlyError('We could not load the candidate profiles right now.', candidatesResponse.error);
  }

  const candidatesByPosition = (candidatesResponse.data || []).reduce((grouped, candidate) => {
    const positionCandidates = grouped[candidate.position_id] || [];
    return { ...grouped, [candidate.position_id]: [...positionCandidates, candidate] };
  }, {});

  return {
    positions: positionsResponse.data || [],
    candidatesByPosition,
  };
};

export const submitVotes = async (email, regNumber, votesByPosition) => {
  const normalizedEmail = normalizeEmail(email);
  const normalizedRegNumber = normalizeRegNumber(regNumber);
  assertValidStudentCredentials({ email: normalizedEmail, regNumber: normalizedRegNumber });

  const response = await postVotingApi(
    '/api/votes/submit',
    {
      email: normalizedEmail,
      regNumber: normalizedRegNumber,
      votesByPosition,
    },
    'We could not submit your ballot right now.'
  );

  return {
    status: response.status || 'submitted',
    warning: response.warning || '',
  };
};
