// 한국어 레벨테스트 서비스 — 세션 만들기 · 답 받기 · 채점/판정 · 저장.
// 채점은 서버에서만 한다: 문항의 정답·해설은 응답에 담지 않고, 판정이 끝난 뒤에만 해설을 돌려준다.
// Node(server.js)와 Worker(src/worker.js)가 같은 코드를 쓴다. 저장소는 store.saveDiag/getDiag/purgeDiag 를 함께 쓰되
// 세션에 kind:'klt' 를 남겨 계통 진단(diag) 세션과 구분한다.
const TTL_MS = 6 * 3600 * 1000; // 진행 중인 세션은 6시간 안에 마치도록 한다
const MAX_RECORDS = 12; // 학생 1명이 보관하는 레벨테스트 결과 수(서버 sanitizer 와 같다)

const rid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2, 8)}`);
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function createKlt({ data, engine, fail }) {
  const { curriculum, bank } = data;
  const err = (code, key) => { throw (fail ? fail(code, key) : Object.assign(new Error(key), { code, key })); };
  const info = (id) => {
    const n = curriculum.node(id) || {};
    const L = curriculum.level(n.level) || {};
    return {
      unit: n.unit || '', unitVi: n.unitVi || '', strand: n.strand || '', level: n.level || '',
      strandLabel: n.strandLabel || '', strandLabelVi: n.strandLabelVi || '',
      levelLabel: L.label || '', levelLabelVi: L.label ? `${L.label} · ${L.vi}` : '', levelName: L.ko || '', levelNameVi: L.vi || '',
    };
  };
  const decorate = (q) => (q ? { ...q, ...info(q.nodeId) } : null);
  const brief = (s) => ({
    id: s.id, learnerId: s.learnerId, kind: 'klt', startLevel: s.startLevel,
    asked: s.state?.asked || 0, max: s.state?.cfg?.maxQuestions || 0, planned: 20,
    done: !!s.done, createdAt: s.createdAt, updatedAt: s.updatedAt,
  });

  async function start({ store, learnerId, startLevel, variant }) {
    if (startLevel && curriculum.levelIndexOf(startLevel) < 0) err(400, 'kltLevel');
    // 같은 단원의 두 문항 중 한 벌을 골라 재응시 때 문항이 겹치지 않게 한다(기본: 무작위).
    const v = variant === 0 || variant === 1 ? variant : Math.floor(Math.random() * 2);
    const out = engine.start({ curriculum, bank, startLevel, variant: v });
    const now = Date.now();
    const session = { id: rid(), kind: 'klt', learnerId, startLevel: out.state.startLevel, variant: v, state: out.state, createdAt: now, updatedAt: now, done: false, result: null };
    await store.saveDiag(session);
    try { await store.purgeDiag(now - TTL_MS * 8); } catch { /* 정리 실패는 응시에 영향 없음 */ }
    return { session: brief(session), question: decorate(out.question) };
  }

  async function answer({ store, sessionId, choice }) {
    const s = await store.getDiag(sessionId);
    if (!s || s.kind !== 'klt') err(404, 'kltNotFound');
    if (Date.now() - (s.updatedAt || 0) > TTL_MS) err(410, 'kltExpired');
    if (s.done) return { session: brief(s), question: null, feedback: null, decided: null, done: true, result: s.result, record: null };
    const out = engine.answer(s.state, choice, { curriculum, bank });
    s.state = out.state;
    s.updatedAt = Date.now();
    let result = null, record = null;
    if (!out.question) {
      result = engine.result(s.state, { curriculum });
      s.done = true; s.result = result;
      record = engine.toRecord(result, { date: dayKey(), at: new Date().toISOString(), id: rid() });
    }
    await store.saveDiag(s);
    return { session: brief(s), question: decorate(out.question), feedback: out.feedback, decided: out.decided, done: !!s.done, result, record };
  }

  // 응시 도중 화면을 다시 열 때(진행 상태와 현재 문항)
  async function resume({ store, sessionId }) {
    const s = await store.getDiag(sessionId);
    if (!s || s.kind !== 'klt') err(404, 'kltNotFound');
    if (Date.now() - (s.updatedAt || 0) > TTL_MS) err(410, 'kltExpired');
    const question = s.done || !s.state?.current ? null : decorate(engine.questionFor(s.state, bank));
    return { session: brief(s), question, done: !!s.done, result: s.result };
  }

  return { start, answer, resume, brief, TTL_MS, MAX_RECORDS };
}

module.exports = { createKlt, TTL_MS, MAX_RECORDS };
