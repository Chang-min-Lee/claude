// 계통 진단고사: 계통도·문항 은행 검증, 적응형 추적 엔진 단위 테스트, 저장/조회 API 테스트
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DATA = require('../public/diag-data.js');
const ENGINE = require('../public/diag-engine.js');
const { sanitizers } = require('../lib/sanitize');

const { curriculum, bank } = DATA;
const gradeIdx = (g) => curriculum.gradeIndexOf(g);

// 주어진 조건(okFn)으로 한 과목을 끝까지 응시한다 (서버 없이 엔진만)
function run(subject, startGrade, okFn, opts = {}) {
  const out = ENGINE.start({ curriculum, bank, subject, startGrade, ...opts });
  let state = out.state, question = out.question, asked = [];
  let guard = 0;
  while (question && guard++ < 200) {
    const item = bank[question.nodeId][question.itemIndex];
    const ok = okFn ? okFn(question.nodeId) : true;
    asked.push(question.nodeId);
    const res = ENGINE.answer(state, ok ? item.answer : (item.answer + 1) % 4, { curriculum, bank });
    state = res.state; question = res.question;
  }
  return { state, asked, result: ENGINE.result(state, { curriculum }) };
}

describe('계통도와 문항 은행', () => {
  test('초1~고3 12개 학년, 5개 과목, 152단원·304문항', () => {
    assert.equal(curriculum.grades.length, 12);
    assert.deepEqual(curriculum.gradeIds, ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'm1', 'm2', 'm3', 'h1', 'h2', 'h3']);
    assert.deepEqual(curriculum.subjectIds, ['kor', 'eng', 'math', 'sci', 'soc']);
    assert.equal(curriculum.nodes.length, 152);
    assert.equal(Object.values(bank).reduce((a, list) => a + list.length, 0), 304);
    for (const s of ['kor', 'eng', 'math']) assert.equal(curriculum.nodesOf(s).length, 36, s);
    for (const s of ['sci', 'soc']) assert.equal(curriculum.nodesOf(s).length, 22, s); // 초1~2 통합 기초 2 + (초3~고3) × 영역 2
  });

  test('국·영·수는 12개 학년 모두 단원이 있고, 과학·사회는 초3~고3 + 초1~2 통합 기초', () => {
    for (const s of ['kor', 'eng', 'math']) for (const g of curriculum.gradeIds) assert.ok(curriculum.nodesAt(s, g).length >= 3, `${s} ${g}`);
    for (const s of ['sci', 'soc']) {
      assert.equal(curriculum.nodesAt(s, 'e1').length, 1);
      assert.equal(curriculum.nodesAt(s, 'e2').length, 1);
      assert.equal(curriculum.nodesAt(s, 'e1')[0].strand, 'base');
      for (const g of ['e3', 'e4', 'e5', 'e6', 'm1', 'm2', 'm3', 'h1', 'h2', 'h3']) assert.equal(curriculum.nodesAt(s, g).length, 2, `${s} ${g}`);
    }
  });

  test('선수 개념(prereqs)은 모두 존재하고 더 낮은 학년을 가리킨다(순환 없음)', () => {
    for (const n of curriculum.nodes) {
      for (const p of n.prereqs) {
        const pn = curriculum.node(p);
        assert.ok(pn, `${n.id} 의 선수 개념 ${p} 가 없음`);
        assert.ok(gradeIdx(pn.grade) < gradeIdx(n.grade), `${n.id}(${n.grade}) ← ${p}(${pn.grade}) 는 학년이 낮아야 함`);
      }
      assert.ok(n.unit && n.label && n.guide, `${n.id} 단원 정보`);
    }
    // 영역을 가로지르는 선수 개념도 있다(단순 사슬이 아닌 그래프)
    assert.ok(curriculum.nodes.some((n) => n.prereqs.length > 1), '복수 선수 개념 단원이 있어야 한다');
  });

  test('문항: 단원마다 2문항, 보기 4개·중복 없음, 정답 위치가 고르게 퍼짐', () => {
    const slot = [0, 0, 0, 0];
    for (const n of curriculum.nodes) {
      const items = bank[n.id];
      assert.ok(items && items.length === 2, `${n.id} 문항 수`);
      for (const it of items) {
        assert.equal(it.choices.length, 4, n.id);
        assert.equal(new Set(it.choices).size, 4, `${n.id}: 보기 중복 — ${it.q}`);
        assert.ok(Number.isInteger(it.answer) && it.answer >= 0 && it.answer <= 3, n.id);
        assert.ok(it.q && it.explain, n.id);
        assert.ok(it.choices[it.answer], n.id);
        slot[it.answer]++;
      }
    }
    assert.equal(Object.keys(bank).filter((id) => !curriculum.node(id)).length, 0, '계통도에 없는 문항 묶음');
    for (const v of slot) assert.ok(v > 40 && v < 110, `정답 위치 분포 ${slot}`); // 304문항이 4자리에 고르게
  });

  test('엔진에 넘기는 문항에는 정답이 들어 있지 않다', () => {
    const { question } = ENGINE.start({ curriculum, bank, subject: 'math', startGrade: 'm1' });
    assert.ok(question.q && question.choices.length === 4);
    assert.equal(question.answer, undefined);
    assert.equal(question.explain, undefined);
  });
});

describe('적응형 계통 추적 엔진', () => {
  test('모든 문항을 맞히면 올라가며 도달 수준을 확인한다(상승은 maxRise 학년까지)', () => {
    const { result, asked } = run('math', 'e4');
    assert.equal(result.complete, true);
    assert.equal(result.reached.grade, 'e6'); // 초4 + 2학년
    assert.equal(result.rootGap, null);
    assert.equal(result.recommendations.length, 0);
    assert.ok(asked.length >= 18);
  });

  test('학년을 올려도 최고 학년(h3)을 넘지 않는다', () => {
    const { result } = run('kor', 'h3');
    assert.equal(result.reached.grade, 'h3');
    assert.equal(result.complete, true);
  });

  test('특정 학년 선수 개념이 끊기면 그 단원이 Root Gap 이 된다', () => {
    // 중2 수와 연산·중1 수와 연산은 맞히고 초6 수와 연산부터 틀림
    const broken = new Set(['math-m2-num', 'math-m1-num', 'math-e6-num']);
    const { result } = run('math', 'm2', (id) => !broken.has(id));
    assert.ok(result.rootGap, 'Root Gap 이 있어야 한다');
    assert.equal(result.rootGap.nodeId, 'math-e6-num');
    assert.equal(result.rootGap.gradeLabel, '초6');
    assert.ok(result.breakPoints.some((b) => b.nodeId === 'math-e6-num' && b.root));
    // 보완 처방: 끊긴 단원 → 현재 학년 순서
    const plan = result.recommendations.map((r) => r.nodeId);
    assert.deepEqual(plan, ['math-e6-num', 'math-m1-num', 'math-m2-num']);
    assert.equal(result.recommendations[0].reason, 'gap');
    assert.equal(result.recommendations[0].priority, 1);
    assert.ok(result.recommendations[0].guide.length > 5);
  });

  test('선수 개념을 따라 끝(초1)까지 내려가며 추적한다', () => {
    const { result } = run('kor', 'e3', () => false);
    assert.deepEqual(result.breakPoints.map((b) => b.nodeId).sort(), ['kor-e1-lit', 'kor-e1-read', 'kor-e1-write']);
    assert.equal(result.reached.grade, '');
    for (const s of result.strands) assert.equal(s.reached, '');
  });

  test('영역이 하나만 끊겨도 그 영역만 처방한다', () => {
    // 읽기 영역만 초5·초4에서 끊기고(초3 이하는 통과), 쓰기·문법은 정상
    const { result } = run('kor', 'e5', (id) => !['kor-e5-read', 'kor-e4-read'].includes(id));
    assert.deepEqual(result.breakPoints.map((b) => b.nodeId), ['kor-e4-read']);
    assert.deepEqual(result.recommendations.map((r) => r.nodeId), ['kor-e4-read', 'kor-e5-read']);
    assert.equal(result.recommendations[0].reason, 'gap');
    assert.equal(result.recommendations[1].reason, 'bridge');
    assert.equal(result.complete, false);
    const read = result.strands.find((s) => s.id === 'read');
    assert.equal(read.gap, 'kor-e4-read');
    const lit = result.strands.find((s) => s.id === 'lit');
    assert.equal(lit.gap, '');
    assert.equal(lit.reached, 'm1'); // 초5 + 2학년까지 올라감
  });

  test('과학(선택): 초3에서 물질 영역이 끊기면 초2 통합 기초까지 확인하고 처방한다', () => {
    const { result } = run('sci', 'e3', (id) => id.startsWith('sci-e2') || id.startsWith('sci-e3-life'));
    assert.equal(result.rootGap.nodeId, 'sci-e3-matter'); // 가장 아래에서 끊긴 지점
    assert.deepEqual(result.breakPoints.map((b) => b.nodeId), ['sci-e3-matter', 'sci-e4-life']);
    const matter = result.strands.find((s) => s.id === 'matter');
    assert.equal(matter.reached, '');
    assert.equal(matter.gap, 'sci-e3-matter');
    assert.ok(result.recommendations.every((r) => r.nodeId.startsWith('sci-')));
    assert.ok(result.recommendations.some((r) => r.nodeId === 'sci-e3-matter'));
  });

  test('과학·사회: 초1·2는 통합 기초 단원에서 시작하고 초3 영역으로 이어진다', () => {
    const { result } = run('soc', 'e2');
    assert.ok(result.strands.some((s) => s.id === 'base' && s.reached === 'e2'));
    assert.ok(result.strands.some((s) => s.id === 'geo' && s.reached === 'e4')); // 초3 지리 → 초4까지 통과
    assert.equal(result.reached.grade, 'e2'); // 통합 기초까지 포함해 안정적으로 도달한 수준
  });

  test('maxRise=0 이면 시작 학년 위로 올라가지 않는다', () => {
    const { result, asked } = run('math', 'm2', null, { maxRise: 0 });
    assert.equal(result.reached.grade, 'm2');
    assert.equal(asked.length, 6); // 영역 3 × 2문항
  });

  test('한 단원 1문항으로 판정할 수 있다', () => {
    const { asked } = run('eng', 'm1', null, { maxItemsPerNode: 1 });
    assert.equal(new Set(asked).size, asked.length); // 같은 단원을 두 번 묻지 않음
  });

  test('문항 상한에 닿으면 truncated 로 표시하고 거기서 멈춘다', () => {
    const { result } = run('math', 'h1', () => false, { maxQuestions: 6 });
    assert.equal(result.truncated, true);
    assert.equal(result.asked, 6);
    assert.ok(result.breakPoints.length >= 1);
  });

  test('같은 응답이면 항상 같은 결과(결정적)', () => {
    const a = run('soc', 'm2', (id) => !id.startsWith('soc-m2'));
    const b = run('soc', 'm2', (id) => !id.startsWith('soc-m2'));
    assert.deepEqual(a.result, b.result);
    assert.deepEqual(a.asked, b.asked);
  });

  test('결과 → 저장 레코드는 sanitizer 를 그대로 통과한다', () => {
    const { result } = run('math', 'm2', (id) => !['math-m2-num', 'math-m1-num', 'math-e6-num'].includes(id));
    const rec = ENGINE.toRecord(result, { date: '2026-12-09', at: '2026-12-09T00:00:00.000Z', id: 'r1' });
    const clean = sanitizers.exam([rec]);
    assert.equal(clean.length, 1);
    assert.deepEqual(clean[0], rec);
    assert.ok(clean[0].fails.length >= 1);
    // 값이 망가진 레코드는 버리거나 보정한다
    const bad = sanitizers.exam([{ subject: 'art', date: '2026-12-09' }, { subject: 'math', date: 'x' }, { subject: 'math', date: '2026-12-09', startGrade: 'z9', asked: 9999, recommendations: ['a', 'b'] }]);
    assert.equal(bad.length, 1);
    assert.equal(bad[0].startGrade, '');
    assert.equal(bad[0].asked, 120);
  });

  test('잘못된 과목·학년은 거부한다', () => {
    assert.throws(() => ENGINE.start({ curriculum, bank, subject: 'art', startGrade: 'e1' }), /unknown subject/);
    assert.throws(() => ENGINE.start({ curriculum, bank, subject: 'math', startGrade: 'e9' }), /unknown grade/);
  });
});

// ---------- API(세션 저장·조회) ----------
let server, base, dataDir;
const post = (p, body, token) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
const get = (p, token) => fetch(base + p, { headers: token ? { authorization: 'Bearer ' + token } : {} }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
const put = (p, body, token) => fetch(base + p, { method: 'PUT', headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, ...(await r.json()) }));

async function startServer() {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'diag-'));
  const port = 3700 + Math.floor(Math.random() * 300);
  base = `http://127.0.0.1:${port}`;
  server = spawn('node', ['server.js'], { env: { ...process.env, PORT: port, DATA_DIR: dataDir, ANTHROPIC_API_KEY: '' }, stdio: 'pipe' });
  for (let i = 0; i < 60; i++) { try { await fetch(base + '/healthz'); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  throw new Error('server did not start');
}

async function playSubject(token, subject, startGrade, okFn) {
  const s = await post('/api/diag/start', { subject, startGrade }, token);
  assert.equal(s.status, 200, JSON.stringify(s));
  let question = s.question, last;
  let guard = 0;
  while (question && guard++ < 80) {
    const item = bank[question.nodeId][question.itemIndex];
    const pick = okFn && !okFn(question.nodeId) ? (item.answer + 2) % 4 : item.answer;
    last = await post('/api/diag/answer', { sessionId: s.session.id, choice: pick }, token);
    assert.equal(last.status, 200, JSON.stringify(last));
    if (last.done) break;
    question = last.question;
  }
  return { session: s.session, last };
}

describe('진단 API (세션·결과 저장/조회)', () => {
  let token;
  before(async () => {
    await startServer();
    token = (await post('/api/signup', { email: `diag${Date.now()}@t.co`, password: 'password1', name: '민지' })).token;
  });
  after(() => { server.kill(); fs.rmSync(dataDir, { recursive: true, force: true }); });

  test('세션을 열면 문항만 내려가고 정답은 숨는다', async () => {
    const s = await post('/api/diag/start', { subject: 'math', startGrade: 'm2' }, token);
    assert.equal(s.status, 200);
    assert.ok(s.session.id && s.session.subject === 'math');
    assert.equal(s.question.answer, undefined);
    assert.equal(s.question.explain, undefined);
    assert.equal(s.question.choices.length, 4);
  });

  test('끝까지 응시하면 결과가 학생 데이터(exam)에 저장된다', async () => {
    const { last } = await playSubject(token, 'math', 'm2', (id) => !id.startsWith('math-m2'));
    assert.equal(last.done, true);
    assert.equal(last.result.subject, 'math');
    assert.ok(last.record && last.record.date);
    const me = await get('/api/me', token);
    assert.equal(me.data.exam.length, 1);
    assert.equal(me.data.exam[0].subject, 'math');
    assert.equal(me.data.exam[0].startGrade, 'm2');
    const res = await get('/api/diag/results', token);
    assert.equal(res.exam.length, 1);
    assert.equal(res.latest.math.subject, 'math');
  });

  test('클라이언트가 PUT 으로 진단 결과를 조작할 수 없다', async () => {
    await put('/api/data', { data: { exam: [{ subject: 'math', date: '2026-01-01', reached: 'h3' }] } }, token);
    const me = await get('/api/me', token);
    assert.equal(me.data.exam.length, 1);
    assert.notEqual(me.data.exam[0].reached, 'h3');
  });

  test('진행 중인 세션은 다시 열 수 있고, 남의 세션은 볼 수 없다', async () => {
    const s = await post('/api/diag/start', { subject: 'kor', startGrade: 'e5' }, token);
    const r = await get('/api/diag/session/' + s.session.id, token);
    assert.equal(r.status, 200);
    assert.equal(r.question.nodeId, s.question.nodeId);
    const other = (await post('/api/signup', { email: `o${Date.now()}@t.co`, password: 'password1', name: '다른' })).token;
    assert.equal((await get('/api/diag/session/' + s.session.id, other)).status, 403);
    assert.equal((await get('/api/diag/results', other)).exam.length, 0);
  });

  test('여러 과목을 이어서 응시하면 과목별로 저장된다(과학·사회 포함)', async () => {
    await playSubject(token, 'sci', 'e3', (id) => id.startsWith('sci-e2'));
    await playSubject(token, 'soc', 'e2', null);
    const res = await get('/api/diag/results', token);
    const subjects = res.exam.map((r) => r.subject);
    for (const s of ['math', 'sci', 'soc']) assert.ok(subjects.includes(s), s);
    assert.ok(res.latest.sci && res.latest.soc);
  });

  test('잘못된 과목·학년 요청은 400', async () => {
    assert.equal((await post('/api/diag/start', { subject: 'art', startGrade: 'e1' }, token)).status, 400);
    assert.equal((await post('/api/diag/start', { subject: 'math', startGrade: 'e9' }, token)).status, 400);
  });

  test('로그인 없이는 시작할 수 없다', async () => {
    assert.equal((await post('/api/diag/start', { subject: 'math', startGrade: 'm1' })).status, 401);
  });

  test('보호자는 연결된 학생의 결과를 볼 수 있지만 대신 응시할 수는 없다', async () => {
    const kid = await post('/api/signup', { email: `gk${Date.now()}@t.co`, password: 'password1', name: '하나' });
    await playSubject(kid.token, 'math', 'e3', null);
    const g = await post('/api/signup', { email: `mom${Date.now()}@t.co`, password: 'password1', name: '엄마', role: 'guardian' });
    assert.equal((await post('/api/link', { code: kid.user.shareCode }, g.token)).status, 200);
    const res = await get('/api/diag/results?learnerId=' + kid.user.id, g.token);
    assert.equal(res.status, 200);
    assert.ok(res.exam.length >= 1);
    assert.equal((await post('/api/diag/start', { subject: 'math', startGrade: 'e3', learnerId: kid.user.id }, g.token)).status, 403);
  });
});
