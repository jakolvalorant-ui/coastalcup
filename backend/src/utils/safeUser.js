export function safeUser(user) {
  if (!user) return user;
  const sensitiveFields = new Set([
    'password',
    'password_hash',
    'reset_token',
    'reset_token_expires',
    'remember_token',
  ]);
  return Object.fromEntries(Object.entries(user).filter(([field]) => !sensitiveFields.has(field)));
}
