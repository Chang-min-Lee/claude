// 학습 트랙(학생 student / 성인 adult / 한국어 korean) 3트랙 분리: 규칙 단위 테스트 + 서버 API 테스트 + D1/미리보기 정합성 검사
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { sanitizers, TRACKS, KOREAN_PURPOSES, ADULT_FOCUS, CLIENT_KEYS } = require('../lib/sanitize');
const TRACK = require('../lib/track');

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

describe('트랙 규칙(lib/track.js)과 검증(sanitize.js)', () => {
  test('트랙 값은 student/adult/korean 세 가지이고, 비어 있으면 학생으로 본다', () => {
    assert.deepEqual(TRACKS, ['student', 'adult', 'korean']);
    assert.equal(TRACK.trackOf({}), 'student');
    assert.equal(TRACK.trackOf(null), 'student');
    assert.equal(TRACK.trackOf({ track: 'adult' }), 'adult');
    assert.equal(TRACK.trackOf({ track: 'korean' }), 'korean');
    assert.equal(TRACK.trackOf({ track: 'nope' }), 'student');
    assert.equal(TRACK.trackOf({ data: { profile: { track: 'korean' } } }), 'korean'); // 계정 이전(옛 저장·미리보기) 값
    assert.equal(TRACK.trackOf({ track: 'student', data: { profile: { track: 'korean' } } }), 'student'); // 계정 값이 우선
    assert.equal(TRACK.trackOfBody({ track: 'korean' }), 'korean');
    assert.equal(TRACK.trackOfBody({}), 'student');
    assert.equal(TRACK.trackForGroup('korean', 'high'), 'korean');
    assert.equal(TRACK.trackForGroup('', 'adult'), 'adult');
    assert.equal(TRACK.trackForGroup('', 'high'), 'student');
    assert.equal(TRACK.trackForGroup('nope', 'adult'), 'adult');
  });

  test('트랙별로 쓰는 기능이 갈린다: 학년·학부모·교과 진단은 학생, 레벨테스트는 한국어', () => {
    assert.equal(TRACK.usesGrade('student'), true);
    assert.equal(TRACK.usesGrade('adult'), false);
    assert.equal(TRACK.usesGrade('korean'), false);
    assert.equal(TRACK.hasParentLink('student'), true);
    assert.equal(TRACK.hasParentLink('adult'), false);
    assert.equal(TRACK.hasParentLink('korean'), false);
    assert.equal(TRACK.usesKlt('korean'), true);
    assert.equal(TRACK.usesKlt('student'), true); // 옛 학생 계정의 응시는 계속 허용(메뉴는 숨김)
    assert.equal(TRACK.usesKlt('adult'), false);
    assert.equal(TRACK.isStudent({ track: 'student' }), true);
    assert.equal(TRACK.isAdult({ track: 'adult' }), true);
    assert.equal(TRACK.isKorean({ track: 'korean' }), true);
  });

  test('트랙 전환은 학년·학부모 값을 지우지 않고, 나이 구분만 맞춘다', () => {
    const u = { track: 'student', data: { profile: { name: 'Mai', group: 'middle', grade: 'm2', parentName: 'Mẹ', parentPhone: '010' } } };
    TRACK.applyTrack(u, 'korean');
    assert.equal(u.track, 'korean');
    assert.equal(u.data.profile.track, 'korean');
    assert.equal(u.data.profile.group, 'adult');
    assert.equal(u.data.profile.grade, 'm2'); // 보존(숨기기만)
    assert.equal(u.data.profile.parentName, 'Mẹ');
    TRACK.applyTrack(u, 'adult');
    assert.equal(u.track, 'adult');
    assert.equal(u.data.profile.group, 'adult');
    TRACK.applyTrack(u, 'student');
    assert.equal(u.data.profile.group, 'middle'); // 학년에서 되살림
    assert.equal(u.data.profile.grade, 'm2');
    TRACK.applyTrack(u, 'nope'); // 잘못된 값은 무시
    assert.equal(u.track, 'student');
  });

  test('성인·한국어 트랙 응답에서 학년·학부모 항목을 내리지 않고, 저장도 막는다', () => {
    const data = { profile: { name: 'Hương', group: 'adult', grade: 'm2', parentName: 'Mẹ', parentPhone: '010' }, tasks: [] };
    for (const tr of ['adult', 'korean']) {
      const out = TRACK.maskTrackData(data, tr);
      assert.equal(out.profile.grade, undefined, tr);
      assert.equal(out.profile.parentName, undefined, tr);
      assert.equal(out.profile.parentPhone, undefined, tr);
      assert.equal(out.profile.name, 'Hương');
      const clean = TRACK.stripHiddenProfile({ profile: { name: 'Hương', grade: 'm3', parentName: 'Mẹ' } }, tr);
      assert.equal(clean.profile.grade, undefined, tr);
      assert.equal(clean.profile.parentName, undefined, tr);
      // 이미 저장해 둔 값은 지우지 않고 살려 둔다(트랙을 되돌리면 복구)
      const kept = TRACK.stripHiddenProfile({ profile: { name: 'Hương', grade: 'm3' } }, tr, { grade: 'm2', parentPhone: '010' });
      assert.equal(kept.profile.grade, 'm2');
      assert.equal(kept.profile.parentPhone, '010');
    }
    assert.equal(data.profile.grade, 'm2'); // 원본은 그대로
    assert.deepEqual(TRACK.maskTrackData(data, 'student'), data); // 학생 트랙은 그대로
    assert.equal(TRACK.stripHiddenProfile({ profile: { grade: 'm2' } }, 'student').profile.grade, 'm2');
    // 옛 이름(2트랙 시절) 호출부도 같은 규칙을 쓴다
    assert.equal(TRACK.maskAdultData(data, 'korean').profile.grade, undefined);
    assert.equal(TRACK.stripAdultProfile({ profile: { grade: 'm2' } }, 'adult').profile.grade, undefined);
  });

  test('한국어 트랙 설정(목적·목표 급수·주당 시간)과 성인 트랙 설정(분야·주당 목표 시간) 검증', () => {
    assert.deepEqual(KOREAN_PURPOSES, ['topik', 'study', 'work', 'daily', 'other']);
    assert.deepEqual(ADULT_FOCUS, ['cert', 'job', 'lang', 'self', 'other']);
    const k = sanitizers.korean({});
    assert.equal(k.purpose, 'topik'); assert.equal(k.targetLevel, 't3'); assert.equal(k.weeklyHours, 5);
    const k2 = sanitizers.korean({ purpose: 'work', targetLevel: 't5', weeklyHours: 99 });
    assert.equal(k2.purpose, 'work'); assert.equal(k2.targetLevel, 't5'); assert.equal(k2.weeklyHours, 40);
    assert.equal(sanitizers.korean({ purpose: 'x' }).purpose, 'topik');
    assert.equal(sanitizers.korean({ targetLevel: 'x' }).targetLevel, 't3');
    assert.deepEqual(sanitizers.adult({ purpose: 'study' }), sanitizers.korean({ purpose: 'study' })); // 옛 저장분 이관용
    const l = sanitizers.learner({});
    assert.equal(l.focus, 'cert'); assert.equal(l.weeklyHours, 5); assert.equal(l.note, '');
    const l2 = sanitizers.learner({ focus: 'job', weeklyHours: 0, note: 'x'.repeat(300) });
    assert.equal(l2.focus, 'job'); assert.equal(l2.weeklyHours, 1); assert.equal(l2.note.length, 200);
    assert.equal(sanitizers.learner({ focus: 'x' }).focus, 'cert');
    assert.ok(CLIENT_KEYS.includes('korean'), 'korean 키는 클라이언트 저장 대상');
    assert.ok(CLIENT_KEYS.includes('learner'), 'learner 키는 클라이언트 저장 대상');
    assert.equal(sanitizers.profile({ track: 'korean' }).track, 'korean');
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

describe('트랙별 API: 진입·숨김·진단·레벨테스트·학부모 링크', () => {
  let stu, adult, korean, admin, adultStu, koreanStu, kidStu;
  before(async () => {
    await startServer();
    const tag = Date.now();
    stu = (await post('/api/signup', { email: `stu${tag}@t.co`, password: 'password1', name: '학생' })).token;
    adult = (await post('/api/signup', { email: `ad${tag}@t.co`, password: 'password1', name: 'Đức', track: 'adult' })).token;
    korean = (await post('/api/signup', { email: `ko${tag}@t.co`, password: 'password1', name: 'Hương', track: 'korean' })).token;
    admin = (await post('/api/login', { email: 'admin@track.co', password: 'adminpassword1' })).token; // 서버가 만든 관리자
    adultStu = (await post('/api/students', { name: 'Đức 2', track: 'adult', focus: 'job', weeklyHours: 6 }, admin)).id;
    koreanStu = (await post('/api/students', { name: 'Hương 2', track: 'korean', purpose: 'work', targetLevel: 't4', weeklyHours: 6 }, admin)).id;
    kidStu = (await post('/api/students', { name: '학생2', group: 'high' }, admin)).id;
  });
  after(() => { server.kill(); fs.rmSync(dataDir, { recursive: true, force: true }); });

  test('가입할 때 고른 트랙이 계정에 남고, 트랙을 안 고르면 학생이다', async () => {
    assert.equal((await get('/api/me', stu)).user.track, 'student');
    assert.equal((await get('/api/me', adult)).user.track, 'adult');
    assert.equal((await get('/api/me', korean)).user.track, 'korean');
  });

  test('성인 트랙: 학습 분야·주당 목표 시간이 저장되고, 학년·학부모 값은 API로 내려가지 않는다', async () => {
    const p = await put('/api/data', { data: { profile: { name: 'Đức', group: 'adult', grade: 'm2', parentName: 'Mẹ', parentPhone: '010-0000' }, learner: { focus: 'cert', weeklyHours: 8, note: '정보처리기사' }, goal: { type: 'career', label: '자격증', date: today() } } }, adult);
    assert.equal(p.status, 200);
    const me = await get('/api/me', adult);
    assert.equal(me.data.learner.focus, 'cert');
    assert.equal(me.data.learner.weeklyHours, 8);
    assert.equal(me.data.goal.label, '자격증', '학습 목표·일정은 goal 로 저장');
    assert.equal(me.data.profile.grade, undefined, '성인 트랙 응답에 학년이 없어야 한다');
    assert.equal(me.data.profile.parentName, undefined);
    assert.equal(me.data.profile.parentPhone, undefined);
    const ex = await get('/api/export', adult);
    assert.equal(ex.account.track, 'adult');
    assert.equal(ex.data.profile.grade, undefined);
  });

  test('성인 트랙은 학년 진단고사·한국어 레벨테스트를 열 수 없고, 안내가 한국어/베트남어로 나온다', async () => {
    const d = await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, adult);
    assert.equal(d.status, 403);
    assert.match(d.error, /성인 트랙/);
    const dv = await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, adult, 'vi');
    assert.match(dv.error, /người lớn/);
    const k = await post('/api/klt/start', {}, adult);
    assert.equal(k.status, 403);
    assert.match(k.error, /성인 트랙/);
    assert.match((await post('/api/klt/start', {}, adult, 'vi')).error, /người lớn/);
  });

  test('한국어 트랙: 목적·목표 급수가 저장되고 레벨테스트는 열리며, 학년 진단·학년 값은 없다', async () => {
    const p = await put('/api/data', { data: { profile: { name: 'Hương', group: 'adult', grade: 'h2', parentName: 'Mẹ' }, korean: { purpose: 'work', targetLevel: 't5', weeklyHours: 7 } } }, korean);
    assert.equal(p.status, 200);
    const me = await get('/api/me', korean);
    assert.equal(me.data.korean.purpose, 'work');
    assert.equal(me.data.korean.targetLevel, 't5');
    assert.equal(me.data.korean.weeklyHours, 7);
    assert.equal(me.data.profile.grade, undefined, '한국어 트랙 응답에 학년이 없어야 한다');
    assert.equal(me.data.profile.parentName, undefined);
    const k = await post('/api/klt/start', {}, korean);
    assert.equal(k.status, 200);
    assert.equal(k.session.kind, 'klt');
    const d = await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, korean);
    assert.equal(d.status, 403);
    assert.match(d.error, /한국어 트랙/);
    assert.match((await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, korean, 'vi')).error, /tiếng Hàn/);
  });

  test('학생 트랙은 학년 진단고사를 쓰고, 학부모 공유 링크를 만들 수 있다', async () => {
    const d = await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, stu);
    assert.equal(d.status, 200);
    assert.ok(d.session.id && d.question.choices.length === 4);
    const k = await post('/api/klt/start', {}, stu); // 기존 학생 계정의 레벨테스트 응시는 계속 허용(하위 호환·메뉴는 숨김)
    assert.equal(k.status, 200);
    const link = await post(`/api/students/${kidStu}/parent-link`, {}, admin);
    assert.equal(link.status, 200);
    const pv = await get('/api/parent?t=' + link.token);
    assert.equal(pv.status, 200);
    assert.equal(pv.name, '학생2', '보호자 리포트는 학생 트랙만 제공한다');
  });

  test('성인·한국어 트랙에는 학부모 공유 링크가 없다', async () => {
    for (const [id, re] of [[adultStu, /학부모/], [koreanStu, /학부모/]]) {
      const link = await post(`/api/students/${id}/parent-link`, {}, admin);
      assert.equal(link.status, 400, String(id));
      assert.match(link.error, re);
    }
    assert.match((await post(`/api/students/${koreanStu}/parent-link`, {}, admin, 'vi')).error, /tiếng Hàn|phụ huynh/);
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
    assert.equal(meA.data.profile.group, 'adult');
    assert.equal((await post('/api/diag/start', { subject: 'kor', startGrade: 'm1' }, s)).status, 403);
    const toKorean = await post('/api/track', { track: 'korean' }, s);
    assert.equal(toKorean.track, 'korean');
    assert.equal((await post('/api/klt/start', {}, s)).status, 200);
    assert.equal((await post('/api/diag/start', { subject: 'kor', startGrade: 'm1' }, s)).status, 403);
    // 한국어 트랙에서 저장해도 학년은 지워지지 않는다
    await put('/api/data', { data: { profile: { name: '전환', group: 'adult' }, korean: { purpose: 'daily', targetLevel: 't2' } } }, s);
    const back = await post('/api/track', { track: 'student' }, s);
    assert.equal(back.track, 'student');
    const meS = await get('/api/me', s);
    assert.equal(meS.user.track, 'student');
    assert.equal(meS.data.profile.grade, 'm2', '학년 값은 지워지지 않고 돌아온다');
    assert.equal(meS.data.korean.purpose, 'daily', '한국어 설정도 보존된다');
    assert.equal((await post('/api/diag/start', { subject: 'kor', startGrade: 'm2' }, s)).status, 200);
    assert.equal((await post('/api/track', { track: 'nope' }, s)).status, 400);
  });

  test('강사가 등록한 수강생은 목록에서 트랙이 구분되고, 트랙에 맞는 API만 열린다', async () => {
    const dash = await get('/api/dashboard?today=' + today(), admin);
    const row = (id) => dash.learners.find((l) => l.id === id);
    assert.equal(row(adultStu).track, 'adult');
    assert.equal(row(adultStu).group, 'adult');
    assert.equal(row(koreanStu).track, 'korean');
    assert.equal(row(kidStu).track, 'student');
    // 성인: 학습 분야·주당 시간 저장, 레벨테스트·진단 없음
    const one = await get('/api/students/' + adultStu, admin);
    assert.equal(one.user.track, 'adult');
    assert.equal(one.data.learner.focus, 'job');
    assert.equal(one.data.learner.weeklyHours, 6);
    assert.equal(one.user.parentToken, undefined);
    assert.equal((await post('/api/diag/start', { learnerId: adultStu, subject: 'math', startGrade: 'm1' }, admin)).status, 403);
    assert.equal((await post('/api/klt/start', { learnerId: adultStu }, admin)).status, 403);
    // 한국어: 목적·목표 급수, 레벨테스트 열림
    const k1 = await get('/api/students/' + koreanStu, admin);
    assert.equal(k1.user.track, 'korean');
    assert.equal(k1.data.korean.purpose, 'work');
    assert.equal(k1.data.korean.targetLevel, 't4');
    assert.equal(k1.user.parentToken, undefined);
    assert.equal((await post('/api/klt/start', { learnerId: koreanStu }, admin)).status, 200);
    assert.equal((await post('/api/diag/start', { learnerId: koreanStu, subject: 'math', startGrade: 'm1' }, admin)).status, 403);
    // 학생
    assert.equal((await get('/api/students/' + kidStu, admin)).user.track, 'student');
    assert.equal((await post('/api/diag/start', { learnerId: kidStu, subject: 'math', startGrade: 'm1' }, admin)).status, 200);
  });
});

describe('D1(Worker)·스키마·미리보기 정합성', () => {
  test('Worker 는 Node 와 같은 트랙 규칙 모듈을 쓰고, 두 서버 모두 같은 가드가 있다', () => {
    const w = fs.readFileSync(path.join(__dirname, '..', 'src', 'worker.js'), 'utf8');
    assert.match(w, /from '\.\.\/lib\/track\.js'/);
    for (const k of ['trackOf', 'trackOfBody', 'trackForGroup', 'applyTrack', 'maskTrackData', 'stripHiddenProfile', 'usesGrade', 'hasParentLink', 'usesKlt']) assert.ok(w.includes(k), 'worker: ' + k);
    for (const k of ['adultNoExam', 'koreanNoExam', 'adultNoKlt', 'adultNoParent', 'koreanNoParent', 'trackBad', "'POST /api/track'"]) assert.ok(w.includes(k), 'worker: ' + k);
    const s = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    for (const k of ['adultNoExam', 'koreanNoExam', 'adultNoKlt', 'adultNoParent', 'koreanNoParent', 'trackBad', "'POST /api/track'"]) assert.ok(s.includes(k), 'server: ' + k);
    const copy = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'sanitize.js'), 'utf8');
    assert.ok(copy.includes('KOREAN_PURPOSES') && copy.includes('ADULT_FOCUS') && copy.includes('korean(k)') && copy.includes('learner(l)'), 'src/lib/sanitize.js 복사본도 같은 검증');
  });

  test('schema.sql 은 기존 테이블을 건드리지 않고 트랙 저장 위치를 문서화한다', () => {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
    assert.match(sql, /user\.track/);
    assert.match(sql, /data\.korean/);
    assert.match(sql, /data\.learner/);
    assert.match(sql, /'korean'/);
    assert.ok(!/ALTER TABLE/i.test(sql), '기존 D1 테이블에 ALTER 를 하지 않는다');
  });

  test('미리보기 HTML 에 학생·성인·한국어 3트랙 샘플 화면이 들어 있고, 가입 전 체험 문구·버튼은 없다', () => {
    const p = path.join(__dirname, '..', 'preview', 'preview.html');
    if (!fs.existsSync(p)) return; // 빌드 전에는 검사하지 않는다
    const html = fs.readFileSync(p, 'utf8');
    for (const k of ['data-track', 'function demoTrack', 'renderHomeAdult', 'renderHomeKorean', 'ad_goal_title', 'adult_roadmap', 'roster_track_korean', 'track_korean', 'track_choose', 'track_sample', '샘플 보기']) assert.ok(html.includes(k), 'preview: ' + k);
    assert.ok(html.includes("korean: '한국어 트랙'"), 'preview: 한국어 트랙 문구');
    for (const k of ['data-trial', 'side_trial', 'track_trial_', 'renderOnboarding', '가입 없이 체험']) assert.ok(!html.includes(k), 'preview 에 체험 흔적이 없어야 한다: ' + k);
  });

  test('가입 전 체험 없이, 트랙을 고르면 그 트랙이 선택된 회원가입 화면으로 간다', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
    assert.ok(!/state\.trial/.test(src), '체험 상태(state.trial)가 남아 있지 않다');
    assert.ok(!src.includes('data-trial'), '사이드바에 가입 없이 체험 버튼이 없다');
    assert.ok(!src.includes('renderOnboarding'), '로그인 없는 로컬 체험 온보딩 화면이 없다');
    const fn = src.slice(src.indexOf('function chooseTrack('), src.indexOf('function guestNav('));
    assert.match(fn, /state\.enterTrack = TRACK_IDS\.includes\(track\)/, '고른 트랙을 기억한다');
    assert.match(fn, /if \(PREVIEW\) return demoTrack\(/, '미리보기는 샘플 화면으로');
    assert.match(fn, /state\.entry = 'learner'; state\.authMode = 'signup'; state\.tab = 'account';/, '실제 앱은 회원가입 직행');
    // 시작 화면 트랙 카드 문구: 실제 앱 = 시작하기, 미리보기 = 샘플 보기
    assert.match(src, /const trackCta = \(\) => \(PREVIEW \? t\('track_sample'\) : t\('track_start'\)\)/);
    const i18n = fs.readFileSync(path.join(__dirname, '..', 'public', 'i18n.js'), 'utf8');
    assert.ok(i18n.includes("track_start: '시작하기'") && i18n.includes("track_sample: '샘플 보기'"), '트랙 카드 문구');
    assert.ok(!i18n.includes('track_trial_') && !i18n.includes('side_trial'), '체험 문구 키가 남아 있지 않다');
  });
});

// ---------- 미리보기(PREVIEW) 샘플 화면·홈 복귀 ----------
// jsdom 은 앱 의존성이 아니라 검증용 선택 모듈이다. 없으면 건너뛰고, 로컬에서는 JSDOM_PATH 로 경로를 준다.
let JSDOM = null, VirtualConsole = null;
for (const mod of ['jsdom', process.env.JSDOM_PATH]) { if (!mod) continue; try { ({ JSDOM, VirtualConsole } = require(mod)); break; } catch {} }

describe('미리보기는 트랙 카드로 샘플 화면을 열고, 로고·홈 버튼으로 시작 화면에 돌아온다', () => {
  const file = path.join(__dirname, '..', 'preview', 'preview.html');
  const skip = !JSDOM ? 'jsdom 모듈 없음(로컬은 JSDOM_PATH 로 지정)' : !fs.existsSync(file) ? '미리보기 빌드 없음' : false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  test('트랙 카드는 체험 버튼 없이 샘플 화면을 열고, 홈 버튼·로고로 체험 상태가 지워진 시작 화면에 돌아온다', { skip }, async () => {
    const errs = [];
    const vc = new VirtualConsole();
    vc.on('jsdomError', (e) => { const m = String(e.message || e); if (/scrollTo|scrollBy|Not implemented/.test(m)) return; errs.push('jsdomError: ' + m); });
    vc.on('error', (...a) => errs.push('console.error: ' + a.join(' ')));
    const dom = new JSDOM(fs.readFileSync(file, 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://preview.test/', virtualConsole: vc });
    const w = dom.window, doc = w.document;
    const homeBtns = () => doc.querySelectorAll('#nav [data-home="1"]');
    const landing = () => !!doc.querySelector('#app .landing');
    await sleep(120);

    // 시작 화면: 트랙 카드 3개, '샘플 보기', 체험 버튼 없음
    assert.ok(landing(), '처음에는 시작 화면');
    assert.equal(doc.querySelectorAll('#app .trackcard').length, 3, '트랙 카드 3개');
    assert.ok(!doc.querySelector('#nav [data-trial]'), '사이드바에 가입 없이 체험 버튼이 없다');
    assert.ok(!/가입 없이 체험/.test(doc.querySelector('#nav').textContent + doc.querySelector('#app').textContent), '체험 문구가 없다');
    assert.ok(/샘플 보기/.test(doc.querySelector('#app').textContent), '트랙 카드 버튼은 샘플 보기');

    for (const tr of ['student', 'adult', 'korean']) {
      const card = () => doc.querySelector(`#app [data-track="${tr}"]`);
      // 1) 트랙 카드 → 샘플 학습자 화면(로그인 사용자 없이 profile 만)
      assert.ok(card(), tr + ': 시작 화면에 트랙 카드');
      card().click(); await sleep(80);
      assert.equal(w.eval('state.user'), null, tr + ': 샘플 화면에는 로그인 사용자가 없다');
      assert.equal(w.eval('state.profile && state.profile.track'), tr, tr + ': 샘플 학습자로 진입');
      assert.equal(homeBtns().length, 1, tr + ': 사이드바에 홈 버튼 노출');
      // 2) 상단 로고(제목) → 시작 화면
      doc.querySelector('.brand').click(); await sleep(80);
      assert.ok(landing(), tr + ': 로고를 누르면 시작 화면');
      assert.equal(w.eval('state.profile'), null, tr + ': 샘플 학습자 정보가 지워진다');
      assert.equal(w.eval('state.user'), null, tr + ': 로그인 사용자도 없다');
      assert.equal(w.eval('state.enterTrack'), null, tr + ': 고른 트랙 표시도 초기화');
      assert.equal(homeBtns().length, 0, tr + ': 시작 화면에는 홈 버튼이 없다');
      // 3) 사이드바 홈 버튼으로도 같은 곳에 돌아온다
      card().click(); await sleep(80);
      assert.equal(w.eval('state.profile && state.profile.track'), tr, tr + ': 다시 샘플 진입');
      homeBtns()[0].click(); await sleep(80);
      assert.ok(landing(), tr + ': 사이드바 홈 버튼도 시작 화면으로');
      assert.equal(w.eval('state.profile'), null, tr + ': 홈 버튼 뒤 샘플 상태 정리');
    }
    assert.equal(errs.length, 0, '오류 없음: ' + errs.join('\n'));
    dom.window.close();
  });
});
