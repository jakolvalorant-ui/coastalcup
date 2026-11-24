export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function escapeLikePattern(value) {
  return value.replace(/[\\%_*]/g, '\\$&');
}
