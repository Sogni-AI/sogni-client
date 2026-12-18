/**
 * Passwords of accounts that sign in with a stored password (accounts that made their first
 * password change). The server never receives such a password: the device sends a one-way value
 * of it, and checks every new password against the rules below before anything is sent.
 */

/** The numbers a device makes a password's one-way value with, as the API hands them out. */
export interface PasswordKdf {
  algorithm: 'pbkdf2-sha256';
  iterations: number;
  salt: string;
}

/** The shortest and the longest new password, in characters (Unicode code points). */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

const MIN_KDF_ITERATIONS = 600000;
/** Rounds past this would hold the device for too long: such numbers are refused, not run. */
const MAX_KDF_ITERATIONS = 2000000;
const LEAKED_PASSWORDS_RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const LEAK_CHECK_TIMEOUT_MS = 10000;

/**
 * A rule a new password breaks:
 * - `length`: fewer than 12 or more than 128 characters.
 * - `username`: it contains the account's username (case ignored).
 * - `leaked`: it appears in the public Have I Been Pwned list of leaked passwords.
 * - `old-password`: it is the account's password from before its first password change.
 */
export type PasswordRule = 'length' | 'username' | 'leaked' | 'old-password';

const RULE_MESSAGES: Record<PasswordRule, string> = {
  length: `Use ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`,
  username: 'Choose a password that does not contain your username.',
  leaked: 'This password has appeared in a data leak. Choose a different one.',
  'old-password': 'Choose a password different from your old Sogni password.'
};

/** A new password was refused on this device. `rule` names the rule; the message says it plainly. */
export class PasswordRuleError extends Error {
  readonly name = 'PasswordRuleError';

  constructor(public readonly rule: PasswordRule) {
    super(RULE_MESSAGES[rule]);
  }
}

/**
 * Every stored password is kept in Unicode NFC form, so the same password typed on any device
 * gives the same value. An old Sogni password is never normalized: its wallet comes from the bytes
 * as typed (`getWallet`).
 */
function storedForm(password: string): string {
  return password.normalize('NFC');
}

function utf8(text: string): BufferSource {
  return new TextEncoder().encode(text) as BufferSource;
}

function hex(buffer: ArrayBuffer): string {
  let out = '';
  new Uint8Array(buffer).forEach((byte) => {
    out += (byte + 256).toString(16).slice(1);
  });
  return out;
}

function subtle(): SubtleCrypto {
  const api = globalThis.crypto?.subtle;
  if (!api) {
    throw new Error('Passwords need the Web Crypto API (a secure browser context, or Node.js 22+)');
  }
  return api;
}

/**
 * The one-way value a stored-password account sends in place of its password: PBKDF2-HMAC-SHA256
 * over the UTF-8 bytes of the password in NFC form, with the UTF-8 bytes of `kdf.salt` and
 * `kdf.iterations` rounds, 32 bytes as 64 lower-case hex characters. Runs in the runtime's Web
 * Crypto, so the rounds do not block the page. Refuses numbers weaker than the API hands out, and
 * more than 2,000,000 rounds.
 */
export async function makePasswordProof(password: string, kdf: PasswordKdf): Promise<string> {
  if (
    !kdf ||
    kdf.algorithm !== 'pbkdf2-sha256' ||
    !Number.isSafeInteger(kdf.iterations) ||
    kdf.iterations < MIN_KDF_ITERATIONS ||
    kdf.iterations > MAX_KDF_ITERATIONS ||
    typeof kdf.salt !== 'string' ||
    !kdf.salt
  ) {
    throw new Error('The password settings from the server are not supported. Update the app.');
  }
  const key = await subtle().importKey('raw', utf8(storedForm(password)), 'PBKDF2', false, [
    'deriveBits'
  ]);
  const bits = await subtle().deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: utf8(kdf.salt), iterations: kdf.iterations },
    key,
    256
  );
  return hex(bits);
}

/**
 * The rules a new password breaks that need only the password and the username: `length`, then
 * `username`. Empty when it passes both. Meant for checks while the person types; the full check
 * is `sogni.account.checkNewPassword()`.
 */
export function newPasswordProblems(password: string, username: string): ('length' | 'username')[] {
  const stored = storedForm(password);
  const length = Array.from(stored).length;
  const problems: ('length' | 'username')[] = [];
  if (length < PASSWORD_MIN_LENGTH || length > PASSWORD_MAX_LENGTH) problems.push('length');
  if (username && stored.toLowerCase().indexOf(username.toLowerCase()) !== -1) {
    problems.push('username');
  }
  return problems;
}

/** The most spellings of a new password the old-password check makes a wallet for: each takes a moment on the device. */
const MAX_SPELLINGS = 32;

/**
 * The spellings a keyboard may have typed `password` in, for the old-password check, whose old wallet came from the bytes
 * as typed: as given, all composed (NFC), all decomposed (NFD), and, while there are at most 32 of them, every mix of
 * composed and decomposed accented characters (a password typed partly on one keyboard, partly on another).
 */
export function typedSpellings(password: string): string[] {
  // Each character with the accents that follow it.
  const characters =
    password.normalize('NFC').match(new RegExp('\\P{M}\\p{M}*|\\p{M}+', 'gu')) ?? [];
  const forms = characters.map((character) =>
    Array.from(new Set([character, character.normalize('NFD')]))
  );
  const mixes = forms.reduce((count, form) => count * form.length, 1);
  const spellings = [password, password.normalize('NFC'), password.normalize('NFD')];
  if (mixes <= MAX_SPELLINGS) {
    spellings.push(
      ...forms.reduce<string[]>(
        (heads, form) => heads.flatMap((head) => form.map((spelling) => head + spelling)),
        ['']
      )
    );
  }
  return Array.from(new Set(spellings));
}

/**
 * How the leaked-password rule went for a new password it let through: `passed` when the list was
 * checked, `unavailable` when the list could not be reached and the rule was skipped. Tell the
 * person when it was skipped.
 */
export type LeakCheck = 'passed' | 'unavailable';

/**
 * Checks the password against the public Have I Been Pwned list of leaked passwords. Only the first
 * 5 hex characters of the password's SHA-1 leave the device; the rest is compared here. Resolves to
 * `unavailable` when the list does not answer within 10 seconds, answers with an error, or answers
 * anything but the list's own lines (a captive portal's page, say): an outage of the list never
 * blocks a new password.
 */
export async function checkLeakedPassword(password: string): Promise<'leaked' | LeakCheck> {
  const digest = await subtle().digest('SHA-1', utf8(storedForm(password)));
  const hash = hex(digest).toUpperCase();
  let list: string;
  try {
    const response = await fetch(LEAKED_PASSWORDS_RANGE_URL + hash.slice(0, 5), {
      signal: AbortSignal.timeout(LEAK_CHECK_TIMEOUT_MS)
    });
    if (!response.ok) return 'unavailable';
    list = await response.text();
  } catch {
    return 'unavailable';
  }
  // Every line is a hash suffix and its count; anything else is not the list.
  const lines = list
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length || !lines.every((line) => /^[0-9A-F]{35}:[0-9]+$/i.test(line))) {
    return 'unavailable';
  }
  const suffix = hash.slice(5);
  const listed = lines.some((line) => {
    const [candidate, count] = line.split(':');
    return candidate.toUpperCase() === suffix && Number(count) > 0;
  });
  return listed ? 'leaked' : 'passed';
}
