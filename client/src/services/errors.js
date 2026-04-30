const networkErrorPattern = /failed to fetch|load failed|networkerror/i;
const technicalErrorPattern =
  /row-level security|new row violates|permission denied|duplicate key|postgres|postgrest|supabase|syntaxerror|typeerror|nullreference|unexpected server error|internal server error|stack trace|sql state|jwt/i;

const normalizeErrorText = (message = '') => String(message || '').trim();

export const sanitizePublicErrorMessage = (
  message,
  fallbackMessage = 'We could not complete your request right now. Please try again in a moment.'
) => {
  const cleanMessage = normalizeErrorText(message);

  if (!cleanMessage) {
    return fallbackMessage;
  }

  if (networkErrorPattern.test(cleanMessage)) {
    return 'We could not reach the server right now. Please try again in a moment.';
  }

  if (technicalErrorPattern.test(cleanMessage) || cleanMessage.length > 220) {
    return fallbackMessage;
  }

  return cleanMessage;
};

export const sanitizeStudentErrorMessage = (message, fallbackMessage) =>
  sanitizePublicErrorMessage(
    message,
    fallbackMessage || 'We could not complete your request right now. Please try again in a moment.'
  );

export const sanitizeAdminErrorMessage = (message, fallbackMessage) =>
  sanitizePublicErrorMessage(
    message,
    fallbackMessage || 'We could not complete the admin request right now. Please try again in a moment.'
  );
