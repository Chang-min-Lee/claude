// 학습 트랙(학생 student / 성인 adult) 2트랙 분리: 규칙 단위 테스트 + 서버 API 테스트 + D1/미리보기 정합성 검사
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { sanitizers, TRACKS, ADULT_PURPOSES, CLIENT_KEYS } = require('../lib/sanitize');
const TRACK = require('../lib/track');

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

describe('트랙 규칙(lib/track.js)과 검증(sanitize.js)', () => {
  test('트랙 값은 student/adult 두 가지이고, 비어 있으면 학생으로 본다', () => {
    assert.deepEqual(TRACKS, ['student', 'adult']);
    assert.equal(TRACK.trackOf({}), 'student');
    assert.equal(TRACK.trackOf(null), 'student');
    assert.equal(TRACK.trackOf({ track: 'adult' }), 'adult');
    assert.equal(TRACK.trackOf({ track: 'nope' }), 'student');
    assert.equal(TRACK.trackOf({ data: { profile: { track: 'adult' } } }), 'adult'); // 로그인 전 체험 값
    assert.equal(TRACK.trackOf({ track: 'student', data: { profile: { track: 'adult' } } }), 'student'); // 계정 값이 우선
    assert.equal(TRACK.isAdult({ track: 'adult' }), true);
    assert.equal(TRACK.trackOfBody({ track: 'adult' }), 'adult');
    assert.equal(TRACK.trackOfBody({}), 'student');
    assert.equal(TRACK.trackForGroup('', 'adult'), 'adult');
    assert.equal(TRACK.trackForGroup('', 'high'), 'student');
    assert.equal(TRACK.trackForGroup('student', 'adult'), 'student');
  });

  test('트랙 전환은 학년·학부모 값을 지우지 않고, 나이 구분만 맞춘다', () => {
    const u = { track: 'student', data: { profile: { name: 'Mai', group: 'middle', grade: 'm2', parentName: 'Mẹ', parentPhone: '010' } } };
    TRACK.applyTrack(u, 'adult');
    assert.equal(u.track, 'adult');
    assert.equal(u.data.profile.group, 'adult');
    assert.equal(u.data.profile.grade, 'm2'); // 보존(숨기기만)
    assert.equal(u.data.profile.parentName, 'Mẹ');
    TRACK.applyTrack(u, 'student');
    assert.equal(u.data.profile.group, 'middle'); // 학년에서 되살림
    assert.equal(u.data.profile.grade, 'm2');
  });

  test('성인 트랙 응답에서 학년·학부모 항목을 내리지 않고, 저장도 막는다', () => {
    const data = { profile: { name: 'Hương', group: 'adult', grade: 'm2', parentName: 'Mẹ', parentPhone: '010' }, tasks: [] };
    const out = TRACK.maskAdultData(data, 'adult');
    assert.equal(out.profile.grade, undefined);
    assert.equal(out.profile.parentName, undefined);
    assert.equal(out.profile.parentPhone, undefined);
    assert.equal(out.profile.name, 'Hương');
    assert.equal(data.profile.grade, 'm2'); // 원본은 그대로
    assert.deepEqual(TRACK.maskAdultData(data, 'student'), data); // 학생 트랙은 그대로
    const clean = TRACK.stripAdultProfile({ profile: { name: 'Hương', grade: 'm2', parentName: 'Mẹ' } }, 'adult');
    assert.equal(clean.profile.grade, undefined);
    assert.equal(clean.profile.parentName, undefined);
    // 이미 저장해 둔 값은 지우지 않고 살려 둔다(트랙을 되돌리면 복구)
    const kept = TRACK.stripAdultProfile({ profile: { name: 'Hương', grade: 'm3' } }, 'adult', { grade: 'm2', parentPhone: '010' });
    assert.equal(kept.profile.grade, 'm2');
    assert.equal(kept.profile.parentPhone, '010');
    assert.equal(TRACK.stripAdultProfile({ profile: { grade: 'm2' } }, 'student').profile.grade, 'm2');
  });

  test('성인 학습 설정(목적·목표 급수·주당 시간) 검증과 기본값', () => {
    assert.deepEqual(ADULT_PURPOSES, ['topik', 'study', 'work', 'daily', 'other']);
    const d = sanitizers.adult({});
    assert.equal(d.purpose, 'topik');
    assert.equal(d.targetLevel, 't3');
    assert.equal(d.weeklyHours, 5);
    const a = sanitizers.adult({ purpose: 'work', targetLevel: 't5', weeklyHours: 99 });
    assert.equal(a.purpose, 'work'); assert.equal(a.targetLevel, 't5'); assert.equal(a.weeklyHours, 40);
    assert.equal(sanitizers.adult({ purpose: 'x' }).purpose, 'topik');
    assert.equal(sanitizers.adult({ targetLevel: 'x' }).targetLevel, 't3');
    assert.ok(CLIENT_KEYS.includes('adult'), 'adult 키는 클라이언트 저장 대상');
    assert.equal(sanitizers.profile({ track: 'adult' }).track, 'adult');
    assert.equal(sanitizers.profile({ track: 'x' }).track, '');
  });
});

// ---------- 서버 API ----------
let server, dataDir, base;
async function startServer() {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'track-'));
  const port = 4500 + Math.floor(Math.random() * 200);
  base = `http://127.0.0.1:${port}`;
  server = spawn('node', ['server.js'], { env: { ...process.env, PORT: port, DATA_DIR: dataDir, ANTHROPIC_API_KEY: '', ADMIN_EMAIL: 'admin@track.co', ADMIN_PASSWORD: 'adminpassword1' }, stdio: 'pipe' });
  for (let i = 0; i < 80; i++) { try { await fetch(base + '/healthz'); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  throw new Error('server did not start');
}
const req = (method, p, body, token, lang) => fetch(base + p, { method, headers: { 'content-type': 'application/json', ...(lang ? { 'x-lang': lang } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  .then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
const post = (p, body, token, lang) => req('POST', p, body, token, lang);
const put = (p, body, token) => req('PUT', p, body, token);
const get = (p, token) => req('GET', p, undefined, token);

describe('트랙별 API: 진입·숨김·진단·학부모 링크', () => {
  let stu, adult, admin, adultStu, kidStu;
  before(async () => {
    await startServer();
    const tag = Date.now();
    stu = (await post('/api/signup', { email: `stu${tag}@t.co`, password: 'password1', name: '학생' })).token;
    adult = (await post('/api/signup', { email: `ad${tag}@t.co`, password: 'password1', name: 'Mai', track: 'adult' })).token;
    admin = (await post('/api/login', { email: 'admin@track.co', password: 'adminpassword1' })).token; // 서버가 만든 관리자
    adultStu = (await post('/api/students', { name: 'Hương', track: 'adult', purpose: 'work', targetLevel: 't4', weeklyHours: 6 }, admin)).id;
    kidStu = (await post('/api/students', { name: '학생2', group: 'high' }, admin)).id;
  });
  after(() => { server.kill(); fs.rmSync(dataDir, { recursive: true, force: true }); });

  test('가입할 때 고른 트랙이 계정에 남고, 트랙을 안 고르면 학생이다', async () => {
    assert.equal((await get('/api/me', stu)).user.track, 'student');
    assert.equal((await get('/api/me', adult)).user.track, 'adult');
  });

  test('성인 트랙: 학습 목적·목표 급수가 저장되고, 학년·학부모 값은 API로 내려가지 않는다', async () => {
    const p = await put('/api/data', { data: { profile: { name: 'Mai', group: 'adult', grade: 'm2', parentName: 'Mẹ', parentPhone: '010-0000' }, adult: { purpose: 'work', targetLevel: 't5', weeklyHours: 7 } } }, adult);
    assert.equal(p.status, 200);
    const me = await get('/api/me', adult);
    assert.equal(me.data.adult.purpose, 'work');
    assert.equal(me.data.adult.targetLevel, 't5');
    assert.equal(me.data.adult.weeklyHours, 7);
    assert.equal(me.data.profile.grade, undefined, '성인 트랙 응답에 학년이 없어야 한다');
    assert.equal(me.data.profile.parentName, undefined);
    assert.equal(me.data.profile.parentPhone, undefined);
    const ex = await get('/api/export', adult);
    assert.equal(ex.account.track, 'adult');
    assert.equal(ex.data.profile.grade, undefined);
  });

  test('성인 트랙은 학년 진단고사를 열 수 없고, 한국어 레벨테스트는 열린다', async () => {
    const d = await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, adult);
    assert.equal(d.status, 403);
    assert.match(d.error, /성인 트랙/);
    const dv = await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, adult, 'vi');
    assert.match(dv.error, /người lớn/);
    const k = await post('/api/klt/start', {}, adult);
    assert.equal(k.status, 200);
    assert.equal(k.session.kind, 'klt');
  });

  test('학생 트랙은 학년 진단고사를 쓰고, 학부모 공유 링크를 만들 수 있다', async () => {
    const d = await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, stu);
    assert.equal(d.status, 200);
    assert.ok(d.session.id && d.question.choices.length === 4);
    const k = await post('/api/klt/start', {}, stu); // 기존 학생 계정의 레벨테스트 응시는 계속 허용(하위 호환)
    assert.equal(k.status, 200);
    const link = await post(`/api/students/${kidStu}/parent-link`, {}, admin);
    assert.equal(link.status, 200);
    const pv = await get('/api/parent?t=' + link.token);
    assert.equal(pv.status, 200);
  });

  test('성인 트랙에는 학부모 공유 링크가 없다', async () => {
    const link = await post(`/api/students/${adultStu}/parent-link`, {}, admin);
    assert.equal(link.status, 400);
    assert.match(link.error, /학부모/);
    const self = await post(`/api/students/${adultStu}/parent-link`, {}, adult); // 학습자 본인은 애초에 발급 권한이 없다
    assert.equal(self.status, 403);
  });

  test('트랙을 바꾸면 메뉴·API가 따라 바뀌고, 학년 값은 되돌리면 다시 보인다', async () => {
    const s = (await post('/api/signup', { email: `sw${Date.now()}@t.co`, password: 'password1', name: '전환', track: 'student' })).token;
    await put('/api/data', { data: { profile: { name: '전환', group: 'middle', grade: 'm2' } } }, s);
    assert.equal((await get('/api/me', s)).data.profile.grade, 'm2');
    const toAdult = await post('/api/track', { track: 'adult' }, s);
    assert.equal(toAdult.track, 'adult');
    const meA = await get('/api/me', s);
    assert.equal(meA.user.track, 'adult');
    assert.equal(meA.data.profile.grade, undefined);
    assert.equal((await post('/api/diag/start', { subject: 'kor', startGrade: 'm1' }, s)).status, 403);
    const back = await post('/api/track', { track: 'student' }, s);
    assert.equal(back.track, 'student');
    const meS = await get('/api/me', s);
    assert.equal(meS.user.track, 'student');
    assert.equal(meS.data.profile.grade, 'm2', '학년 값은 지워지지 않고 돌아온다');
    // 성인 상태로 저장해도 학년이 지워지지 않는다
    await post('/api/track', { track: 'adult' }, s);
    await put('/api/data', { data: { profile: { name: '전환', group: 'adult' } } }, s);
    await post('/api/track', { track: 'student' }, s);
    assert.equal((await get('/api/me', s)).data.profile.grade, 'm2', '성인 상태 저장 후에도 학년 보존');
    assert.equal((await post('/api/diag/start', { subject: 'kor', startGrade: 'm2' }, s)).status, 200);
    assert.equal((await post('/api/track', { track: 'nope' }, s)).status, 400);
  });

  test('강사가 등록한 성인 수강생은 목록에서 트랙이 구분되고, 학부모 링크·학년 진단이 막힌다', async () => {
    const dash = await get('/api/dashboard?today=' + today(), admin);
    const row = dash.learners.find((l) => l.id === adultStu);
    assert.equal(row.track, 'adult');
    assert.equal(row.group, 'adult');
    assert.equal((await post(`/api/students/${adultStu}/parent-link`, {}, admin)).status, 400);
    assert.equal((await post('/api/diag/start', { learnerId: adultStu, subject: 'math', startGrade: 'm1' }, admin)).status, 403);
    const one = await get('/api/students/' + adultStu, admin);
    assert.equal(one.user.track, 'adult');
    assert.equal(one.data.adult.purpose, 'work');
    assert.equal(one.data.adult.targetLevel, 't4');
    assert.equal(one.user.parentToken, undefined);
    assert.equal((await get('/api/students/' + kidStu, admin)).user.track, 'student');
  });
});

describe('D1(Worker)·스키마·미리보기 정합성', () => {
  test('Worker 는 Node 와 같은 트랙 규칙 모듈을 쓰고, 두 서버 모두 같은 가드가 있다', () => {
    const w = fs.readFileSync(path.join(__dirname, '..', 'src', 'worker.js'), 'utf8');
    assert.match(w, /from '\.\.\/lib\/track\.js'/);
    for (const k of ['trackOf', 'trackOfBody', 'trackForGroup', 'applyTrack', 'maskAdultData', 'stripAdultProfile']) assert.ok(w.includes(k), 'worker: ' + k);
    for (const k of ['adultNoExam', 'adultNoParent', 'trackBad', "'POST /api/track'"]) assert.ok(w.includes(k), 'worker: ' + k);
    const s = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    for (const k of ['adultNoExam', 'adultNoParent', 'trackBad', "'POST /api/track'"]) assert.ok(s.includes(k), 'server: ' + k);
    const copy = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'sanitize.js'), 'utf8');
    assert.ok(copy.includes('ADULT_PURPOSES') && copy.includes('adult(a)'), 'src/lib/sanitize.js 복사본도 같은 검증');
  });

  test('schema.sql 은 기존 테이블을 건드리지 않고 트랙 저장 위치를 문서화한다', () => {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
    assert.match(sql, /user\.track/);
    assert.match(sql, /data\.adult/);
    assert.ok(!/ALTER TABLE/i.test(sql), '기존 D1 테이블에 ALTER 를 하지 않는다');
  });

  test('미리보기 HTML 에 학생·성인 트랙 체험이 들어 있다', () => {
    const p = path.join(__dirname, '..', 'preview', 'preview.html');
    if (!fs.existsSync(p)) return; // 빌드 전에는 검사하지 않는다
    const html = fs.readFileSync(p, 'utf8');
    for (const k of ['data-track', 'function demoTrack', 'renderHomeAdult', 'adult_roadmap', 'roster_track_adult', 'track_choose']) assert.ok(html.includes(k), 'preview: ' + k);
  });
});
