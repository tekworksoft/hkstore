const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'outlook.co': 'outlook.com',
  'iclod.com': 'icloud.com',
  'icloud.co': 'icloud.com',
};

const DISPOSABLE = new Set([
  'mailinator.com', 'tempmail.com', 'temp-mail.org', '10minutemail.com', 'guerrillamail.com', 'yopmail.com',
  'trashmail.com', 'sharklasers.com', 'getnada.com', 'dispostable.com', 'throwawaymail.com', 'maildrop.cc',
  'fakeinbox.com', 'mailnesia.com', 'tempinbox.com', 'emailondeck.com', 'mintemail.com', 'moakt.com',
]);

const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890', '11111111', '00000000', 'qwerty123',
  'qwertyuiop', 'abc12345', 'abcd1234', 'iloveyou', 'admin123', 'letmein1', 'welcome1', 'welcome123', 'pakistan',
  'pakistan1', 'pakistan123', 'pakistan786', '786786786', 'allah786', 'karachi123', 'lahore123', 'islamabad1', 'asdf1234',
]);

export function normaliseEmail(value: string) {
  return value.trim().toLowerCase();
}

export function checkEmail(raw: string): { error?: string; suggestion?: string } {
  const value = normaliseEmail(raw);
  if (!value) return { error: 'Enter your email address.' };
  if (value.length > 254) return { error: 'This email address is too long.' };
  if (!EMAIL.test(value) || value.includes('..') || value.startsWith('.')) return { error: 'Enter a valid email, like name@gmail.com.' };
  const [local, domain] = value.split('@');
  if (local.length > 64) return { error: 'The part before @ is too long.' };
  if (DISPOSABLE.has(domain)) return { error: 'Please use a permanent email address. Temporary inboxes cannot receive order updates.' };
  const fix = DOMAIN_TYPOS[domain];
  if (fix) return { suggestion: `${local}@${fix}` };
  return {};
}

export interface PasswordRule {
  id: string;
  label: string;
  ok: boolean;
}

export function passwordRules(password: string, email = ''): PasswordRule[] {
  const local = normaliseEmail(email).split('@')[0] ?? '';
  const lower = password.toLowerCase();
  return [
    { id: 'length', label: '8 to 72 characters', ok: password.length >= 8 && password.length <= 72 },
    { id: 'letter', label: 'At least one letter', ok: /\p{L}/u.test(password) },
    { id: 'number', label: 'At least one number', ok: /\d/.test(password) },
    { id: 'common', label: 'Not a common or easy password', ok: password.length > 0 && !COMMON_PASSWORDS.has(lower) && !/^(.)\1+$/.test(password) },
    { id: 'email', label: 'Does not contain your email name', ok: password.length > 0 && !(local.length >= 4 && lower.includes(local)) },
  ];
}

export function passwordStrength(password: string, email = '') {
  if (!password) return { score: 0, label: '' };
  const rules = passwordRules(password, email);
  if (!rules.every((r) => r.ok)) return { score: 1, label: 'Too weak' };
  let score = 2;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password) && /[^\p{L}\d]/u.test(password)) score++;
  return { score, label: ['', 'Too weak', 'Okay', 'Good', 'Strong'][score] };
}

export function checkPassword(password: string, email = '') {
  if (!password) return 'Choose a password.';
  const failed = passwordRules(password, email).find((r) => !r.ok);
  return failed ? `Password needs: ${failed.label.toLowerCase()}.` : undefined;
}

export function checkName(raw: string) {
  const value = raw.trim().replace(/\s+/g, ' ');
  if (!value) return 'Enter your name.';
  if (value.length < 2) return 'Your name is too short.';
  if (value.length > 60) return 'Keep your name under 60 characters.';
  if (!/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u.test(value)) return 'Use letters only, for example Ayesha Khan.';
  if ((value.match(/\p{L}/gu) ?? []).length < 2) return 'Your name is too short.';
  return undefined;
}

export function friendlyAuthError(message: string) {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'That email and password do not match. Check for typos, or reset your password.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Please wait a minute and try again.';
  if (m.includes('network') || m.includes('failed to fetch')) return 'We could not reach the server. Check your internet connection and try again.';
  if (m.includes('weak') || m.includes('password should')) return 'Please choose a stronger password.';
  if (m.includes('signups not allowed')) return 'New accounts are not open right now.';
  return message;
}
