const crypto = require('node:crypto');

const SESSION_COOKIE = 'mesa_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12;
const cleanEnvValue = (value = '') => String(value).replace(/[\r\n]+$/g, '');

const getEnv = () => ({
  adminEmail: cleanEnvValue(process.env.ADMIN_EMAIL || ''),
  adminPassword: cleanEnvValue(process.env.ADMIN_PASSWORD || ''),
  sessionSecret: cleanEnvValue(process.env.ADMIN_SESSION_SECRET || ''),
});

const hasAuthConfig = () => {
  const { adminEmail, adminPassword, sessionSecret } = getEnv();
  return Boolean(adminEmail && adminPassword && sessionSecret);
};

const normalizeEmail = (value = '') => String(value).trim().toLowerCase();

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

const sign = (payload) => {
  const { sessionSecret } = getEnv();
  return base64UrlEncode(
    crypto.createHmac('sha256', sessionSecret).update(payload).digest()
  );
};

const safeEqual = (left, right) => {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
};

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

const buildSessionToken = (email) => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload = JSON.stringify({
    email: normalizeEmail(email),
    iat: nowSeconds,
    exp: nowSeconds + SESSION_TTL_SECONDS,
  });
  const encodedPayload = base64UrlEncode(payload);
  const signature = sign(encodedPayload);

  return `${encodedPayload}.${signature}`;
};

const verifySessionToken = (token) => {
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

    if (!payload?.email || !payload?.exp || payload.exp < nowSeconds) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
};

const getSessionFromRequest = (req) => {
  const cookies = parseCookies(req.headers.cookie || '');
  return verifySessionToken(cookies[SESSION_COOKIE]);
};

const buildCookie = (token, maxAgeSeconds) =>
  [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
  ].join('; ');

const createSessionCookie = (email) => buildCookie(buildSessionToken(email), SESSION_TTL_SECONDS);
const clearSessionCookie = () => buildCookie('', 0);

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

  return JSON.parse(raw);
};

const validateAdminCredentials = (email, password) => {
  const { adminEmail, adminPassword } = getEnv();
  return (
    safeEqual(normalizeEmail(email), normalizeEmail(adminEmail)) &&
    safeEqual(String(password), String(adminPassword))
  );
};

module.exports = {
  clearSessionCookie,
  createSessionCookie,
  getEnv,
  getSessionFromRequest,
  hasAuthConfig,
  normalizeEmail,
  readJsonBody,
  safeEqual,
  validateAdminCredentials,
  writeJson,
};
