/** Regras de senha — as MESMAS validadas no backend. Porta de lib/password.ts. */
export const PASSWORD_MIN_LENGTH = 6;

export function passwordIssues(password: string): string[] {
  const issues: string[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) issues.push(`Use ao menos ${PASSWORD_MIN_LENGTH} caracteres.`);
  if (!/[a-z]/.test(password)) issues.push('Inclua uma letra minúscula.');
  if (!/[A-Z]/.test(password)) issues.push('Inclua uma letra maiúscula.');
  if (!/[0-9]/.test(password)) issues.push('Inclua um número.');
  if (!/[^A-Za-z0-9]/.test(password)) issues.push('Inclua um símbolo.');
  return issues;
}

export function isStrongPassword(password: string): boolean {
  return passwordIssues(password).length === 0;
}

/** 0 (vazia) a 5 (forte). */
export function passwordScore(password: string): number {
  if (!password) return 0;
  let score = 0;
  if (/[a-z]/.test(password)) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (password.length >= PASSWORD_MIN_LENGTH) score += 1;
  return score;
}

export function passwordStrengthLabel(score: number): string {
  if (score <= 2) return 'Fraca';
  if (score === 3) return 'Média';
  if (score === 4) return 'Boa';
  return 'Forte';
}

function randomInt(maxExclusive: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
  let value: number;
  do {
    globalThis.crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % maxExclusive;
}

/** Gera senha forte com ao menos 1 de cada classe, sem caracteres ambíguos. */
export function generateStrongPassword(length = 16): string {
  const safeLength = Math.max(PASSWORD_MIN_LENGTH, length);
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = '!@#$%&*?-_=+';
  const all = lower + upper + digits + symbols;
  const pick = (set: string) => set[randomInt(set.length)];
  const chars = [pick(lower), pick(upper), pick(digits), pick(symbols)];
  while (chars.length < safeLength) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
