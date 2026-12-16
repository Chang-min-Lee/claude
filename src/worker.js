// SMART Edu (구 jinro-ai) — Cloudflare Workers + D1 이식판.
// 원본 server.js(Node http + fs + node:sqlite)의 API 경로·JSON 입출력·권한 규칙을 그대로 유지한다.
// 정적 파일은 Workers Static Assets(public/)가 서빙하고, Worker 가 /api/* 와 /healthz 만 처리한다.

import {
  sanitizeCourse, sanitizers, sanitizeData, CLIENT_KEYS, STAFF_KEYS, ATT, ENROLL,
  MAX_DATA_BYTES, SHARED_DEEP, TRACKS, clip as clipStr, int as intIn, isDate,
} from './lib/sanitize.js';
import createAi from './lib/ai.js';
import { createStore } from './lib/store.js';
import DIAG_DATA from '../public/diag-data.js';
import DiagEngine from '../public/diag-engine.js';
import diagApi from '../lib/diag-api.js';
import KLT_DATA from '../public/klt-data.js';
import KltEngine from '../public/klt-engine.js';
import kltApi from '../lib/klt-api.js';
import { sha256 as sha, randomHex, newCode, hashPw, checkPw, safeEqual, pwIterations } from './lib/crypto.js';
import trackMod from '../lib/track.js';

// 학습 트랙(학생/성인/한국어) 규칙은 Node 서버와 같은 파일(lib/track.js)을 쓴다.
const { trackOf, trackOfBody, trackForGroup, applyTrack, maskTrackData, stripHiddenProfile, usesGrade, hasParentLink, usesKlt } = trackMod;

const SESSION_MS = 30 * 24 * 3600 * 1000;
const SEC_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store',
};

// ---------- 다국어 (요청의 X-Lang 헤더: ko | vi) ----------
const LANGS = ['ko', 'vi'];
const langOf = (req) => {
  const l = String(req.headers.get('x-lang') || '').slice(0, 2).toLowerCase();
  return LANGS.includes(l) ? l : 'ko';
};
const M = {
  ko: {
    tooMany: '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.', tooLarge: '요청이 너무 큽니다.', badReq: '잘못된 요청입니다.', needLogin: '로그인이 필요해요.',
    aiConnect: 'AI 서버에 연결하지 못했습니다.', aiFail: 'AI 호출 실패', aiParse: 'AI 응답을 해석하지 못했어요. 다시 시도해 주세요.',
    goalReq: '목표를 입력해 주세요.', planFail: 'AI가 계획을 만들지 못했어요. 다시 시도해 주세요.', subjectReq: '과목/주제를 입력해 주세요.',
    quizNeedKey: '퀴즈는 AI 기능이라 서버에 ANTHROPIC_API_KEY 설정이 필요해요.', quizFail: '퀴즈를 만들지 못했어요. 다시 시도해 주세요.',
    badEmail: '올바른 이메일을 입력해 주세요.', pwShort: '비밀번호는 8자 이상이어야 해요.', nameReq: '이름을 입력해 주세요.', emailTaken: '이미 가입된 이메일이에요.', badCred: '이메일 또는 비밀번호가 맞지 않아요.',
    learnerOnly: '학습자 계정만 저장할 수 있어요.', guardianOnlyLink: '보호자/교사 계정만 연결할 수 있어요.', codeNotFound: '연결 코드를 찾을 수 없어요.', guardianOnly: '보호자/교사 전용이에요.',
    curPwBad: '현재 비밀번호가 맞지 않아요.', newPwShort: '새 비밀번호는 8자 이상이어야 해요.', pwBad: '비밀번호가 맞지 않아요.', msgReq: '메시지가 필요합니다.', serverErr: '서버 오류가 발생했어요.',
    guideNeedKey: 'AI 수강 학습법은 서버에 ANTHROPIC_API_KEY 설정이 필요해요. (위의 유형별 확인 항목은 키 없이도 볼 수 있어요.)',
    detailNeedKey: 'AI 상세 해석은 서버에 ANTHROPIC_API_KEY 설정이 필요해요. (위의 기본 해석은 키 없이도 볼 수 있어요.)',
    diagNeedKey: 'AI 진단서는 서버에 ANTHROPIC_API_KEY 설정이 필요해요. (아래의 기본 해석은 키 없이도 볼 수 있어요.)', forbidden: '접근 권한이 없어요.', notFound: '찾을 수 없어요.', staffOnly: '강사/관리자 전용이에요.', adminOnly: '관리자 전용이에요.',
    lastAdmin: '마지막 남은 관리자 계정은 변경하거나 삭제할 수 없어요.', roleBad: '역할이 올바르지 않아요.', notManaged: '강사가 등록한 학생만 활성화할 수 있어요.', dataTooBig: '저장할 데이터가 너무 커요.', selfDelete: '내 계정은 여기서 삭제할 수 없어요. 계정 탭을 이용해 주세요.',
    resetBad: '재설정 코드가 올바르지 않거나 만료됐어요.', noReset: '이메일 계정이 있는 사용자만 재설정 코드를 발급할 수 있어요.',
    msgEmpty: '메시지를 입력해 주세요.', noNote: '내용을 입력해 주세요.',
    diagSubject: '진단 과목이 올바르지 않아요.', diagGrade: '학년을 초1~고3 중에서 골라 주세요.', diagNotFound: '진단 세션을 찾을 수 없어요.', diagExpired: '진단 시간이 지났어요. 새로 시작해 주세요.',
    kltLevel: '레벨을 Level 0~TOPIK 6급 중에서 골라 주세요.', kltNotFound: '레벨테스트 세션을 찾을 수 없어요.', kltExpired: '레벨테스트 시간이 지났어요. 새로 시작해 주세요.',
    adultNoExam: '성인 트랙에서는 학년 진단고사를 쓰지 않아요. 학습 목표·학습 계획으로 이용해 주세요.',
    koreanNoExam: '한국어 트랙에서는 학년 진단고사를 쓰지 않아요. 한국어 레벨테스트(TOPIK)를 이용해 주세요.',
    adultNoKlt: '성인 트랙에서는 한국어 레벨테스트를 쓰지 않아요. 한국어를 배우신다면 계정에서 한국어 트랙으로 바꿔 주세요.',
    adultNoParent: '성인 트랙에는 학부모 공유 링크가 없어요.', koreanNoParent: '한국어 트랙에는 학부모 공유 링크가 없어요.',
    trackBad: '트랙을 학생/성인/한국어 중에서 골라 주세요.',
    noKeyChat: 'AI 코치를 쓰려면 서버에 ANTHROPIC_API_KEY 환경변수를 설정해 주세요. (진로검사·학습관리는 키 없이도 사용할 수 있어요.)',
    legacyPw: '기존(서버) 비밀번호는 이 서버에서 확인할 수 없어요. 강사·관리자에게 재설정 코드를 요청해 주세요.',
  },
  vi: {
    tooMany: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.', tooLarge: 'Yêu cầu quá lớn.', badReq: 'Yêu cầu không hợp lệ.', needLogin: 'Bạn cần đăng nhập.',
    aiConnect: 'Không kết nối được máy chủ AI.', aiFail: 'Gọi AI thất bại.', aiParse: 'Không đọc được phản hồi của AI. Vui lòng thử lại.',
    goalReq: 'Vui lòng nhập mục tiêu.', planFail: 'AI chưa tạo được kế hoạch. Vui lòng thử lại.', subjectReq: 'Vui lòng nhập môn học/chủ đề.',
    quizNeedKey: 'Trắc nghiệm là tính năng AI nên máy chủ cần cài đặt ANTHROPIC_API_KEY.', quizFail: 'Chưa tạo được câu hỏi. Vui lòng thử lại.',
    badEmail: 'Vui lòng nhập email hợp lệ.', pwShort: 'Mật khẩu phải có ít nhất 8 ký tự.', nameReq: 'Vui lòng nhập tên.', emailTaken: 'Email này đã được đăng ký.', badCred: 'Email hoặc mật khẩu không đúng.',
    learnerOnly: 'Chỉ tài khoản người học mới có thể lưu dữ liệu.', guardianOnlyLink: 'Chỉ tài khoản phụ huynh/giáo viên mới có thể kết nối.', codeNotFound: 'Không tìm thấy mã kết nối.', guardianOnly: 'Chỉ dành cho phụ huynh/giáo viên.',
    curPwBad: 'Mật khẩu hiện tại không đúng.', newPwShort: 'Mật khẩu mới phải có ít nhất 8 ký tự.', pwBad: 'Mật khẩu không đúng.', msgReq: 'Cần có tin nhắn.', serverErr: 'Đã xảy ra lỗi máy chủ.',
    guideNeedKey: 'Hướng dẫn cách học bằng AI cần cài đặt ANTHROPIC_API_KEY trên máy chủ. (Các mục kiểm tra theo kiểu học ở trên vẫn xem được.)',
    detailNeedKey: 'Phần diễn giải AI cần cài đặt ANTHROPIC_API_KEY trên máy chủ. (Phần diễn giải cơ bản ở trên vẫn xem được.)',
    diagNeedKey: 'Bản chẩn đoán AI cần cài đặt ANTHROPIC_API_KEY trên máy chủ. (Phần diễn giải cơ bản bên dưới vẫn xem được khi không có khóa.)', forbidden: 'Bạn không có quyền truy cập.', notFound: 'Không tìm thấy.', staffOnly: 'Chỉ dành cho giáo viên/quản trị viên.', adminOnly: 'Chỉ dành cho quản trị viên.',
    lastAdmin: 'Không thể thay đổi hoặc xóa tài khoản quản trị viên cuối cùng.', roleBad: 'Vai trò không hợp lệ.', notManaged: 'Chỉ học viên do giáo viên đăng ký mới có thể kích hoạt.', dataTooBig: 'Dữ liệu cần lưu quá lớn.', selfDelete: 'Không thể xóa tài khoản của chính bạn ở đây. Hãy dùng tab Tài khoản.',
    resetBad: 'Mã đặt lại không đúng hoặc đã hết hạn.', noReset: 'Chỉ có thể cấp mã đặt lại cho người dùng đã có tài khoản email.',
    msgEmpty: 'Vui lòng nhập tin nhắn.', noNote: 'Vui lòng nhập nội dung.',
    diagSubject: 'Môn chẩn đoán không hợp lệ.', diagGrade: 'Hãy chọn lớp từ lớp 1 đến lớp 12.', diagNotFound: 'Không tìm thấy phiên chẩn đoán.', diagExpired: 'Phiên chẩn đoán đã hết hạn. Hãy bắt đầu lại.',
    kltLevel: 'Hãy chọn trình độ từ Level 0 đến TOPIK 6.', kltNotFound: 'Không tìm thấy phiên kiểm tra trình độ.', kltExpired: 'Phiên kiểm tra trình độ đã hết hạn. Hãy bắt đầu lại.',
    adultNoExam: 'Lộ trình người lớn không dùng bài kiểm tra theo lớp. Hãy dùng mục tiêu và kế hoạch học tập.',
    koreanNoExam: 'Lộ trình tiếng Hàn không dùng bài kiểm tra theo lớp. Hãy dùng bài kiểm tra trình độ tiếng Hàn (TOPIK).',
    adultNoKlt: 'Lộ trình người lớn không dùng bài kiểm tra trình độ tiếng Hàn. Nếu bạn học tiếng Hàn, hãy đổi sang lộ trình tiếng Hàn trong phần tài khoản.',
    adultNoParent: 'Lộ trình người lớn không có liên kết chia sẻ cho phụ huynh.', koreanNoParent: 'Lộ trình tiếng Hàn không có liên kết chia sẻ cho phụ huynh.',
    trackBad: 'Hãy chọn lộ trình Học sinh, Người lớn hoặc Tiếng Hàn.',
    noKeyChat: 'Để dùng AI, hãy cài biến môi trường ANTHROPIC_API_KEY trên máy chủ. (Trắc nghiệm sở thích và quản lý học tập vẫn dùng được khi không có khóa.)',
    legacyPw: 'Mật khẩu từ máy chủ cũ không thể kiểm tra ở đây. Hãy xin giáo viên/quản trị viên mã đặt lại.',
  },
};

class HttpError extends Error { constructor(code, key, raw) { super(raw || key); this.code = code; this.key = key; this.raw = raw; } }

// 계통 진단고사 서비스(엔진 + D1 세션 저장). 채점은 서버(Worker)에서만 한다.
const { createDiag } = diagApi;
const diag = createDiag({ data: DIAG_DATA, engine: DiagEngine, fail: (code, key) => new HttpError(code, key) });
// 한국어 레벨테스트 서비스(레벨 엔진 + D1 세션 저장). 채점은 서버(Worker)에서만 한다.
const { createKlt } = kltApi;
const klt = createKlt({ data: KLT_DATA, engine: KltEngine, fail: (code, key) => new HttpError(code, key) });
// 응시 대상: 학생 본인, 또는 강사·관리자가 담당하는 학생(learnerId 지정)
function diagTarget(db, u, body) {
  const id = str(body?.learnerId, 40);
  if (u.role === 'learner' && (!id || id === u.id)) return u;
  if (!id) throw new HttpError(403, 'forbidden');
  return learnerOr404(db, u, id, true);
}

// ---------- 작은 유틸 ----------
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const clampInt = (v, lo, hi, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
const bearer = (req) => String(req.headers.get('authorization') || '').replace(/^Bearer /, '');
const ipOf = (req) => req.headers.get('cf-connecting-ip') || String(req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || '0.0.0.0';
const isBeta = (env) => env?.BETA === '1';

async function readBody(req) {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 1e6) throw new HttpError(413, 'tooLarge');
  const text = await req.text();
  if (text.length > 1e6) throw new HttpError(413, 'tooLarge');
  try { return JSON.parse(text || '{}'); } catch { throw new HttpError(400, 'badReq'); }
}

// ---------- 요청 컨텍스트 ----------
function makeCtx({ request, env, store, db, url }) {
  let bodyPromise = null;
  let userPromise = null;
  const c = {
    request, env, store, db, url,
    lang: langOf(request),
    ip: ipOf(request),
    body() { if (!bodyPromise) bodyPromise = readBody(request); return bodyPromise; },
    user() { if (!userPromise) userPromise = authUser(c); return userPromise; },
    async needUser() { const u = await c.user(); if (!u) throw new HttpError(401, 'needLogin'); return u; },
    async persist(...users) { await store.saveUsers(users.filter(Boolean)); },
    async saveKv(k, v) { c.db.kv[k] = v; await store.saveKv(k, v); },
    // AI 모듈은 이 요청의 env(키·모델·프록시 주소)를 쓰도록 요청마다 만든다 (모듈 전역 상태 없음)
    ai: createAi({ callClaude: (system, messages, maxTokens) => callClaude(env, system, messages, maxTokens), extractJson, HttpError }),
  };
  return c;
}

async function authUser(c) {
  const t = bearer(c.request);
  if (!t) return null;
  const s = await c.store.getSession(await sha(t));
  if (!s || s.exp < Date.now()) return null;
  return c.db.users[s.userId] || null;
}

async function issueToken(c, userId) {
  const token = randomHex(32);
  const now = Date.now();
  await c.store.saveSession(await sha(token), userId, now + SESSION_MS);
  await c.store.purgeSessions(now);
  await c.persist(c.db.users[userId]); // 가입·활성화·비밀번호 변경 직후의 사용자 변경도 함께 저장
  return token;
}

const publicUser = (u) => ({ id: u.id, name: u.name, role: u.role, track: u.role === 'learner' ? trackOf(u) : undefined, shareCode: u.role === 'learner' ? u.shareCode : undefined, managed: u.role === 'learner' ? !u.email : undefined });
const userByEmail = (db, email) => Object.values(db.users).find((u) => u.email === email);
const adminCount = (db) => Object.values(db.users).filter((u) => u.role === 'admin').length;
const newUser = (fields) => ({ id: crypto.randomUUID(), data: {}, links: [], shareCode: newCode(), createdAt: Date.now(), ...fields });

// 속도 제한: D1 에 기록한다(무차별 대입·AI 비용 남용 방지). Workers 는 isolate 메모리를 공유하지 않는다.
async function limit(c, key, max, windowMs) {
  const now = Date.now();
  const n = await c.store.countHits(key, now - windowMs);
  if (n >= max) throw new HttpError(429, 'tooMany');
  await c.store.addHit(key, now);
  if (Math.random() < 0.02) await c.store.cleanupHits(now - 3600000);
}

// ---------- 역할·접근 제어 ----------
// learner: 본인 / guardian: 연결된 학습자 읽기 전용 / teacher: 연결된(담당) 학습자 읽기·쓰기 / admin: 모든 학습자
const isStaff = (u) => u.role === 'teacher' || u.role === 'admin';
function canRead(actor, learner) {
  if (!learner || learner.role !== 'learner') return false;
  if (actor.id === learner.id || actor.role === 'admin') return true;
  return (actor.role === 'teacher' || actor.role === 'guardian') && (actor.links || []).includes(learner.id);
}
const canWrite = (actor, learner) => !!learner && learner.role === 'learner' && (actor.id === learner.id || actor.role === 'admin' || (actor.role === 'teacher' && (actor.links || []).includes(learner.id)));
function learnerOr404(db, actor, id, write = false) {
  const l = db.users[id];
  if (!l || l.role !== 'learner' || !(write ? canWrite(actor, l) : canRead(actor, l))) throw new HttpError(l ? 403 : 404, l ? 'forbidden' : 'notFound');
  return l;
}
// 다른 사람이 볼 때의 데이터: 상담 대화는 절대 공개하지 않고, 정서웰빙은 본인 동의가 있을 때 강사/관리자에게만 공개한다.
function dataFor(actor, learner) {
  const d = { ...(learner.data || {}) };
  if (actor.id === learner.id) { delete d.counsel; return d; } // 상담일지는 강사용 내부 기록
  delete d.chat;
  if (!isStaff(actor)) { delete d.messages; delete d.counsel; }
  const showWb = isStaff(actor) && !!d.consent?.wellbeing;
  if (d.deep && !showWb) { d.deep = { ...d.deep }; delete d.deep.wellbeing; }
  return d;
}
const teacherOf = (db, learnerId) => Object.values(db.users).find((o) => o.role === 'teacher' && (o.links || []).includes(learnerId));

async function unassignTeacher(c, learnerId) {
  const changed = [];
  for (const o of Object.values(c.db.users)) if (o.role === 'teacher' && (o.links || []).includes(learnerId)) { o.links = o.links.filter((x) => x !== learnerId); changed.push(o); }
  if (changed.length) await c.persist(...changed);
}
async function assignTeacher(c, learnerId, teacherId) { // 한 학생은 한 명의 담당 강사
  await unassignTeacher(c, learnerId);
  const t = c.db.users[teacherId];
  if (t && t.role === 'teacher' && !(t.links || []).includes(learnerId)) { t.links = t.links || []; t.links.push(learnerId); await c.persist(t); }
}
async function dropSessions(c, userId) { await c.store.removeSessionsOf(userId); }
async function removeUserEverywhere(c, id) { // 사용자를 지우고 다른 사용자의 연결 목록에서도 정리
  delete c.db.users[id];
  await c.store.removeUser(id);
  const changed = [];
  for (const o of Object.values(c.db.users)) if ((o.links || []).includes(id)) { o.links = o.links.filter((x) => x !== id); changed.push(o); }
  if (changed.length) await c.persist(...changed);
}

// 환경변수 ADMIN_EMAIL / ADMIN_PASSWORD 로 최초 관리자 계정을 만든다 (이미 있으면 역할만 관리자로 보장, 비밀번호는 바꾸지 않음)
let bootstrapChecked = false;
async function ensureBootstrap(c) {
  if (bootstrapChecked) return;
  const email = String(c.env.ADMIN_EMAIL || '').trim().toLowerCase(), pw = String(c.env.ADMIN_PASSWORD || '');
  if (!email || pw.length < 8) { bootstrapChecked = true; return; }
  const existing = Object.values(c.db.users).find((u) => u.email === email);
  if (existing) {
    if (existing.role !== 'admin') { existing.role = 'admin'; await c.persist(existing); }
    bootstrapChecked = true;
    return;
  }
  const salt = randomHex(16);
  const u = newUser({ id: 'admin-' + (await sha(email)).slice(0, 16), email, name: '관리자', role: 'admin', salt, hash: await hashPw(pw, salt, pwIterations(c.env)) });
  c.db.users[u.id] = u;
  try { await c.persist(u); } catch { /* 다른 isolate 가 먼저 만들었을 수 있다(이메일 UNIQUE) */ }
  bootstrapChecked = true;
}

// ---------- Claude ----------
const STYLE = {
  ko: {
    elementary: '초등학생에게 말하듯 쉬운 낱말과 짧은 문장으로, 친근하고 칭찬을 많이 하며 이모지를 조금 사용하세요.',
    middle: '중학생 눈높이로 친근하게, 구체적인 예시를 들어 설명하세요.',
    high: '고등학생에게 입시·전공 선택·진로 준비를 현실적으로 안내하세요.',
    college: '대학생에게 전공 활용, 인턴·자격증·포트폴리오 등 취업 준비를 구체적으로 안내하세요.',
    adult: '성인 학습자/직장인에게 커리어 전환, 재교육, 자기계발을 존중하는 어조로 실용적으로 안내하세요.',
  },
  vi: {
    elementary: 'Hãy nói với học sinh tiểu học bằng từ ngữ dễ hiểu, câu ngắn, thân thiện, khen ngợi nhiều và dùng ít biểu tượng cảm xúc. Xưng hô "cô/thầy – em" hoặc "mình – bạn" cho tự nhiên.',
    middle: 'Hãy giải thích thân thiện theo tầm nhìn của học sinh THCS, có ví dụ cụ thể (ví dụ: lựa chọn sau lớp 9 giữa THPT và giáo dục nghề nghiệp).',
    high: 'Hãy hướng dẫn học sinh THPT một cách thực tế về chọn ngành, tổ hợp môn xét tuyển, kỳ thi tốt nghiệp THPT và chuẩn bị nghề nghiệp.',
    college: 'Hãy hướng dẫn sinh viên cụ thể về tận dụng chuyên ngành, thực tập, chứng chỉ, hồ sơ năng lực để chuẩn bị đi làm.',
    adult: 'Hãy hướng dẫn người đi làm/người học lớn tuổi một cách tôn trọng và thực tế về chuyển nghề, học lại và phát triển bản thân.',
  },
};
const LEVEL = {
  ko: { elementary: '초등학생', middle: '중학생', high: '고등학생', college: '대학생', adult: '성인 학습자' },
  vi: { elementary: 'học sinh tiểu học', middle: 'học sinh THCS', high: 'học sinh THPT', college: 'sinh viên', adult: 'người học trưởng thành' },
};

function systemPrompt({ name, group, riasec, deep, tasks } = {}, lang = 'ko') {
  const ko = lang === 'ko';
  return [
    ko ? '당신은 진로탐색과 학습관리를 돕는 AI 코치입니다. 한국어로 답합니다.' : 'Bạn là huấn luyện viên AI giúp hướng nghiệp và quản lý học tập. Luôn trả lời bằng tiếng Việt.',
    STYLE[lang][group] || STYLE[lang].adult,
    name ? `${ko ? '사용자 이름' : 'Tên người dùng'}: ${String(name).slice(0, 20)}` : '',
    riasec ? `${ko ? '진로 흥미검사(RIASEC) 상위 유형' : 'Nhóm sở thích nghề nghiệp (RIASEC) nổi bật'}: ${String(riasec).slice(0, 60)}` : '',
    deep ? `${ko ? '심층 검사 결과' : 'Kết quả kiểm tra chuyên sâu'}: ${String(deep).slice(0, 500)}` : '',
    tasks ? `${ko ? '현재 학습 목표/할 일' : 'Mục tiêu/việc đang làm'}: ${String(tasks).slice(0, 600)}` : '',
    ko ? '원칙: 정답을 강요하지 말고 질문을 통해 스스로 탐색하도록 돕고, 다음에 할 수 있는 작은 행동 1~3가지를 제안하세요.'
      : 'Nguyên tắc: không áp đặt đáp án; hãy đặt câu hỏi để người dùng tự khám phá và gợi ý 1–3 hành động nhỏ tiếp theo.',
    ko ? '의학·법률·재정 등 전문 영역은 단정하지 말고 전문가 상담을 권하세요. 답변은 간결하게(최대 10문장 안팎).'
      : 'Với lĩnh vực y tế, pháp lý, tài chính, đừng khẳng định chắc chắn mà khuyên tham khảo chuyên gia. Trả lời ngắn gọn (tối đa khoảng 10 câu).',
  ].filter(Boolean).join('\n');
}

async function callClaude(env, system, messages, maxTokens = 1024) {
  const key = env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const model = env.CLAUDE_MODEL || 'claude-sonnet-5-5';
  const base = env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';
  let r;
  try {
    r = await fetch(`${base}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: maxTokens, system, messages }),
    });
  } catch { throw new HttpError(502, 'aiConnect'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(502, 'aiFail', j.error?.message);
  return (j.content || []).map((c) => c.text || '').join('');
}

function extractJson(text) {
  const m = text && text.match(/\{[\s\S]*\}/);
  if (!m) throw new HttpError(502, 'aiParse');
  try { return JSON.parse(m[0]); } catch { throw new HttpError(502, 'aiParse'); }
}

// ---------- 학습 계획 ----------
const PLAN_STEPS = {
  ko: ['현재 수준 점검과 학습 자료 정하기', '핵심 개념 익히기', '문제/실습으로 적용하기', '틀린 부분 복습·정리하기', '실전 점검 및 다음 목표 세우기'],
  vi: ['Đánh giá trình độ hiện tại và chọn tài liệu học', 'Nắm vững khái niệm cốt lõi', 'Áp dụng qua bài tập/thực hành', 'Ôn lại và tổng hợp phần làm sai', 'Kiểm tra thực tế và đặt mục tiêu tiếp theo'],
};
function fallbackPlan(goal, weeks, hours, lang) {
  const steps = PLAN_STEPS[lang];
  const perWeek = lang === 'vi' ? `${hours} giờ/tuần` : `주 ${hours}시간`;
  const tasks = [];
  for (let w = 1; w <= weeks; w++) tasks.push({ week: w, text: `${goal} — ${steps[Math.min(steps.length - 1, Math.floor(((w - 1) / weeks) * steps.length))]} (${perWeek})` });
  return tasks;
}

async function makePlan(env, body, lang) {
  const goal = str(body.goal, 100);
  if (!goal) throw new HttpError(400, 'goalReq');
  const weeks = clampInt(body.weeks, 1, 12, 4);
  const hours = clampInt(body.hours, 1, 40, 5);
  const group = LEVEL.ko[body.group] ? body.group : 'adult';
  const level = LEVEL[lang][group];
  const [sys, user] = lang === 'vi'
    ? [`Bạn là chuyên gia lập kế hoạch học tập cho ${level}. Chỉ trả về JSON.`, `Mục tiêu: ${goal}\nThời gian: ${weeks} tuần, mỗi tuần ${hours} giờ.\nHãy chia thành 1–3 việc cụ thể, kiểm tra được cho mỗi tuần và chỉ trả lời theo định dạng: {"tasks":[{"week":1,"text":"..."}]} (text tối đa 60 ký tự, tiếng Việt)`]
    : [`당신은 ${level} 학습 계획 전문가입니다. 반드시 JSON만 출력하세요.`, `목표: ${goal}\n기간: ${weeks}주, 주당 ${hours}시간.\n주차별로 1~3개의 구체적이고 확인 가능한 할 일을 만들어 다음 형식으로만 답하세요: {"tasks":[{"week":1,"text":"..."}]} (text는 60자 이내, 한국어)`];
  const text = await callClaude(env, sys, [{ role: 'user', content: user }], 1500);
  if (text === null) return { tasks: fallbackPlan(goal, weeks, hours, lang), ai: false };
  const tasks = (extractJson(text).tasks || []).slice(0, 36)
    .map((t) => ({ week: clampInt(t.week, 1, weeks, 1), text: str(t.text, 80) })).filter((t) => t.text);
  if (!tasks.length) throw new HttpError(502, 'planFail');
  return { tasks, ai: true };
}

// ---------- 퀴즈 ----------
async function makeQuiz(env, body, lang) {
  const subject = str(body.subject, 40);
  if (!subject) throw new HttpError(400, 'subjectReq');
  const count = clampInt(body.count, 3, 10, 5);
  const group = LEVEL.ko[body.group] ? body.group : 'adult';
  const level = LEVEL[lang][group];
  const [sys, user] = lang === 'vi'
    ? [`Bạn là người ra đề trắc nghiệm mức ${level}. Chỉ ra đề với kiến thức chính xác và chỉ trả về JSON.`, `Chủ đề: ${subject}\nTạo ${count} câu trắc nghiệm 4 lựa chọn, chỉ trả lời theo định dạng: {"questions":[{"q":"...","choices":["","","",""],"answer":0,"explain":"giải thích 1–2 câu"}]} (answer là chỉ số 0–3 của đáp án đúng; viết bằng tiếng Việt)`]
    : [`당신은 ${level} 수준의 퀴즈 출제자입니다. 정확한 사실만 출제하고 반드시 JSON만 출력하세요.`, `주제: ${subject}\n객관식(4지선다) ${count}문제를 다음 형식으로만 답하세요: {"questions":[{"q":"...","choices":["","","",""],"answer":0,"explain":"한두 문장 해설"}]} (answer는 0~3 정답 인덱스)`];
  const text = await callClaude(env, sys, [{ role: 'user', content: user }], 3000);
  if (text === null) throw new HttpError(503, 'quizNeedKey');
  const questions = (extractJson(text).questions || []).slice(0, count).map((q) => ({
    q: str(q.q, 300), choices: (q.choices || []).slice(0, 4).map((c) => str(c, 120)), answer: clampInt(q.answer, 0, 3, -1), explain: str(q.explain, 300),
  })).filter((q) => q.q && q.choices.length === 4 && q.answer >= 0);
  if (!questions.length) throw new HttpError(502, 'quizFail');
  return { questions };
}

// ---------- 대시보드 요약 (보호자/교사에게는 요약만 공개, 상담 대화는 제외) ----------
function summarize(db, u, todayStr, viewer) {
  const d = u.data || {};
  const log = d.log || {};
  const [y, m, dd] = todayStr.split('-').map(Number);
  const base = new Date(y, m - 1, dd);
  const week = [...Array(7)].map((_, i) => { const x = new Date(base); x.setDate(x.getDate() - (6 - i)); return log[dayKey(x)] || 0; });
  const cur = new Date(base);
  if (!log[dayKey(cur)]) cur.setDate(cur.getDate() - 1);
  let streak = 0;
  while (log[dayKey(cur)]) { streak++; cur.setDate(cur.getDate() - 1); }
  const sc = {};
  Object.entries(d.answers || {}).forEach(([i, v]) => { const t = 'RIASEC'[Math.floor(i / 2)]; if (t) sc[t] = (sc[t] || 0) + (+v || 0); });
  const top = Object.keys(d.answers || {}).length === 12 ? Object.keys(sc).sort((a, b) => sc[b] - sc[a]).slice(0, 2) : [];
  const tasks = d.tasks || [];
  const deep = Object.fromEntries(SHARED_DEEP.filter((id) => d.deep?.[id]?.length).map((id) => [id, d.deep[id].at(-1)]));
  const lastLog = Object.keys(log).filter((k) => log[k] > 0).sort().at(-1) || '';
  const lastCheckin = (d.checkins || []).map((c) => c.date).sort().at(-1) || '';
  const lastActive = [lastLog, lastCheckin].sort().at(-1) || '';
  const monday = new Date(base); monday.setDate(monday.getDate() - ((base.getDay() + 6) % 7));
  const checkinsWeek = (d.checkins || []).filter((c) => c.date >= dayKey(monday) && c.date <= todayStr).length;
  const goal = d.goal || {};
  const dday = goal.date ? daysBetween(todayStr, goal.date) : null;
  const sdl = d.deep?.sdl?.at(-1)?.overall;
  const idle = !u.createdAt || Date.now() - u.createdAt > 7 * 86400000 ? (!lastActive || daysBetween(lastActive, todayStr) >= 3) : false;
  const validity = Object.values(deep).some((r) => r.v?.length);
  const wb = d.deep?.wellbeing?.at(-1);
  // 정서웰빙 '주의' 표시는 본인 동의가 있을 때 강사/관리자에게만 (보호자에게는 항상 숨김)
  const wellbeing = !!(viewer && isStaff(viewer) && d.consent?.wellbeing && wb && wb.overall < 3.0);
  const ddaySoon = dday !== null && dday >= 0 && dday <= 14;
  const attKeys30 = Object.entries(d.attendance || {}).filter(([k]) => k >= dayKey((() => { const f = new Date(base); f.setDate(f.getDate() - 29); return f; })()) && k <= todayStr).map(([, v]) => v);
  const lowAtt = attKeys30.length >= 4 && attKeys30.filter((v) => v === 'p' || v === 'l').length / attKeys30.length < 0.7; // 최근 30일 출석률 70% 미만(기록 4건 이상)
  const endD = d.profile?.endDate || d.profile?.passEnd || '', endDays = endD ? daysBetween(todayStr, endD) : null, activeEnroll = (d.profile?.status || 'active') === 'active';
  const flags = { idle, validity, wellbeing, ddaySoon, lowAtt, endSoon: activeEnroll && endDays !== null && endDays >= 0 && endDays <= 7, ended: activeEnroll && endDays !== null && endDays < 0 }; // 종료 7일 전 / 종료일 지남
  const snoozed = !!(d.profile?.snoozeUntil && d.profile.snoozeUntil >= todayStr); // 강사가 "확인했어요"로 잠시 보류한 상태
  const t = teacherOf(db, u.id);
  const att = d.attendance || {};
  const from45 = new Date(base); from45.setDate(from45.getDate() - 44);
  const from30 = new Date(base); from30.setDate(from30.getDate() - 29);
  const attRecent = Object.fromEntries(Object.entries(att).filter(([k]) => k >= dayKey(from45) && k <= todayStr));
  const att30 = Object.entries(att).filter(([k]) => k >= dayKey(from30) && k <= todayStr).map(([, v]) => v);
  const attRate = att30.length ? Math.round((100 * att30.filter((v) => v === 'p' || v === 'l').length) / att30.length) : null;
  return {
    id: u.id, name: u.name, managed: !u.email, track: trackOf(u), group: d.profile?.group || null, streak, week, today: week[6],
    openTasks: tasks.filter((x) => !x.done).slice(0, 5).map((x) => x.text), doneCount: tasks.filter((x) => x.done).length, openCount: tasks.filter((x) => !x.done).length,
    riasec: top, quiz: (d.quiz || []).slice(-5), deep,
    teacher: t ? { id: t.id, name: t.name } : null, lastActive, checkinsWeek, goal: { type: goal.type || 'general', label: goal.label || '', dday },
    intensity: sdl === undefined ? null : sdl >= 3.8 ? 'loose' : sdl >= 3.0 ? 'normal' : 'tight',
    awaiting: !!(viewer && isStaff(viewer) && d.messages?.at(-1)?.from === 'learner'),
    flags, snoozed, snoozeUntil: d.profile?.snoozeUntil || '', idleDays: lastActive ? daysBetween(lastActive, todayStr) : (u.createdAt ? Math.floor((Date.now() - u.createdAt) / 86400000) : null),
    validityTests: Object.entries(deep).filter(([, r]) => r.v?.length).map(([id]) => id),
    status: !snoozed && (idle || validity || wellbeing || lowAtt) ? 'watch' : 'ok',
    inNow: (d.visits || []).some((v) => !v.out), seat: d.profile?.seat || '', passType: d.profile?.passType || '', startDate: d.profile?.startDate || '', endDate: d.profile?.endDate || d.profile?.passEnd || '', endDays: (d.profile?.endDate || d.profile?.passEnd) ? daysBetween(todayStr, d.profile?.endDate || d.profile?.passEnd) : null, todayMin: (d.log || {})[todayStr] || 0,
    orgType: d.profile?.orgType || '', className: d.profile?.className || '', enroll: d.profile?.status || 'active', nextSession: d.profile?.nextSession || '', att: attRecent, attRate,
    exam: (d.exam || []).slice(-3), // 계통 진단고사 최근 결과(강사·보호자 요약용)
    klt: (d.klt || []).slice(-3), // 한국어 레벨테스트 최근 결과(강사·보호자 요약용)
  };
}

// 저장 전 검증만 한다(메모리 반영). 일괄 처리(출결·입퇴실)에서는 여러 학생을 모아 한 번에 저장한다.
function mergeData(learner, clean) {
  const merged = { ...learner.data, ...clean };
  if (JSON.stringify(merged).length > MAX_DATA_BYTES) throw new HttpError(413, 'dataTooBig');
  learner.data = merged;
  if (clean.profile && !learner.email && clean.profile.name) learner.name = clean.profile.name; // 강사가 등록한 학생은 프로필 이름 = 계정 이름
}
async function storeData(c, learner, clean) {
  mergeData(learner, clean);
  await c.persist(learner);
}

// 검사·상담·출결 등 데이터가 얼마나 쌓였는지 요약한다 (개인 식별 정보 없음)
function analyticsOf(list) {
  const n = list.length, by = (f) => list.reduce((m, l) => { const k = f(l) || '-'; m[k] = (m[k] || 0) + 1; return m; }, {});
  const tests = {};
  for (const id of SHARED_DEEP) {
    const res = list.map((l) => l.data?.deep?.[id]?.at(-1)).filter(Boolean), keys = res[0] ? Object.keys(res[0].cat) : [];
    tests[id] = { n: res.length, invalid: res.filter((r) => r.v?.length).length, avg: res.length ? Math.round((res.reduce((a, r) => a + r.overall, 0) / res.length) * 10) / 10 : null,
      cats: Object.fromEntries(keys.map((k) => [k, res.length ? Math.round((res.reduce((a, r) => a + (r.cat[k] || 0), 0) / res.length) * 10) / 10 : null])),
      retake: list.filter((l) => (l.data?.deep?.[id]?.length || 0) >= 2).length };
  }
  const complete = list.filter((l) => SHARED_DEEP.every((id) => l.data?.deep?.[id]?.length)).length;
  const now = Date.now(), week = dayKey(new Date(now - 6 * 86400000));
  return {
    n, groups: by((l) => l.data?.profile?.group), orgTypes: by((l) => l.data?.profile?.orgType), classes: by((l) => l.data?.profile?.className), enroll: by((l) => l.data?.profile?.status || 'active'),
    tests, complete, withGoal: list.filter((l) => l.data?.goal?.label).length, withGrades: list.filter((l) => (l.data?.grades || []).length).length,
    withSessions: list.filter((l) => (l.data?.counsel || []).length).length, sessions: list.reduce((a, l) => a + (l.data?.counsel || []).length, 0),
    withDiag: list.filter((l) => l.data?.diag?.date).length, retest: list.filter((l) => SHARED_DEEP.some((id) => (l.data?.deep?.[id]?.length || 0) >= 2)).length,
    activeWeek: list.filter((l) => Object.keys(l.data?.log || {}).some((k) => k >= week) || (l.data?.checkins || []).some((c) => c.date >= week)).length,
    attMarks: list.reduce((a, l) => a + Object.keys(l.data?.attendance || {}).length, 0), research: list.filter((l) => l.data?.consent?.research).length,
  };
}

// 기관(학원) 설정: 이름·연락처. 로그인 화면과 문서 머리글에 쓰인다.
const orgSettings = (c) => ({ orgName: '', orgPhone: '', orgEmail: '', ...(c.db.kv?.org || {}), beta: isBeta(c.env) });
const FB_KINDS = ['bug', 'confusing', 'idea', 'praise'];

// ---------- 라우터 ----------
const routes = {
  'GET /healthz': async (c) => ({ ok: true, storage: c.store.kind }),
  'GET /api/settings': async (c) => orgSettings(c),
  'PUT /api/settings': async (c) => {
    const u = await c.needUser(); if (u.role !== 'admin') throw new HttpError(403, 'forbidden');
    const b = await c.body();
    const org = { orgName: str(b.orgName, 40), orgPhone: str(b.orgPhone, 30), orgEmail: str(b.orgEmail, 80) };
    await c.saveKv('org', org);
    return orgSettings(c);
  },
  // 학부모 공유 링크: 로그인 없이 읽기 전용 리포트만 본다 (정서웰빙·채팅·상담일지·메시지는 절대 포함하지 않음)
  'GET /api/parent': async (c, url) => {
    await limit(c, 'parent:' + c.ip, 60, 10 * 60000);
    const tok = url.searchParams.get('t') || '';
    const l = tok.length >= 20 && Object.values(c.db.users).find((x) => x.role === 'learner' && x.parentToken === tok);
    if (!l || !hasParentLink(trackOf(l))) throw new HttpError(404, 'notFound'); // 학부모 리포트는 학생 트랙에만 있다
    const d = { ...(l.data || {}) }; delete d.chat; delete d.counsel; delete d.messages;
    if (d.deep) { d.deep = { ...d.deep }; delete d.deep.wellbeing; }
    const t = teacherOf(c.db, l.id);
    return { name: l.name, data: d, teacher: t ? t.name : '', org: orgSettings(c) };
  },
  // 강의(인강) 카탈로그: 로그인한 누구나 읽고, 강사·관리자가 추가한다. 학습 유형 추천에 쓰인다.
  'GET /api/courses': async (c) => { await c.needUser(); return { courses: c.db.kv.courses || [] }; },
  'POST /api/courses': async (c) => {
    const u = await c.needUser(); if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    await limit(c, 'course:' + u.id, 60, 10 * 60000);
    const b = await c.body(), item = sanitizeCourse(b);
    if (!item.title) throw new HttpError(400, 'noNote');
    const list = c.db.kv.courses || [], old = b.id && list.find((x) => x.id === b.id);
    if (old && !(u.role === 'admin' || old.by === u.id)) throw new HttpError(403, 'forbidden');
    const course = { ...item, id: old ? old.id : crypto.randomUUID(), by: old ? old.by : u.id, byName: old ? old.byName : u.name, at: old ? old.at : new Date().toISOString() };
    const courses = (old ? list.map((x) => (x.id === old.id ? course : x)) : [...list, course]).slice(-300);
    await c.saveKv('courses', courses);
    return { course, courses };
  },
  // 베타 의견: 로그인하지 않아도 보낼 수 있고, 관리자만 읽는다.
  'POST /api/feedback': async (c) => {
    await limit(c, 'fb:' + c.ip, 20, 10 * 60000);
    const b = await c.body(), text = str(b.text, 1000);
    if (!text) throw new HttpError(400, 'noNote');
    const who = await c.user();
    const list = [...(c.db.kv.feedback || []), { id: crypto.randomUUID(), at: new Date().toISOString(), kind: FB_KINDS.includes(b.kind) ? b.kind : 'idea', text, where: str(b.where, 40), lang: c.lang, who: who ? `${who.name} (${who.role})` : '', done: false }].slice(-500);
    await c.saveKv('feedback', list);
    return { ok: true };
  },
  'GET /api/feedback': async (c) => { const u = await c.needUser(); if (u.role !== 'admin') throw new HttpError(403, 'forbidden'); return { feedback: (c.db.kv.feedback || []).slice().reverse() }; },
  // 데이터 전체 백업 내려받기 (관리자). 비밀번호 해시와 학생 개인정보가 들어 있으니 안전한 곳에 보관해야 한다.
  // 원본은 SQLite VACUUM INTO 파일이었지만, Workers 에는 파일 시스템이 없어 JSON 덤프로 내려준다(세션 토큰 해시는 제외).
  'GET /api/backup': async (c) => {
    const u = await c.needUser(); if (u.role !== 'admin') throw new HttpError(403, 'forbidden');
    await limit(c, 'backup:' + u.id, 10, 60 * 60000);
    const body = JSON.stringify({ kind: 'd1-json', version: 1, at: new Date().toISOString(), users: Object.values(c.db.users), kv: c.db.kv });
    return { __raw: { status: 200, body, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="jinro-backup-${dayKey(new Date())}.json"` } } };
  },
  'POST /api/signup': async (c) => {
    await limit(c, 'auth:' + c.ip, 20, 15 * 60000);
    const b = await c.body();
    const email = str(b.email, 100).toLowerCase(), password = String(b.password || ''), name = str(b.name, 20);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'badEmail');
    if (password.length < 8) throw new HttpError(400, 'pwShort');
    if (!name) throw new HttpError(400, 'nameReq');
    if (userByEmail(c.db, email)) throw new HttpError(409, 'emailTaken');
    const role = b.role === 'guardian' ? 'guardian' : 'learner';
    const salt = randomHex(16);
    const u = newUser({ email, name, role, salt, hash: await hashPw(password, salt, pwIterations(c.env)), ...(role === 'learner' ? { track: trackOfBody(b) } : {}), ...(b.agree === true ? { agreedAt: Date.now() } : {}) });
    c.db.users[u.id] = u;
    let token;
    try { token = await issueToken(c, u.id); } catch (e) { if (/UNIQUE/i.test(String(e?.message))) { delete c.db.users[u.id]; throw new HttpError(409, 'emailTaken'); } throw e; }
    return { token, user: publicUser(u) };
  },
  'POST /api/login': async (c) => {
    await limit(c, 'auth:' + c.ip, 20, 15 * 60000);
    const b = await c.body();
    const u = userByEmail(c.db, str(b.email, 100).toLowerCase());
    const ok = u && u.hash && await checkPw(u, b.password);
    if (!ok) throw new HttpError(401, 'badCred');
    return { token: await issueToken(c, u.id), user: publicUser(u) };
  },
  'POST /api/logout': async (c) => {
    const t = bearer(c.request);
    if (t) await c.store.removeSession(await sha(t));
    return { ok: true };
  },
  'GET /api/me': async (c) => {
    const u = await c.needUser();
    const d = { ...(u.data || {}) }; delete d.counsel;
    const t = u.role === 'learner' ? teacherOf(c.db, u.id) : null;
    return { user: publicUser(u), data: maskTrackData(d, trackOf(u)), teacher: t ? { id: t.id, name: t.name } : null };
  },
  // 내 학습 트랙 전환(학생 / 성인 / 한국어). 학생이 아니어도 학년·학부모 값은 지우지 않고 응답에서만 감춘다.
  'POST /api/track': async (c) => {
    const u = await c.needUser();
    if (u.role !== 'learner') throw new HttpError(403, 'learnerOnly');
    const b = await c.body();
    if (!TRACKS.includes(b.track)) throw new HttpError(400, 'trackBad');
    applyTrack(u, b.track); await c.persist(u);
    return { ok: true, track: trackOf(u) };
  },
  'PUT /api/data': async (c) => {
    const u = await c.needUser();
    if (u.role !== 'learner') throw new HttpError(403, 'learnerOnly');
    const b = await c.body();
    await storeData(c, u, stripHiddenProfile(sanitizeData(b.data, CLIENT_KEYS.filter((k) => !STAFF_KEYS.includes(k))), trackOf(u), u.data?.profile));
    return { ok: true };
  },
  'POST /api/password': async (c) => {
    await limit(c, 'auth:' + c.ip, 20, 15 * 60000);
    const u = await c.needUser();
    const b = await c.body();
    if (!(await checkPw(u, b.current))) throw new HttpError(401, 'curPwBad');
    if (String(b.next || '').length < 8) throw new HttpError(400, 'newPwShort');
    u.salt = randomHex(16); u.hash = await hashPw(String(b.next), u.salt, pwIterations(c.env));
    await dropSessions(c, u.id); // 다른 기기의 로그인은 모두 해제
    return { token: await issueToken(c, u.id) };
  },
  'POST /api/delete-account': async (c) => {
    await limit(c, 'auth:' + c.ip, 20, 15 * 60000);
    const u = await c.needUser();
    if (!(await checkPw(u, (await c.body()).password))) throw new HttpError(401, 'pwBad');
    if (u.role === 'admin' && adminCount(c.db) <= 1) throw new HttpError(400, 'lastAdmin');
    await dropSessions(c, u.id);
    await removeUserEverywhere(c, u.id); // 연결 정리 포함
    return { ok: true };
  },
  'GET /api/export': async (c) => { // 개인정보 열람·이동권: 내 계정 정보와 데이터 전체
    const u = await c.needUser();
    const d = { ...(u.data || {}) }; delete d.counsel; // 강사의 내부 상담일지는 본인 내보내기에 포함하지 않는다
    return { account: { name: u.name, email: u.email, role: u.role, track: trackOf(u) }, data: maskTrackData(d, trackOf(u)) };
  },
  'POST /api/regen-code': async (c) => { const u = await c.needUser(); u.shareCode = newCode(); await c.persist(u); return { shareCode: u.shareCode }; },
  'POST /api/link': async (c) => {
    await limit(c, 'link:' + c.ip, 10, 15 * 60000);
    const u = await c.needUser();
    if (u.role !== 'guardian' && u.role !== 'teacher') throw new HttpError(403, 'guardianOnlyLink');
    const code = str((await c.body()).code, 8).toUpperCase();
    const learner = Object.values(c.db.users).find((x) => x.role === 'learner' && x.shareCode === code);
    if (!code || !learner) throw new HttpError(404, 'codeNotFound');
    u.links = u.links || [];
    if (!u.links.includes(learner.id)) u.links.push(learner.id);
    await c.persist(u);
    return { ok: true, name: learner.name };
  },
  'POST /api/unlink': async (c) => {
    const u = await c.needUser();
    const id = str((await c.body()).id, 60);
    if (u.role === 'guardian' || u.role === 'teacher') u.links = (u.links || []).filter((x) => x !== id);
    else if (c.db.users[id]) c.db.users[id].links = (c.db.users[id].links || []).filter((x) => x !== u.id); // 학습자가 보호자 연결을 끊음
    await c.persist(u, c.db.users[id]);
    return { ok: true };
  },
  'GET /api/guardians': async (c) => {
    const u = await c.needUser();
    return { guardians: Object.values(c.db.users).filter((g) => g.role === 'guardian' && (g.links || []).includes(u.id)).map((g) => ({ id: g.id, name: g.name })) };
  },
  'GET /api/dashboard': async (c, url) => {
    const u = await c.needUser();
    if (u.role === 'learner') throw new HttpError(403, 'guardianOnly');
    const today = isDate(url.searchParams.get('today')) ? url.searchParams.get('today') : dayKey(new Date());
    const list = u.role === 'admin' ? Object.values(c.db.users).filter((x) => x.role === 'learner') : (u.links || []).map((id) => c.db.users[id]).filter(Boolean);
    const out = { learners: list.map((l) => summarize(c.db, l, today, u)) };
    if (u.role === 'admin') out.teachers = Object.values(c.db.users).filter((x) => x.role === 'teacher').map((t) => ({ id: t.id, name: t.name }));
    return out;
  },
  // 출결 일괄 기록: { date, marks: { 학생id: 'p'|'l'|'a'|'e'|'' } }  ('' 은 기록 지우기). 담당 학생만 저장된다.
  'POST /api/attendance': async (c) => {
    const u = await c.needUser(); if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const b = await c.body();
    if (!isDate(b.date)) throw new HttpError(400, 'badReq');
    let saved = 0, skipped = 0;
    const touched = [];
    for (const [id, st] of Object.entries(b.marks && typeof b.marks === 'object' ? b.marks : {}).slice(0, 300)) {
      const l = c.db.users[id];
      if (!l || l.role !== 'learner' || !canWrite(u, l) || !(st === '' || ATT.includes(st))) { skipped++; continue; }
      const att = { ...(l.data?.attendance || {}) };
      if (st === '') delete att[b.date]; else att[b.date] = st;
      mergeData(l, { attendance: sanitizers.attendance(att) }); touched.push(l); saved++;
    }
    await c.persist(...touched); // D1 batch 1회(40개씩)로 저장 — 무료 플랜의 '요청당 50 쿼리'를 넘지 않게
    return { saved, skipped };
  },
  // 스터디카페 입·퇴실: { date, time:'HH:MM', marks: { 학생id: 'in'|'out' } }. 퇴실하면 이용 시간이 학습 기록(log)에 더해진다.
  'POST /api/visits': async (c) => {
    const u = await c.needUser(); if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const b = await c.body();
    if (!isDate(b.date) || !/^\d{2}:\d{2}$/.test(b.time || '')) throw new HttpError(400, 'badReq');
    let saved = 0, skipped = 0;
    const touched = [];
    for (const [id, st] of Object.entries(b.marks && typeof b.marks === 'object' ? b.marks : {}).slice(0, 300)) {
      const l = c.db.users[id];
      if (!l || l.role !== 'learner' || !canWrite(u, l) || !['in', 'out'].includes(st)) { skipped++; continue; }
      const visits = [...(l.data?.visits || [])], open = visits.findLastIndex((v) => !v.out), clean = {};
      if (st === 'in') { if (open >= 0) { skipped++; continue; } visits.push({ date: b.date, in: b.time, out: '' }); }
      else {
        if (open < 0) { skipped++; continue; }
        const v = visits[open]; v.out = b.time;
        const mins = v.date === b.date ? (+b.time.slice(0, 2) * 60 + +b.time.slice(3)) - (+v.in.slice(0, 2) * 60 + +v.in.slice(3)) : 0;
        if (mins > 0) clean.log = sanitizers.log({ ...(l.data?.log || {}), [v.date]: ((l.data?.log || {})[v.date] || 0) + mins });
      }
      clean.visits = sanitizers.visits(visits); mergeData(l, clean); touched.push(l); saved++;
    }
    await c.persist(...touched); // 출결과 같은 이유로 한 번에 저장
    return { saved, skipped };
  },
  // 데이터 현황: 검사·상담·출결이 얼마나 쌓였는지 (관리자는 전체, 강사는 담당 학생)
  'GET /api/analytics': async (c) => {
    const u = await c.needUser(); if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const list = u.role === 'admin' ? Object.values(c.db.users).filter((x) => x.role === 'learner') : (u.links || []).map((id) => c.db.users[id]).filter((x) => x && x.role === 'learner');
    return analyticsOf(list);
  },
  // 연구·통계 동의(consent.research)한 학생만, 이름·학교·목표 없이 검사 점수만 내려준다.
  'GET /api/analytics/export': async (c) => {
    const u = await c.needUser(); if (u.role !== 'admin') throw new HttpError(403, 'forbidden');
    const rows = [];
    for (const l of Object.values(c.db.users).filter((x) => x.role === 'learner' && x.data?.consent?.research)) {
      const d = l.data || {}, r = { id: (await sha('anon:' + l.id)).slice(0, 10), group: d.profile?.group || '', orgType: d.profile?.orgType || '' };
      for (const id of SHARED_DEEP) { const last = d.deep?.[id]?.at(-1); r[id] = last ? { date: last.date, overall: last.overall, cat: last.cat, invalid: !!last.v?.length } : null; }
      r.sessions = (d.counsel || []).length; r.checkins = (d.checkins || []).length; r.gradeCount = (d.grades || []).length;
      rows.push(r);
    }
    return { rows };
  },
  'POST /api/chat': async (c) => {
    await limit(c, 'ai:' + c.ip, 30, 10 * 60000);
    const b = await c.body();
    const messages = (b.messages || []).slice(-20).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 4000) }));
    if (!messages.length || messages[0].role !== 'user') throw new HttpError(400, 'msgReq');
    const reply = await callClaude(c.env, systemPrompt(b.profile, c.lang), messages);
    return { reply: reply ?? M[c.lang].noKeyChat };
  },
  // ---- 강사/관리자: 학생 등록·활성화 ----
  'POST /api/students': async (c) => {
    const u = await c.needUser();
    if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const b = await c.body();
    const name = clipStr(b.name, 20);
    if (!name) throw new HttpError(400, 'nameReq');
    const track = trackForGroup(b.track, b.group);
    const profile = sanitizers.profile({ name, group: track === 'student' ? b.group : 'adult', track, services: b.services, school: b.school, note: b.note, orgType: b.orgType, className: b.className, startDate: b.startDate, endDate: b.endDate });
    const goal = sanitizers.goal({ type: b.goalType, label: b.goalLabel, date: b.goalDate });
    const l = newUser({ email: null, name, role: 'learner', track, managedBy: u.id, data: { profile, goal, consent: { wellbeing: true } } });
    if (track === 'korean') l.data.korean = sanitizers.korean({ purpose: b.purpose, targetLevel: b.targetLevel, weeklyHours: b.weeklyHours }); // 한국어 트랙: 학습 목적·목표 급수
    else if (track === 'adult') l.data.learner = sanitizers.learner({ focus: b.focus, weeklyHours: b.weeklyHours }); // 성인 트랙: 학습 분야·주당 목표 시간
    c.db.users[l.id] = l;
    const tid = u.role === 'teacher' ? u.id : c.db.users[b.teacherId]?.role === 'teacher' ? b.teacherId : null;
    if (tid) await assignTeacher(c, l.id, tid);
    await c.persist(l);
    return { id: l.id, shareCode: l.shareCode };
  },
  'POST /api/claim': async (c) => { // 강사가 등록한 학생이 본인 계정(이메일·비밀번호)을 만든다
    await limit(c, 'auth:' + c.ip, 20, 15 * 60000);
    const b = await c.body();
    const code = clipStr(b.code, 8).toUpperCase();
    const l = code && Object.values(c.db.users).find((x) => x.role === 'learner' && x.shareCode === code);
    if (!l) throw new HttpError(404, 'codeNotFound');
    if (l.email) throw new HttpError(400, 'notManaged');
    const email = clipStr(b.email, 100).toLowerCase(), password = String(b.password || '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'badEmail');
    if (password.length < 8) throw new HttpError(400, 'pwShort');
    if (userByEmail(c.db, email)) throw new HttpError(409, 'emailTaken');
    l.email = email; l.salt = randomHex(16); l.hash = await hashPw(password, l.salt, pwIterations(c.env));
    l.shareCode = newCode(); // 활성화 코드는 한 번만 쓸 수 있게 교체
    return { token: await issueToken(c, l.id), user: publicUser(l) };
  },
  // ---- 관리자: 강사 계정 관리 ----
  'GET /api/staff': async (c) => {
    const u = await c.needUser();
    if (u.role !== 'admin') throw new HttpError(403, 'adminOnly');
    return { staff: Object.values(c.db.users).filter(isStaff).map((s) => ({ id: s.id, name: s.name, email: s.email, role: s.role, students: s.role === 'teacher' ? (s.links || []).length : null })) };
  },
  'POST /api/staff': async (c) => {
    const u = await c.needUser();
    if (u.role !== 'admin') throw new HttpError(403, 'adminOnly');
    const b = await c.body();
    const email = clipStr(b.email, 100).toLowerCase(), password = String(b.password || ''), name = clipStr(b.name, 20);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'badEmail');
    if (password.length < 8) throw new HttpError(400, 'pwShort');
    if (!name) throw new HttpError(400, 'nameReq');
    if (!['teacher', 'admin'].includes(b.role)) throw new HttpError(400, 'roleBad');
    if (userByEmail(c.db, email)) throw new HttpError(409, 'emailTaken');
    const salt = randomHex(16);
    const s = newUser({ email, name, role: b.role, salt, hash: await hashPw(password, salt, pwIterations(c.env)) });
    c.db.users[s.id] = s;
    try { await c.persist(s); } catch (e) { if (/UNIQUE/i.test(String(e?.message))) { delete c.db.users[s.id]; throw new HttpError(409, 'emailTaken'); } throw e; }
    return { id: s.id };
  },
  // ---- 비밀번호 재설정: 이메일 대신 강사/관리자가 일회용 코드를 발급 ----
  'POST /api/reset': async (c) => {
    const b = await c.body();
    const email = clipStr(b.email, 100).toLowerCase();
    await limit(c, 'auth:' + c.ip, 20, 15 * 60000); await limit(c, 'reset:' + email, 6, 15 * 60000);
    const u = userByEmail(c.db, email), code = String(b.code || '').trim().toUpperCase();
    const ok = u && u.reset && u.reset.exp > Date.now() && code.length >= 8 && safeEqual(await sha(code), u.reset.hash);
    if (!ok) throw new HttpError(400, 'resetBad');
    if (String(b.password || '').length < 8) throw new HttpError(400, 'pwShort');
    u.salt = randomHex(16); u.hash = await hashPw(String(b.password), u.salt, pwIterations(c.env)); delete u.reset; // 코드는 한 번만 사용
    await dropSessions(c, u.id);
    return { token: await issueToken(c, u.id), user: publicUser(u) }; // issueToken 이 사용자 저장
  },
  'GET /api/accounts': async (c, url) => { // 관리자: 계정 찾기
    const u = await c.needUser();
    if (u.role !== 'admin') throw new HttpError(403, 'adminOnly');
    const q = clipStr(url.searchParams.get('q'), 40).toLowerCase();
    if (q.length < 2) return { accounts: [] };
    return { accounts: Object.values(c.db.users).filter((x) => x.email && (x.email.includes(q) || String(x.name).toLowerCase().includes(q))).slice(0, 20).map((x) => ({ id: x.id, name: x.name, email: x.email, role: x.role })) };
  },
  // ---- 계통 진단고사: 초1~고3 국·영·수 + 선택 과학·사회 ----
  'POST /api/diag/start': async (c) => {
    const u = await c.needUser();
    await limit(c, 'diag:' + u.id, 80, 10 * 60000);
    const b = await c.body();
    const learner = diagTarget(c.db, u, b);
    if (!learner || learner.role !== 'learner') throw new HttpError(403, 'learnerOnly');
    const lTrack = trackOf(learner);
    if (!usesGrade(lTrack)) throw new HttpError(403, lTrack === 'korean' ? 'koreanNoExam' : 'adultNoExam'); // 학년(초1~고3) 진단고사는 학생 트랙 전용
    return diag.start({ store: c.store, learnerId: learner.id, subject: str(b.subject, 8), startGrade: str(b.startGrade, 4), maxRise: clampInt(b.maxRise, 0, 4, undefined) });
  },
  'POST /api/diag/answer': async (c) => {
    const u = await c.needUser();
    await limit(c, 'diag:' + u.id, 400, 10 * 60000);
    const b = await c.body();
    const id = str(b.sessionId, 40), s = id ? await c.store.getDiag(id) : null;
    if (!s) throw new HttpError(404, 'diagNotFound');
    const learner = c.db.users[s.learnerId];
    if (!learner || !canWrite(u, learner)) throw new HttpError(403, 'forbidden');
    const out = await diag.answer({ store: c.store, sessionId: id, choice: clampInt(b.choice, 0, 3, -1) });
    if (out.record) await storeData(c, learner, { exam: sanitizers.exam([...(learner.data?.exam || []), out.record]) });
    return { session: out.session, question: out.question, feedback: out.feedback, decided: out.decided, done: out.done, result: out.result, record: out.record };
  },
  'GET /api/diag/results': async (c, url) => { // 과목별 최신 결과 + 전체 기록(최신순)
    const u = await c.needUser();
    const id = str(url.searchParams.get('learnerId'), 40);
    const l = id ? learnerOr404(c.db, u, id) : (u.role === 'learner' ? u : null);
    if (!l) throw new HttpError(403, 'forbidden');
    const exam = (l.data?.exam || []).slice().reverse();
    const latest = {};
    for (const r of exam) if (!latest[r.subject]) latest[r.subject] = r;
    return { learner: { id: l.id, name: l.name }, exam, latest };
  },
  // ---- 한국어 레벨테스트: 입문 + TOPIK 1~6급 (베트남어 병기) ----
  'POST /api/klt/start': async (c) => {
    const u = await c.needUser();
    await limit(c, 'klt:' + u.id, 40, 10 * 60000);
    const b = await c.body();
    const learner = diagTarget(c.db, u, b);
    if (!learner || learner.role !== 'learner') throw new HttpError(403, 'learnerOnly');
    if (!usesKlt(trackOf(learner))) throw new HttpError(403, 'adultNoKlt'); // 한국어 레벨테스트는 한국어 트랙 중심(성인 트랙은 제외)
    return klt.start({ store: c.store, learnerId: learner.id, startLevel: str(b.startLevel, 4) });
  },
  'POST /api/klt/answer': async (c) => {
    const u = await c.needUser();
    await limit(c, 'klt:' + u.id, 200, 10 * 60000);
    const b = await c.body();
    const id = str(b.sessionId, 40), s = id ? await c.store.getDiag(id) : null;
    if (!s || s.kind !== 'klt') throw new HttpError(404, 'kltNotFound');
    const learner = c.db.users[s.learnerId];
    if (!learner || !canWrite(u, learner)) throw new HttpError(403, 'forbidden');
    const out = await klt.answer({ store: c.store, sessionId: id, choice: clampInt(b.choice, 0, 3, -1) });
    if (out.record) await storeData(c, learner, { klt: sanitizers.klt([...(learner.data?.klt || []), out.record]) });
    return { session: out.session, question: out.question, feedback: out.feedback, decided: out.decided, done: out.done, result: out.result, record: out.record };
  },
  'GET /api/klt/results': async (c, url) => { // 최신순 기록 + 최신 결과
    const u = await c.needUser();
    const id = str(url.searchParams.get('learnerId'), 40);
    const l = id ? learnerOr404(c.db, u, id) : (u.role === 'learner' ? u : null);
    if (!l) throw new HttpError(403, 'forbidden');
    const list = (l.data?.klt || []).slice().reverse();
    return { learner: { id: l.id, name: l.name }, klt: list, latest: list[0] || null };
  },
  'POST /api/schedule': async (c) => { await limit(c, 'ai:' + c.ip, 30, 10 * 60000); return c.ai.makeSchedule(await c.body(), c.lang); },
  'POST /api/courseguide': async (c) => { await limit(c, 'ai:' + c.ip, 30, 10 * 60000); return c.ai.makeCourseGuide(await c.body(), c.lang); },
  'POST /api/testdetail': async (c) => { await limit(c, 'ai:' + c.ip, 30, 10 * 60000); return c.ai.makeTestDetail(await c.body(), c.lang); },
  'POST /api/diagnosis': async (c) => { await limit(c, 'ai:' + c.ip, 20, 10 * 60000); return c.ai.makeDiagnosis(await c.body(), c.lang); },
  'POST /api/plan': async (c) => { await limit(c, 'ai:' + c.ip, 30, 10 * 60000); return makePlan(c.env, await c.body(), c.lang); },
  'POST /api/quiz': async (c) => { await limit(c, 'ai:' + c.ip, 30, 10 * 60000); return makeQuiz(c.env, await c.body(), c.lang); },
};

// ---------- 경로 매개변수 라우트 (/api/students/:id ...) ----------
const paramRoutes = [
  // 계통 진단고사: 응시 도중 화면을 다시 열 때 진행 상태와 현재 문항
  ['GET', /^\/api\/diag\/session\/([\w-]+)$/, async (c, url, [id]) => {
    const u = await c.needUser(), s = await c.store.getDiag(id);
    if (!s) throw new HttpError(404, 'diagNotFound');
    const l = c.db.users[s.learnerId];
    if (!l || !canRead(u, l)) throw new HttpError(403, 'forbidden');
    return diag.resume({ store: c.store, sessionId: id });
  }],
  // 한국어 레벨테스트: 응시 도중 화면을 다시 열 때
  ['GET', /^\/api\/klt\/session\/([\w-]+)$/, async (c, url, [id]) => {
    const u = await c.needUser(), s = await c.store.getDiag(id);
    if (!s || s.kind !== 'klt') throw new HttpError(404, 'kltNotFound');
    const l = c.db.users[s.learnerId];
    if (!l || !canRead(u, l)) throw new HttpError(403, 'forbidden');
    return klt.resume({ store: c.store, sessionId: id });
  }],
  // 등록 기간: 종료일 연장(extendDays) / 직접 지정(endDate) / 상태(재원·휴원·퇴원) 변경
  ['POST', /^\/api\/students\/([\w-]+)\/period$/, async (c, url, [id]) => {
    const u = await c.needUser(); if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const l = learnerOr404(c.db, u, id, true), b = await c.body(), today = isDate(b.today) ? b.today : dayKey(new Date());
    const prof = { ...(l.data?.profile || { name: l.name }) };
    if (b.extendDays) {
      const base = (prof.endDate || prof.passEnd) && (prof.endDate || prof.passEnd) >= today ? (prof.endDate || prof.passEnd) : today, d = new Date(base + 'T00:00:00');
      d.setDate(d.getDate() + intIn(b.extendDays, 1, 730, 30)); prof.endDate = dayKey(d); prof.status = 'active';
    } else if ('endDate' in b) prof.endDate = isDate(b.endDate) ? b.endDate : '';
    if (ENROLL.includes(b.status)) prof.status = b.status;
    delete prof.passEnd;
    const clean = sanitizers.profile(prof); await storeData(c, l, { profile: clean });
    return { endDate: clean.endDate, status: clean.status };
  }],
  ['DELETE', /^\/api\/courses\/([\w-]+)$/, async (c, url, [id]) => {
    const u = await c.needUser(); if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const list = c.db.kv.courses || [], item = list.find((x) => x.id === id);
    if (!item) throw new HttpError(404, 'notFound');
    if (!(u.role === 'admin' || item.by === u.id)) throw new HttpError(403, 'forbidden');
    const courses = list.filter((x) => x.id !== id); await c.saveKv('courses', courses);
    return { courses };
  }],
  ['POST', /^\/api\/feedback\/([\w-]+)\/done$/, async (c, url, [id]) => { // 처리 완료 표시 토글 (관리자)
    const u = await c.needUser(); if (u.role !== 'admin') throw new HttpError(403, 'forbidden');
    const list = c.db.kv.feedback || [], f = list.find((x) => x.id === id);
    if (!f) throw new HttpError(404, 'notFound');
    f.done = !f.done; await c.saveKv('feedback', list); return { done: f.done };
  }],
  ['POST', /^\/api\/students\/([\w-]+)\/snooze$/, async (c, url, [id]) => {
    const u = await c.needUser(); if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const l = learnerOr404(c.db, u, id, true), b = await c.body(), days = intIn(b.days, 0, 14, 3);
    const until = days ? dayKey(new Date(Date.now() + days * 86400000)) : '';
    await storeData(c, l, { profile: sanitizers.profile({ ...(l.data?.profile || { name: l.name }), snoozeUntil: until }) });
    return { snoozeUntil: until };
  }],
  ['POST', /^\/api\/students\/([\w-]+)\/messages$/, async (c, url, [id]) => { // 학습자 본인 ↔ 담당 강사/관리자 (보호자는 불가)
    const u = await c.needUser(), l = learnerOr404(c.db, u, id, true);
    if (!(u.id === l.id || isStaff(u))) throw new HttpError(403, 'forbidden');
    await limit(c, 'msg:' + u.id, isStaff(u) ? 300 : 30, 10 * 60000);
    const text = clipStr((await c.body()).text, 500);
    if (!text) throw new HttpError(400, 'msgEmpty');
    const msgs = [...(l.data?.messages || []), { id: crypto.randomUUID(), at: new Date().toISOString(), from: u.id === l.id ? 'learner' : 'staff', name: u.name, text }].slice(-200);
    l.data = { ...l.data, messages: msgs };
    await c.persist(l);
    return { messages: msgs };
  }],
  ['POST', /^\/api\/students\/([\w-]+)\/counsel$/, async (c, url, [id]) => { // 강사 전용 상담일지
    const u = await c.needUser();
    if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const l = learnerOr404(c.db, u, id, true), b = await c.body();
    const text = clipStr(b.text, 1000);
    if (!text) throw new HttpError(400, 'noNote');
    const extra = sanitizers.counsel([{ id: 'x', text: 'x', topic: b.topic, next: b.next, actions: b.actions }])[0];
    const entry = { id: crypto.randomUUID(), date: isDate(b.date) ? b.date : dayKey(new Date()), at: new Date().toISOString(), by: u.name, byId: u.id, text, topic: extra.topic, next: extra.next, actions: extra.actions };
    const list = [...(l.data?.counsel || []), entry].slice(-300);
    l.data = { ...l.data, counsel: list };
    await c.persist(l);
    return { counsel: list };
  }],
  ['DELETE', /^\/api\/students\/([\w-]+)\/counsel\/([\w-]+)$/, async (c, url, [id, cid]) => {
    const u = await c.needUser();
    if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const l = learnerOr404(c.db, u, id, true), cur = l.data?.counsel || [], e = cur.find((x) => x.id === cid);
    if (!e) throw new HttpError(404, 'notFound');
    if (u.role !== 'admin' && e.byId !== u.id) throw new HttpError(403, 'forbidden'); // 본인이 쓴 기록만 (관리자는 모두)
    const list = cur.filter((x) => x.id !== cid);
    l.data = { ...l.data, counsel: list };
    await c.persist(l);
    return { counsel: list };
  }],
  ['GET', /^\/api\/students\/([\w-]+)$/, async (c, url, [id]) => {
    const u = await c.needUser(), l = learnerOr404(c.db, u, id);
    const t = teacherOf(c.db, l.id);
    return { user: { id: l.id, name: l.name, managed: !l.email, track: trackOf(l), shareCode: isStaff(u) ? l.shareCode : undefined, parentToken: isStaff(u) && hasParentLink(trackOf(l)) ? l.parentToken : undefined }, data: maskTrackData(dataFor(u, l), trackOf(l)), teacher: t ? { id: t.id, name: t.name } : null, canWrite: canWrite(u, l) };
  }],
  ['PUT', /^\/api\/students\/([\w-]+)\/data$/, async (c, url, [id]) => {
    const u = await c.needUser();
    if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const l = learnerOr404(c.db, u, id, true);
    const b = await c.body();
    const allowed = CLIENT_KEYS.filter((k) => k !== 'chat' && !(l.email && k === 'consent')); // 본인 계정 학생의 동의 설정은 강사가 바꿀 수 없다
    const clean = sanitizeData(b.data, allowed);
    if ('deep' in clean && !l.data?.consent?.wellbeing) { // 정서웰빙 기록은 동의 없이는 강사 화면에 없으므로, 저장 시 기존 값을 그대로 보존
      const prev = l.data?.deep?.wellbeing;
      if (prev) clean.deep.wellbeing = prev; else delete clean.deep.wellbeing;
    }
    await storeData(c, l, stripHiddenProfile(clean, trackOf(l), l.data?.profile));
    return { ok: true };
  }],
  ['PUT', /^\/api\/students\/([\w-]+)\/meta$/, async (c, url, [id]) => { // 담당 강사 배정 (관리자)
    const u = await c.needUser();
    if (u.role !== 'admin') throw new HttpError(403, 'adminOnly');
    const l = learnerOr404(c.db, u, id);
    const b = await c.body();
    const t = c.db.users[b.teacherId];
    if (b.teacherId === '') await unassignTeacher(c, l.id);
    else if (t && t.role === 'teacher') await assignTeacher(c, l.id, t.id);
    else throw new HttpError(400, 'roleBad');
    return { ok: true };
  }],
  ['POST', /^\/api\/students\/([\w-]+)\/parent-link$/, async (c, url, [id]) => { // 강사·관리자: 학부모 공유 링크 발급(재발급 시 이전 링크는 무효)
    const u = await c.needUser(); if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const l = learnerOr404(c.db, u, id, true);
    if (!hasParentLink(trackOf(l))) throw new HttpError(400, trackOf(l) === 'korean' ? 'koreanNoParent' : 'adultNoParent'); // 학부모 링크는 학생 트랙에만 있다
    const token = randomHex(24);
    l.parentToken = token; await c.persist(l);
    return { token };
  }],
  ['DELETE', /^\/api\/students\/([\w-]+)\/parent-link$/, async (c, url, [id]) => {
    const u = await c.needUser(); if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const l = learnerOr404(c.db, u, id, true);
    delete l.parentToken; await c.persist(l);
    return { ok: true };
  }],
  ['DELETE', /^\/api\/students\/([\w-]+)$/, async (c, url, [id]) => {
    const u = await c.needUser();
    if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    const l = learnerOr404(c.db, u, id, true);
    if (l.email) { u.links = (u.links || []).filter((x) => x !== id); await c.persist(u); return { ok: true, unlinked: true }; } // 본인 계정은 삭제하지 않고 연결만 해제
    await dropSessions(c, l.id); await removeUserEverywhere(c, l.id);
    return { ok: true };
  }],
  ['POST', /^\/api\/users\/([\w-]+)\/reset-code$/, async (c, url, [id]) => { // 관리자: 누구든 / 강사: 담당 학생만
    const u = await c.needUser(), t = c.db.users[id];
    if (!isStaff(u)) throw new HttpError(403, 'staffOnly');
    if (!t) throw new HttpError(404, 'notFound');
    if (u.role === 'teacher' && !canWrite(u, t)) throw new HttpError(403, 'forbidden');
    if (!t.email || t.id === u.id) throw new HttpError(400, 'noReset');
    const code = randomHex(6).replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase().padEnd(8, 'X');
    t.reset = { hash: await sha(code), exp: Date.now() + 24 * 3600 * 1000 };
    await c.persist(t);
    return { code, name: t.name, expiresHours: 24 };
  }],
  ['PUT', /^\/api\/staff\/([\w-]+)$/, async (c, url, [id]) => {
    const u = await c.needUser();
    if (u.role !== 'admin') throw new HttpError(403, 'adminOnly');
    const t = c.db.users[id];
    if (!t || !isStaff(t)) throw new HttpError(404, 'notFound');
    const b = await c.body();
    if (b.role && b.role !== t.role) {
      if (!['teacher', 'admin'].includes(b.role)) throw new HttpError(400, 'roleBad');
      if (t.role === 'admin' && adminCount(c.db) <= 1) throw new HttpError(400, 'lastAdmin');
      if (b.role === 'teacher') t.links = t.links || [];
      t.role = b.role;
    }
    if (b.name !== undefined) { const n = clipStr(b.name, 20); if (!n) throw new HttpError(400, 'nameReq'); t.name = n; }
    if (b.password) {
      if (String(b.password).length < 8) throw new HttpError(400, 'pwShort');
      t.salt = randomHex(16); t.hash = await hashPw(String(b.password), t.salt, pwIterations(c.env)); await dropSessions(c, t.id);
    }
    await c.persist(t);
    return { ok: true };
  }],
  ['DELETE', /^\/api\/staff\/([\w-]+)$/, async (c, url, [id]) => {
    const u = await c.needUser();
    if (u.role !== 'admin') throw new HttpError(403, 'adminOnly');
    const t = c.db.users[id];
    if (!t || !isStaff(t)) throw new HttpError(404, 'notFound');
    if (t.id === u.id) throw new HttpError(400, 'selfDelete');
    if (t.role === 'admin' && adminCount(c.db) <= 1) throw new HttpError(400, 'lastAdmin');
    await dropSessions(c, t.id); await removeUserEverywhere(c, t.id); // 담당 학생은 삭제되지 않고 '미배정'이 된다
    return { ok: true };
  }],
];

// ---------- 응답 ----------
function applyHeaders(headers, env, url) {
  for (const [k, v] of Object.entries(SEC_HEADERS)) headers.set(k, v);
  if (isBeta(env)) headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (url.protocol === 'https:') headers.set('Strict-Transport-Security', 'max-age=15552000');
  return headers;
}

function jsonResponse(data, status, env, url, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: applyHeaders(new Headers({ 'Content-Type': 'application/json; charset=utf-8', ...extra }), env, url) });
}

function errorResponse(e, env, url, request) {
  const code = e instanceof HttpError ? e.code : 500;
  if (code === 500) console.error(e && (e.stack || e.message || e));
  const m = M[langOf(request)];
  const message = code === 500 ? m.serverErr : (e.raw || m[e.key] || e.message);
  return jsonResponse({ error: message }, code, env, url);
}

async function handleApi(request, env, url) {
  const store = createStore(env);
  if (url.pathname === '/healthz' && request.method === 'GET') {
    await env.DB.prepare('SELECT 1 AS ok').first(); // D1 바인딩이 실제로 응답하는지까지만 확인(전체 로드 없이)
    return jsonResponse({ ok: true, storage: store.kind }, 200, env, url);
  }
  const db = await store.load();
  const c = makeCtx({ request, env, store, db, url });
  await ensureBootstrap(c);
  let handler = routes[`${request.method} ${url.pathname}`], params = [];
  if (!handler) {
    for (const [method, re, fn] of paramRoutes) {
      const m = request.method === method && url.pathname.match(re);
      if (m) { handler = fn; params = m.slice(1); break; }
    }
  }
  if (handler) {
    const out = await handler(c, url, params);
    if (out && out.__raw) return new Response(out.__raw.body, { status: out.__raw.status, headers: applyHeaders(new Headers(out.__raw.headers), env, url) });
    return jsonResponse(out, 200, env, url);
  }
  if (url.pathname.startsWith('/api/')) return new Response(null, { status: 404, headers: applyHeaders(new Headers(), env, url) });
  return null;
}

async function serveAsset(request, env, url) {
  if (!env.ASSETS) return new Response('Not found', { status: 404, headers: applyHeaders(new Headers({ 'Content-Type': 'text/plain; charset=utf-8' }), env, url) });
  const res = await env.ASSETS.fetch(request);
  const headers = new Headers(res.headers);
  if (url.pathname.endsWith('.webmanifest')) headers.set('Content-Type', 'application/manifest+json');
  applyHeaders(headers, env, url);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/healthz' || url.pathname.startsWith('/api/')) {
        const out = await handleApi(request, env, url);
        if (out) return out;
      }
      return await serveAsset(request, env, url);
    } catch (e) {
      return errorResponse(e, env, url, request);
    }
  },
};
