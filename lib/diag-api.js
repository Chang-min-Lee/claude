// 계통 진단고사 서비스 — 세션 만들기 · 답 받기 · 채점/판정 · 저장.
// 채점은 서버에서만 한다: 문항의 정답·해설은 응답에 담지 않고, 판정이 끝난 뒤에만 해설을 돌려준다.
// Node(server.js)와 Worker(src/worker.js)가 같은 코드를 쓴다. 저장소는 store.saveDiag/getDiag/purgeDiag 를 쓴다.
const TTL_MS = 6 * 3600 * 1000; // 진행 중인 세션은 6시간 안에 마치도록 한다
const MAX_ROUNDS = 20; // 학생 1명이 보관하는 과목별 결과 수(서버 sanitizer 와 같다)

const rid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `d${Date.now()}${Math.random().toString(36).slice(2, 8)}`);
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function createDiag({ data, engine, fail }) {
  const { curriculum, bank } = data;
  const err = (code, key) => { throw (fail ? fail(code, key) : Object.assign(new Error(key), { code, key })); };
  const info = (id) => {
    const n = curriculum.node(id) || {};
    return { unit: n.unit || '', label: n.label || '', grade: n.grade || '', gradeLabel: curriculum.gradeLabel(n.grade), strand: n.strand || '', strandLabel: curriculum.strandLabel(n.subject, n.strand) };
  };
  const decorate = (q) => (q ? { ...q, ...info(q.nodeId) } : null);
  const brief = (s) => ({ id: s.id, learnerId: s.learnerId, subject: s.subject, subjectLabel: curriculum.subjectLabel(s.subject), startGrade: s.startGrade, startGradeLabel: curriculum.gradeLabel(s.startGrade), asked: s.state?.asked || 0, max: s.state?.cfg?.maxQuestions || 0, done: !!s.done, createdAt: s.createdAt, updatedAt: s.updatedAt });

  async function start({ store, learnerId, subject, startGrade, maxRise }) {
    if (!engine.SUBJECTS.includes(subject)) err(400, 'diagSubject');
    if (curriculum.gradeIndexOf(startGrade) < 0) err(400, 'diagGrade');
    const out = engine.start({ curriculum, bank, subject, startGrade, maxRise });
    const now = Date.now();
    const session = { id: rid(), learnerId, subject, startGrade, state: out.state, createdAt: now, updatedAt: now, done: false, result: null };
    await store.saveDiag(session);
    try { await store.purgeDiag(now - TTL_MS * 8); } catch { /* 정리 실패는 응시에 영향 없음 */ }
    return { session: brief(session), question: decorate(out.question) };
  }

  async function answer({ store, sessionId, choice }) {
    const s = await store.getDiag(sessionId);
    if (!s) err(404, 'diagNotFound');
    if (Date.now() - (s.updatedAt || 0) > TTL_MS) err(410, 'diagExpired');
    if (s.done) return { session: brief(s), question: null, done: true, result: s.result, record: null };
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
    const decided = out.decided ? { ...out.decided, ...info(out.decided.nodeId) } : null;
    return { session: brief(s), question: decorate(out.question), feedback: out.feedback, decided, done: !!s.done, result, record };
  }

  // 응시 도중 화면을 다시 열 때(진행 상태와 현재 문항)
  async function resume({ store, sessionId }) {
    const s = await store.getDiag(sessionId);
    if (!s) err(404, 'diagNotFound');
    if (Date.now() - (s.updatedAt || 0) > TTL_MS) err(410, 'diagExpired');
    const question = s.done || !s.state?.current ? null : decorate(engine.questionFor(s.state, bank));
    return { session: brief(s), question, done: !!s.done, result: s.result };
  }

  return { start, answer, resume, brief, TTL_MS, MAX_ROUNDS };
}

module.exports = { createDiag, TTL_MS, MAX_ROUNDS };
