import { sanitizeAdminErrorMessage } from './errors';

const parseResponse = async (response) => {
  const contentType = response.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    return response.json();
  }

  return {};
};

const adminRequest = async (path, options = {}) => {
  const response = await fetch(path, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const payload = await parseResponse(response);

  if (!response.ok) {
    throw new Error(
      sanitizeAdminErrorMessage(payload?.error, 'We could not complete the admin request right now.')
    );
  }

  return payload;
};

export const getAdminSession = async () => {
  try {
    return await adminRequest('/api/admin/session', {
      method: 'GET',
      headers: {},
    });
  } catch (error) {
    if (error.message === 'Admin request failed.') {
      throw error;
    }

    throw error;
  }
};

export const loginAdmin = async ({ email, password }) =>
  adminRequest('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

export const logoutAdmin = async () =>
  adminRequest('/api/admin/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  });

export const lookupAdminVoucher = async ({ email, regNumber }) =>
  adminRequest('/api/admin/voucher-support', {
    method: 'POST',
    body: JSON.stringify({ email, regNumber }),
  });
