// 한국어 레벨테스트: 레벨 계통도·문항 은행 검증, 적응형 판정 엔진 단위 테스트, 서버 채점·저장 API 테스트
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DATA = require('../public/klt-data.js');
const ENGINE = require('../public/klt-engine.js');
const { sanitizers, sanitizeData, CLIENT_KEYS } = require('../lib/sanitize');

const { curriculum, bank } = DATA;
const lvIdx = (id) => curriculum.levelIndexOf(id);

// 레벨별 능력(ability: 레벨 index)을 정해 끝까지 응시한다. perStrand 를 주면 영역별 능력을 쓴다.
function run(ability, opts = {}) {
  const per = opts.perStrand || null;
  const out = ENGINE.start({ curriculum, bank, startLevel: opts.startLevel, ...opts });
  let state = out.state, question = out.question, asked = [];
  let guard = 0;
  while (question && guard++ < 200) {
    const item = bank[question.nodeId][question.itemIndex];
    const limit = per ? per[curriculum.strandIds.indexOf(question.strand)] : ability;
    const ok = limit >= 0 && lvIdx(question.level) <= limit;
    asked.push(question.nodeId);
    const res = ENGINE.answer(state, ok ? item.answer : (item.answer + 1) % 4, { curriculum, bank });
    state = res.state; question = res.question;
  }
  return { state, asked, result: ENGINE.result(state, { curriculum }) };
}

describe('한국어 레벨 계통도와 문항 은행', () => {
  test('Level 0 + TOPIK 1~6급, 영역 4개, 28단원·56문항(레벨당 8문항)', () => {
    assert.deepEqual(curriculum.levelIds, ['k0', 't1', 't2', 't3', 't4', 't5', 't6']);
    assert.deepEqual(curriculum.strandIds, ['hangul', 'vocab', 'grammar', 'conv']);
    assert.equal(curriculum.nodes.length, 28);
    assert.equal(DATA.stats().items, 56);
    const perLevel = {};
    for (const n of curriculum.nodes) {
      assert.ok(bank[n.id] && bank[n.id].length === 2, `${n.id} 문항 수`);
      perLevel[n.level] = (perLevel[n.level] || 0) + bank[n.id].length;
    }
    for (const id of curriculum.levelIds) assert.equal(perLevel[id], 8, `${id} 레벨 문항`);
    assert.equal(curriculum.nodes.filter((n) => !bank[n.id]).length, 0);
    assert.equal(Object.keys(bank).filter((id) => !curriculum.node(id)).length, 0);
  });

  test('레벨마다 등급 이름·목표·학습 단계·반 배정이 한국어/베트남어로 있다', () => {
    for (const L of curriculum.levels) {
      assert.ok(L.label && L.ko && L.vi, `${L.id} 이름`);
      assert.ok(L.focusKo && L.focusVi, `${L.id} 목표`);
      assert.equal(L.goals.length, 2); assert.equal(L.steps.length, 3);
      for (const g of L.goals) assert.ok(g.ko && g.vi, `${L.id} goal`);
      for (const s of L.steps) assert.ok(s.ko && s.vi, `${L.id} step`);
      for (const s of curriculum.strandIds) assert.ok(L.units[s].ko && L.units[s].vi, `${L.id} ${s} 단원`);
      assert.ok(curriculum.classOf(L.id), `${L.id} 반`);
    }
    assert.equal(curriculum.classOf('k0').ko, '입문반');
    assert.equal(curriculum.classOf('t1').ko, '초급반');
    assert.equal(curriculum.classOf('t3').ko, '중급반'); // 3·4급 중급
    assert.equal(curriculum.classOf('t6').ko, '고급반');
    assert.equal(curriculum.classOf('t4').vi, 'Lớp trung cấp');
  });

  test('문항: 보기 4개·중복 없음, 정답 위치가 고르게 퍼짐, 베트남어 지시문·해설 병기', () => {
    const slot = [0, 0, 0, 0];
    let bilingual = 0;
    for (const n of curriculum.nodes) {
      for (const it of bank[n.id]) {
        assert.equal(it.choices.length, 4, n.id);
        assert.equal(new Set(it.choices).size, 4, `${n.id}: 보기 중복 — ${it.q}`);
        assert.ok(Number.isInteger(it.answer) && it.answer >= 0 && it.answer <= 3, n.id);
        assert.ok(it.q && it.explain, n.id);
        assert.ok(it.qVi && it.explainVi, `${n.id}: 베트남어 병기 없음`);
        assert.equal(it.choices[it.answer], it.choices[it.answer] && it.choices[it.answer]);
        slot[it.answer]++;
        if (/[àáảãạăâêôơưđ]/i.test(it.qVi + it.explainVi)) bilingual++;
      }
    }
    for (const v of slot) assert.ok(v > 6 && v < 22, `정답 위치 분포 ${slot}`); // 56문항이 4자리에 고르게
    assert.ok(bilingual >= 50, '베트남어 문장에 성조 부호가 있는 문항이 대부분이어야 한다');
  });

  test('입문·초급(Level 0 ~ TOPIK 2급)은 읽기 문항과 뜻 문항을 함께 두어 한국어를 못 읽어도 풀 수 있다', () => {
    const k0 = curriculum.nodesAt('k0').flatMap((n) => bank[n.id]);
    for (const it of k0) { // Level 0 은 로마자/한글자 선택만 쓴다(읽기 확인)
      for (const c of it.choices) assert.match(c, /^[가-힣a-z\[\]·\s]+$/i, c);
    }
    const t1vocab = bank['t1-vocab'];
    assert.ok(t1vocab.every((it) => it.choices.every((c) => /[a-zA-Zàáảãạăâêôơưđ]/i.test(c))), 'TOPIK 1급 어휘는 베트남어 뜻 보기');
  });

  test('엔진에 넘기는 문항에는 정답·해설이 들어 있지 않다', () => {
    const { question } = ENGINE.start({ curriculum, bank });
    assert.ok(question.q && question.qVi && question.choices.length === 4);
    assert.equal(question.answer, undefined);
    assert.equal(question.explain, undefined);
    assert.equal(question.level, 'k0');
  });
});

describe('적응형 레벨 판정 엔진', () => {
  test('모두 맞히면 두 단계씩 올라가 최고 등급(TOPIK 6급)을 판정한다', () => {
    const { result, asked } = run(9);
    assert.equal(result.level, 't6');
    assert.equal(result.complete, true);
    assert.equal(result.asked, 16); // 0 → 2 → 4 → 6
    assert.deepEqual(asked.map((id) => id.split('-')[0]).filter((v, i, a) => v !== a[i - 1]), ['k0', 't2', 't4', 't6']);
    assert.equal(result.weaknesses.length, 0);
    assert.equal(result.className, '고급반');
  });

  test('아무것도 못 읽으면 Level 0(입문반)으로 판정하고 네 영역 모두 보완 대상이다', () => {
    const { result, asked } = run(-1);
    assert.equal(result.level, 'k0');
    assert.equal(result.className, '입문반');
    assert.equal(result.judgedBy, 'floor');
    assert.equal(asked.length, 8); // k0 블록 + k0 재확인 블록
    assert.deepEqual(result.weaknesses.sort(), ['conv', 'grammar', 'hangul', 'vocab']);
    assert.equal(result.roadmap.length, 4);
    assert.ok(result.roadmap[0].desc.ko.includes('한글'));
    assert.ok(result.roadmap[0].desc.vi);
  });

  test('TOPIK 2급 수준: 0·2급 통과 → 4급에서 막히고 3급으로 내려가 경계를 확인한다', () => {
    const { result } = run(2);
    assert.equal(result.level, 't2');
    assert.equal(result.asked, 16); // 0, 2, 4(실패), 3(실패)
    assert.deepEqual(result.blocks.map((b) => `${b.level}:${b.passed ? 'pass' : 'fail'}`), ['k0:pass', 't2:pass', 't4:fail', 't3:fail']);
    assert.equal(result.className, '초급반');
    assert.equal(result.levelLabel, 'TOPIK 2급');
    assert.equal(result.levelName, '초급 2');
  });

  test('위아래 이동: 3급 수준이면 4급 실패 뒤 3급 통과로 판정이 끝난다', () => {
    const { result } = run(3);
    assert.equal(result.level, 't3');
    assert.deepEqual(result.blocks.map((b) => `${b.level}:${b.passed ? 'pass' : 'fail'}`), ['k0:pass', 't2:pass', 't4:fail', 't3:pass']);
    assert.equal(result.className, '중급반');
  });

  test('문항 상한(20문항) 안에서 판정한다', () => {
    const { result } = run(4);
    assert.equal(result.level, 't4');
    assert.equal(result.asked, 20); // 0, 2, 4, 6 실패, 5 실패
    assert.equal(result.truncated, false);
    assert.ok(result.asked <= ENGINE.DEFAULTS.maxQuestions);
  });

  test('영역별 강약점: 문법만 낮으면 문법만 보완 대상으로 남는다', () => {
    const { result } = run(0, { perStrand: [4, 4, 0, 4] }); // 세 영역은 4급까지, 문법만 입문
    assert.equal(result.level, 't4');
    assert.deepEqual(result.weaknesses, ['grammar']);
    assert.deepEqual(result.strengths, []); // 세 영역은 판정 등급과 같다
    assert.deepEqual(result.stable.sort(), ['conv', 'hangul', 'vocab']);
    const g = result.strands.find((s) => s.id === 'grammar');
    assert.equal(g.status, 'weak');
    assert.ok(g.note.ko.includes('조사·문법'));
    assert.ok(g.note.vi.includes('Trợ từ'));
    assert.ok(result.roadmap[0].desc.ko.includes('조사·문법'));
  });

  test('결과 리포트: 판정 등급·영역·추천 반·로드맵이 한국어와 베트남어로 나온다', () => {
    const { result } = run(0, { perStrand: [3, 1, 1, 1] });
    assert.equal(result.levelLabel, 'TOPIK 1급');
    assert.equal(result.levelLabelVi, 'TOPIK 1급 · Sơ cấp 1');
    assert.equal(result.className, '초급반');
    assert.equal(result.classNameVi, 'Lớp sơ cấp');
    assert.equal(result.canDo.length, 2);
    for (const c of result.canDo) assert.ok(c.ko && c.vi);
    assert.equal(result.roadmap.length, 4);
    for (const r of result.roadmap) assert.ok(r.title.ko && r.title.vi && r.desc.ko && r.desc.vi);
    assert.ok(result.summary.ko.includes('TOPIK 1급') && result.summary.vi);
    assert.equal(result.focus.ko.length > 5, true);
  });

  test('문항 상한을 낮추면 truncated 로 표시하고 거기서 멈춘다', () => {
    const { result } = run(9, { maxQuestions: 12 });
    assert.equal(result.asked, 12);
    assert.equal(result.truncated, true);
    assert.equal(result.complete, false);
  });

  test('maxItemsPerNode 대신 레벨 블록 단위라 같은 단원을 두 번 묻지 않는다(재확인 제외)', () => {
    const { asked } = run(9);
    assert.equal(new Set(asked).size, asked.length);
  });

  test('같은 응답이면 항상 같은 판정(결정적)', () => {
    const a = run(0, { perStrand: [2, 1, 1, 1] }), b = run(0, { perStrand: [2, 1, 1, 1] });
    assert.deepEqual(a.result, b.result);
    assert.deepEqual(a.asked, b.asked);
  });

  test('결과 → 저장 레코드는 sanitizer 를 그대로 통과하고, 클라이언트 PUT 으로는 쓸 수 없다', () => {
    const { result } = run(2);
    const rec = ENGINE.toRecord(result, { date: '2026-12-14', at: '2026-12-14T00:00:00.000Z', id: 'k1' });
    const clean = sanitizers.klt([rec]);
    assert.equal(clean.length, 1);
    assert.deepEqual(clean[0], rec);
    assert.equal(clean[0].level, 't2');
    // 값이 망가진 레코드는 버리거나 보정한다
    const bad = sanitizers.klt([{ level: 'x9', date: '2026-12-14' }, { level: 't2', date: 'nope' }, { level: 't2', date: '2026-12-14', asked: 999, strands: [{ id: 'zz' }, { id: 'grammar', level: 't2' }], weaknesses: ['zz', 'grammar'] }]);
    assert.equal(bad.length, 1);
    assert.equal(bad[0].asked, 40);
    assert.deepEqual(bad[0].strands, [{ id: 'grammar', level: 't2' }]);
    assert.deepEqual(bad[0].weaknesses, ['grammar']);
    assert.deepEqual(sanitizeData({ klt: [rec] }, CLIENT_KEYS), {}); // 서버 전용 키
  });

  test('잘못된 레벨은 거부한다', () => {
    assert.throws(() => ENGINE.start({ curriculum, bank, startLevel: 't9' }), /unknown level/);
  });

  test('재응시 문항 교체: variant 1 은 같은 단원의 두 번째 문항으로 묻는다', () => {
    const a = ENGINE.start({ curriculum, bank });
    const b = ENGINE.start({ curriculum, bank, variant: 1 });
    assert.equal(a.question.itemIndex, 0);
    assert.equal(b.question.itemIndex, 1);
    assert.notEqual(a.question.q, b.question.q);
    // Level 0 에서 막히면 다른 버의 문항(itemIndex 0)으로 다시 확인한다
    let state = b.state, question = b.question, itemIndexes = [];
    while (question) {
      itemIndexes.push(question.itemIndex);
      const item = bank[question.nodeId][question.itemIndex];
      const r = ENGINE.answer(state, (item.answer + 1) % 4, { curriculum, bank });
      state = r.state; question = r.question;
    }
    assert.equal(itemIndexes.length, 8);
    assert.deepEqual(itemIndexes, [1, 1, 1, 1, 0, 0, 0, 0]);
  });

  test('이미 배운 학생은 TOPIK 2급부터 시작할 수 있다', () => {
    const { state } = ENGINE.start({ curriculum, bank, startLevel: 't2' });
    assert.equal(state.startLevel, 't2');
    assert.equal(state.current.level, 't2');
  });
});

// ---------- API(세션 저장·채점·조회) ----------
let server, base, dataDir;
const post = (p, body, token) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
const get = (p, token) => fetch(base + p, { headers: token ? { authorization: 'Bearer ' + token } : {} }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
const put = (p, body, token) => fetch(base + p, { method: 'PUT', headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));

async function startServer() {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'klt-'));
  const port = 4300 + Math.floor(Math.random() * 300);
  base = `http://127.0.0.1:${port}`;
  server = spawn('node', ['server.js'], { env: { ...process.env, PORT: port, DATA_DIR: dataDir, ANTHROPIC_API_KEY: '' }, stdio: 'pipe' });
  for (let i = 0; i < 80; i++) { try { await fetch(base + '/healthz'); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  throw new Error('server did not start');
}

async function play(token, ability) {
  const s = await post('/api/klt/start', {}, token);
  assert.equal(s.status, 200, JSON.stringify(s));
  let question = s.question, last;
  let guard = 0;
  while (question && guard++ < 60) {
    const item = bank[question.nodeId][question.itemIndex];
    const ok = ability >= 0 && curriculum.levelIndexOf(question.level) <= ability;
    last = await post('/api/klt/answer', { sessionId: s.session.id, choice: ok ? item.answer : (item.answer + 2) % 4 }, token);
    assert.equal(last.status, 200, JSON.stringify(last));
    if (last.done) break;
    question = last.question;
  }
  return { session: s.session, first: s, last };
}

describe('한국어 레벨테스트 API (서버 채점·D1/SQLite 저장)', () => {
  let token;
  before(async () => {
    await startServer();
    token = (await post('/api/signup', { email: `klt${Date.now()}@t.co`, password: 'password1', name: 'Mai' })).token;
  });
  after(() => { server.kill(); fs.rmSync(dataDir, { recursive: true, force: true }); });

  test('세션을 열면 문항만 내려가고 정답·해설은 숨는다', async () => {
    const s = await post('/api/klt/start', {}, token);
    assert.equal(s.status, 200);
    assert.ok(s.session.id && s.session.kind === 'klt');
    assert.equal(s.question.answer, undefined);
    assert.equal(s.question.explain, undefined);
    assert.equal(s.question.choices.length, 4);
    assert.ok(s.question.qVi && s.question.levelLabel);
  });

  test('끝까지 응시하면 판정·추천 반·로드맵이 함께 오고 학생 데이터(klt)에 저장된다', async () => {
    const { last } = await play(token, 2);
    assert.equal(last.done, true);
    assert.equal(last.result.level, 't2');
    assert.equal(last.result.className, '초급반');
    assert.equal(last.result.roadmap.length, 4);
    assert.ok(last.record && last.record.date && last.record.level === 't2');
    const me = await get('/api/me', token);
    assert.equal(me.data.klt.length, 1);
    assert.equal(me.data.klt[0].level, 't2');
    const res = await get('/api/klt/results', token);
    assert.equal(res.klt.length, 1);
    assert.equal(res.latest.level, 't2');
    assert.equal(res.learner.name, 'Mai');
  });

  test('클라이언트가 PUT 으로 레벨테스트 결과를 조작할 수 없다', async () => {
    await put('/api/data', { data: { klt: [{ level: 't6', date: '2026-01-01', asked: 16, correct: 16 }] } }, token);
    const me = await get('/api/me', token);
    assert.equal(me.data.klt.length, 1);
    assert.equal(me.data.klt[0].level, 't2'); // 서버가 남긴 판정 그대로
  });

  test('진행 중인 세션은 다시 열 수 있고, 남의 세션은 볼 수 없다', async () => {
    const s = await post('/api/klt/start', {}, token);
    const r = await get('/api/klt/session/' + s.session.id, token);
    assert.equal(r.status, 200);
    assert.equal(r.question.nodeId, s.question.nodeId);
    const other = (await post('/api/signup', { email: `ko${Date.now()}@t.co`, password: 'password1', name: '남' })).token;
    assert.equal((await get('/api/klt/session/' + s.session.id, other)).status, 403);
    assert.equal((await get('/api/klt/results', other)).klt.length, 0);
  });

  test('계통 진단 세션과 섞이지 않는다(종류가 다른 세션은 404)', async () => {
    const d = await post('/api/diag/start', { subject: 'math', startGrade: 'm1' }, token);
    assert.equal(d.status, 200);
    assert.equal((await get('/api/klt/session/' + d.session.id, token)).status, 404);
  });

  test('로그인 없이는 시작할 수 없고, 잘못된 레벨은 400', async () => {
    assert.equal((await post('/api/klt/start', {})).status, 401);
    assert.equal((await post('/api/klt/start', { startLevel: 't9' }, token)).status, 400);
  });

  test('보호자는 연결된 학생의 판정을 볼 수 있지만 대신 응시할 수는 없다', async () => {
    const kid = await post('/api/signup', { email: `kk${Date.now()}@t.co`, password: 'password1', name: 'Bảo' });
    await play(kid.token, 0);
    const g = await post('/api/signup', { email: `gm${Date.now()}@t.co`, password: 'password1', name: 'Mẹ', role: 'guardian' });
    assert.equal((await post('/api/link', { code: kid.user.shareCode }, g.token)).status, 200);
    const res = await get('/api/klt/results?learnerId=' + kid.user.id, g.token);
    assert.equal(res.status, 200);
    assert.ok(res.klt.length >= 1);
    assert.equal((await post('/api/klt/start', { learnerId: kid.user.id }, g.token)).status, 403);
  });
});
