const BROWSER_GUARD_PREFIX = 'mesa-browser-guard:';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const regNumberPattern = /^[A-Z0-9/-]{5,32}$/;
const voucherPattern = /^[A-Z0-9]{6}$/;

export const voucherRequestGuard = {
  windowMs: 10 * 60 * 1000,
  maxAttempts: 5,
  blockMs: 3 * 60 * 1000,
  blockedMessage:
    'Too many new voucher requests from this browser. Please wait 3 minutes before trying again.',
};

export const voucherVerificationGuard = {
  windowMs: 10 * 60 * 1000,
  maxAttempts: 8,
  blockMs: 15 * 60 * 1000,
  blockedMessage:
    'Too many voucher verification attempts from this browser. Please wait 15 minutes before trying again.',
};

export const normalizeStudentEmailInput = (value = '') => value.trim().toLowerCase();

export const normalizeRegNumberInput = (value = '') =>
  value
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');

export const normalizeVoucherInput = (value = '') =>
  value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

export const buildRateLimitIdentity = (parts = []) =>
  parts
    .map((part) => String(part || '').trim().toLowerCase())
    .filter(Boolean)
    .join('|');

export const assertValidStudentCredentials = ({ email, regNumber }) => {
  if (!emailPattern.test(normalizeStudentEmailInput(email))) {
    throw new Error('Enter a valid email address.');
  }

  if (!regNumberPattern.test(normalizeRegNumberInput(regNumber))) {
    throw new Error('Enter a valid registration number.');
  }
};

export const assertValidVoucherCode = (voucherCode) => {
  if (!voucherPattern.test(normalizeVoucherInput(voucherCode))) {
    throw new Error('Please enter a valid 6-character voucher code.');
  }
};

const getGuardStorage = () => {
  if (typeof window === 'undefined') {
    return null;
  }

  return window.localStorage;
};

const pruneAttempts = (attempts, windowMs, now) =>
  (Array.isArray(attempts) ? attempts : []).filter(
    (timestamp) => Number.isFinite(timestamp) && now - timestamp < windowMs
  );

const readBucket = (storageKey) => {
  const storage = getGuardStorage();

  if (!storage) {
    return { attempts: [], blockedUntil: 0 };
  }

  try {
    const raw = storage.getItem(storageKey);

    if (!raw) {
      return { attempts: [], blockedUntil: 0 };
    }

    const parsed = JSON.parse(raw);
    return {
      attempts: Array.isArray(parsed?.attempts) ? parsed.attempts : [],
      blockedUntil: Number(parsed?.blockedUntil) || 0,
    };
  } catch {
    return { attempts: [], blockedUntil: 0 };
  }
};

const writeBucket = (storageKey, bucket) => {
  const storage = getGuardStorage();

  if (!storage) {
    return;
  }

  storage.setItem(storageKey, JSON.stringify(bucket));
};

const clearBucket = (storageKey) => {
  const storage = getGuardStorage();

  if (!storage) {
    return;
  }

  storage.removeItem(storageKey);
};

const formatWaitTime = (durationMs) => {
  const totalSeconds = Math.max(1, Math.ceil(durationMs / 1000));

  if (totalSeconds < 60) {
    return `${totalSeconds} second${totalSeconds === 1 ? '' : 's'}`;
  }

  const totalMinutes = Math.ceil(totalSeconds / 60);
  return `${totalMinutes} minute${totalMinutes === 1 ? '' : 's'}`;
};

export const takeRateLimitSlot = (scope, identifier, options) => {
  const normalizedIdentifier = String(identifier || '').trim().toLowerCase();

  if (!normalizedIdentifier) {
    return;
  }

  const { windowMs, maxAttempts, blockMs, blockedMessage } = options;
  const storageKey = `${BROWSER_GUARD_PREFIX}${scope}:${normalizedIdentifier}`;
  const now = Date.now();
  const bucket = readBucket(storageKey);
  const attempts = pruneAttempts(bucket.attempts, windowMs, now);

  if (bucket.blockedUntil && bucket.blockedUntil > now) {
    const waitTime = formatWaitTime(bucket.blockedUntil - now);
    throw new Error(`${blockedMessage} Try again in ${waitTime}.`);
  }

  if (attempts.length >= maxAttempts) {
    const blockedUntil = now + blockMs;
    writeBucket(storageKey, {
      attempts,
      blockedUntil,
    });

    throw new Error(`${blockedMessage} Try again in ${formatWaitTime(blockMs)}.`);
  }

  writeBucket(storageKey, {
    attempts: [...attempts, now],
    blockedUntil: 0,
  });
};

export const clearRateLimit = (scope, identifier) => {
  const normalizedIdentifier = String(identifier || '').trim().toLowerCase();

  if (!normalizedIdentifier) {
    return;
  }

  clearBucket(`${BROWSER_GUARD_PREFIX}${scope}:${normalizedIdentifier}`);
};
