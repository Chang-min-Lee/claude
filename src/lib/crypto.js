// Workers(Web Crypto) 기반 유틸. Node 의 crypto.scryptSync / createHash 를 대체한다.
// 비밀번호 해시는 PBKDF2-SHA256. Workers 는 PBKDF2 반복 횟수를 100,000 으로 제한하므로 그 값이 최대치다.
// 저장 형식: hash = "pbkdf2-sha256$<iterations>$<hex>" , salt = <hex>  (기존 Node 배포의 scrypt 해시는 검증 불가 → 재설정 코드 사용)
const enc = new TextEncoder();
const ALGO = 'pbkdf2-sha256';
export const MAX_ITERATIONS = 100000;

export const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

function fromHex(h) {
  const s = String(h || '');
  const out = new Uint8Array(Math.floor(s.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16) || 0;
  return out;
}

export function randomHex(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return hex(b);
}

export const newCode = () => randomHex(4).toUpperCase(); // 보호자 연결용 8자리 코드

export async function sha256(s) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(String(s)));
  return hex(new Uint8Array(d));
}

// 환경변수 PW_ITERATIONS 로 낮출 수 있다(무료 플랜 CPU 10ms 대응). 올릴 수는 없다(상한 100,000).
export function pwIterations(env) {
  const n = parseInt(env?.PW_ITERATIONS ?? '', 10);
  return Number.isFinite(n) && n >= 1000 ? Math.min(MAX_ITERATIONS, n) : MAX_ITERATIONS;
}

export async function hashPw(password, saltHex, iterations = MAX_ITERATIONS) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(saltHex), iterations }, key, 256);
  return `${ALGO}$${iterations}$${hex(new Uint8Array(bits))}`;
}

export function safeEqual(a, b) {
  const x = enc.encode(String(a ?? '')), y = enc.encode(String(b ?? ''));
  if (x.length !== y.length) return false;
  let r = 0;
  for (let i = 0; i < x.length; i++) r |= x[i] ^ y[i];
  return r === 0;
}

export async function checkPw(u, pw) {
  const stored = String(u?.hash || '');
  if (!u?.salt || !stored.startsWith(ALGO + '$')) return false; // scrypt(기존 Node 배포) 해시는 Workers 에서 검증할 수 없다
  const [, iterStr, digest] = stored.split('$');
  const iter = Math.min(MAX_ITERATIONS, Math.max(1000, parseInt(iterStr, 10) || MAX_ITERATIONS));
  const h = await hashPw(pw, u.salt, iter);
  return safeEqual(h, `${ALGO}$${iter}$${digest}`);
}
