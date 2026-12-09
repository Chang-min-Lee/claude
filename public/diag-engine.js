// 계통(適応型) 진단 엔진 — 순수 함수. Node(서버·테스트)와 Worker(ESM 번들)에서 같은 코드를 쓴다.
// ----------------------------------------------------------------------------------------
// 동작
//  1) 시작 학년의 영역별 단원(entry)부터 한 단원씩 확인한다. (단원당 최대 maxItemsPerNode문항, 하나라도 틀리면 그 단원 실패)
//  2) 정답이면 같은 영역의 위 학년 단원으로 올라가(maxRise 학년까지) '도달 수준'을 확인한다.
//  3) 오답이면 그 단원의 선수 개념(prereqs)으로 내려가며 어디서 끊겼는지 추적한다.
//     (선수 개념 중 실패한 것이 없는 실패 단원 = Root Gap)
//  4) 결과: 도달 수준(reached) · 단절 지점(breakPoints/rootGap) · 보완 처방(recommendations)
// state 는 JSON 저장이 가능한 작은 객체이고, start/answer/result 는 state 를 바꾸지 않는다.
(function (root, factory) {
  const v = factory();
  if (typeof module === 'object' && module.exports) module.exports = v;
  else root.DiagEngine = v;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEFAULTS = { maxRise: 2, maxItemsPerNode: 2, maxQuestions: 30 };
  const SUBJECTS = ['kor', 'eng', 'math', 'sci', 'soc'];

  const clone = (v) => JSON.parse(JSON.stringify(v));
  const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };

  function questionOf(state, bank) {
    const cur = state.current;
    const item = (bank[cur.nodeId] || [])[cur.itemIndex];
    if (!item) return null;
    return { nodeId: cur.nodeId, itemIndex: cur.itemIndex, number: state.asked + 1, q: item.q, choices: item.choices.slice() };
  }

  // 다음에 평가할 단원을 정하고 문항을 꺼낸다. 남은 단원이 없으면 done.
  function pull(state, bank) {
    while (state.stack.length) {
      const task = state.stack.pop();
      if (state.visited[task.nodeId]) continue;
      const items = bank[task.nodeId] || [];
      if (!items.length) { state.visited[task.nodeId] = true; continue; } // 문항이 없는 단원은 건너뛴다
      if (state.asked >= state.cfg.maxQuestions) { state.truncated = true; break; }
      state.visited[task.nodeId] = true;
      state.records[task.nodeId] = { nodeId: task.nodeId, kind: task.kind, itemIndex: 0, asked: 0, correct: 0, status: null };
      state.current = { nodeId: task.nodeId, itemIndex: 0, kind: task.kind };
      return true;
    }
    state.current = null; state.done = true;
    return false;
  }

  function pushUp(state, curriculum) {
    const node = curriculum.node(state.current.nodeId);
    if (!node) return;
    const maxIdx = state.cfg.startIndex + state.cfg.maxRise;
    for (const up of curriculum.nextNodes(state.current.nodeId)) {
      if (curriculum.gradeIndexOf(up.grade) > maxIdx || state.visited[up.id]) continue;
      state.stack.push({ nodeId: up.id, kind: 'up' });
    }
  }

  function pushDown(state, curriculum) {
    const node = curriculum.node(state.current.nodeId);
    const pending = new Set(state.stack.map((t) => t.nodeId));
    const missing = (node?.prereqs || []).filter((p) => !state.visited[p] && !pending.has(p));
    for (let i = missing.length - 1; i >= 0; i--) state.stack.push({ nodeId: missing[i], kind: 'down' }); // 첫 선수 개념부터 확인
  }

  // 새 진단 세션 → { state, question }
  function start({ curriculum, bank, subject, startGrade, maxRise, maxItemsPerNode, maxQuestions }) {
    if (!curriculum || !bank) throw new Error('curriculum and bank are required');
    if (!SUBJECTS.includes(subject)) throw new Error(`unknown subject: ${subject}`);
    const startIndex = curriculum.gradeIndexOf(startGrade);
    if (startIndex < 0) throw new Error(`unknown grade: ${startGrade}`);
    const entries = curriculum.entryNodes(subject, startGrade);
    if (!entries.length) throw new Error(`no entry unit for ${subject} ${startGrade}`);
    const state = {
      v: 1, subject, startGrade,
      cfg: {
        startIndex,
        maxRise: num(maxRise, 0, 6, DEFAULTS.maxRise),
        maxItemsPerNode: num(maxItemsPerNode, 1, 3, DEFAULTS.maxItemsPerNode),
        maxQuestions: num(maxQuestions, 4, 60, DEFAULTS.maxQuestions),
      },
      stack: entries.slice().reverse().map((n) => ({ nodeId: n.id, kind: 'entry' })),
      visited: {}, records: {}, asked: 0, correct: 0, current: null, done: false, truncated: false,
    };
    pull(state, bank);
    return { state, question: state.current ? questionOf(state, bank) : null };
  }

  // 문항 하나에 답한다 → { state, question, feedback, decided }
  function answer(state, choice, { curriculum, bank } = {}) {
    if (!curriculum || !bank) throw new Error('curriculum and bank are required');
    if (state.done || !state.current) throw new Error('this session is finished');
    const next = clone(state);
    const cur = next.current;
    const rec = next.records[cur.nodeId];
    const item = (bank[cur.nodeId] || [])[cur.itemIndex];
    const picked = Number(choice);
    const correct = Number.isInteger(picked) && picked === item.answer;
    rec.asked++; if (correct) rec.correct++;
    next.asked++; if (correct) next.correct++;
    const maxItems = Math.min(next.cfg.maxItemsPerNode, (bank[cur.nodeId] || []).length);
    if (!correct) rec.status = 'fail';
    else if (cur.itemIndex + 1 >= maxItems) rec.status = 'pass';
    const feedback = { correct, explain: item.explain, nodeId: cur.nodeId };
    if (!rec.status) { // 같은 단원의 다음 문항
      next.current = { ...cur, itemIndex: cur.itemIndex + 1 };
      return { state: next, question: questionOf(next, bank), feedback, decided: null };
    }
    if (rec.status === 'pass' && (cur.kind === 'entry' || cur.kind === 'up')) pushUp(next, curriculum);
    if (rec.status === 'fail') pushDown(next, curriculum);
    next.current = null;
    pull(next, bank);
    return { state: next, question: next.current ? questionOf(next, bank) : null, feedback, decided: { nodeId: rec.nodeId, status: rec.status } };
  }

  // ---------- 결과 산출 ----------
  function rootsOf(curriculum, records) {
    return Object.values(records).filter((r) => r.status === 'fail')
      .filter((r) => !(curriculum.node(r.nodeId)?.prereqs || []).some((p) => records[p]?.status === 'fail'));
  }

  // fromId(위) 에서 prereqs 를 따라 toId(아래)로 내려가는 경로. [toId, ..., fromId]
  function pathTo(curriculum, fromId, toId) {
    if (fromId === toId) return [toId];
    const prev = { [fromId]: null }, queue = [fromId];
    while (queue.length) {
      const id = queue.shift();
      for (const p of curriculum.node(id)?.prereqs || []) {
        if (p in prev) continue;
        prev[p] = id;
        if (p === toId) { const out = []; let x = toId; while (x) { out.push(x); x = prev[x]; } return out; }
        queue.push(p);
      }
    }
    return [];
  }

  const info = (curriculum, id) => {
    const n = curriculum.node(id) || {};
    return { nodeId: id, unit: n.unit || '', label: n.label || '', grade: n.grade || '', gradeLabel: curriculum.gradeLabel(n.grade), strand: n.strand || '', strandLabel: curriculum.strandLabel(n.subject, n.strand), guide: n.guide || '' };
  };

  function result(state, { curriculum } = {}) {
    if (!curriculum) throw new Error('curriculum is required');
    const records = state.records;
    const meta = curriculum.subjects[state.subject] || {};
    const strandIds = [...new Set([
      ...curriculum.entryNodes(state.subject, state.startGrade).map((n) => n.strand),
      ...Object.values(records).map((r) => curriculum.node(r.nodeId)?.strand).filter(Boolean),
    ])];
    const roots = rootsOf(curriculum, records);
    const gradeAt = (id) => curriculum.gradeIndexOf(id);
    const entryStrands = new Set(curriculum.entryNodes(state.subject, state.startGrade).map((n) => n.strand)); // 통합 기초(base)는 진입 영역이 아니면 도달 수준 계산에서 빠진다

    const strands = strandIds.map((id) => {
      const recs = Object.values(records).filter((r) => curriculum.node(r.nodeId)?.strand === id);
      const passed = recs.filter((r) => r.status === 'pass').map((r) => r.nodeId).sort((a, b) => gradeAt(curriculum.node(b).grade) - gradeAt(curriculum.node(a).grade));
      const failed = recs.filter((r) => r.status === 'fail').map((r) => r.nodeId).sort((a, b) => gradeAt(curriculum.node(b).grade) - gradeAt(curriculum.node(a).grade));
      const strandRoots = roots.filter((r) => curriculum.node(r.nodeId)?.strand === id).sort((a, b) => gradeAt(curriculum.node(a.nodeId).grade) - gradeAt(curriculum.node(b.nodeId).grade));
      return {
        id, label: (meta.strands || {})[id] || id,
        reached: passed.length ? curriculum.node(passed[0]).grade : '',
        reachedLabel: passed.length ? curriculum.gradeLabel(curriculum.node(passed[0]).grade) : '',
        reachedUnit: passed.length ? curriculum.node(passed[0]).unit : '',
        gap: strandRoots.length ? strandRoots[0].nodeId : '',
        passed, failed, checked: recs.length,
      };
    });

    const reachedIdx = strands.map((s) => s.reached).map((g, i) => (g && (strands[i].id !== 'base' || entryStrands.has('base')) ? gradeAt(g) : -1)).filter((i) => i >= 0);
    const safeIdx = reachedIdx.length ? Math.min(...reachedIdx) : -1;  // 모든 영역에서 안정적으로 도달한 수준
    const bestIdx = reachedIdx.length ? Math.max(...reachedIdx) : -1;  // 가장 높이 올라간 영역
    const grade = (i) => (i < 0 ? { id: '', label: '' } : curriculum.grades[i]);

    const breakPoints = roots.map((r) => ({ ...info(curriculum, r.nodeId), root: true, attempts: r.asked, correct: r.correct }))
      .sort((a, b) => gradeAt(a.grade) - gradeAt(b.grade) || String(a.strand).localeCompare(String(b.strand)));

    // 보완 처방: Root Gap → 시작 학년 단원까지의 경로 중 아직 통과하지 못한 단원(우선순위 순)
    const plan = [];
    const seen = new Set();
    for (const b of breakPoints) {
      const entry = curriculum.entryNodes(state.subject, state.startGrade).find((n) => n.strand === b.strand);
      for (const id of (entry ? pathTo(curriculum, entry.id, b.nodeId) : [b.nodeId])) {
        if (seen.has(id) || records[id]?.status === 'pass') continue;
        seen.add(id);
        plan.push({ ...info(curriculum, id), reason: id === b.nodeId ? 'gap' : 'bridge' });
      }
    }
    plan.sort((a, b) => gradeAt(a.grade) - gradeAt(b.grade) || (a.reason === b.reason ? 0 : a.reason === 'gap' ? -1 : 1));
    plan.forEach((r, i) => { r.priority = i + 1; r.minutes = r.reason === 'gap' ? 60 : 40; });

    const rootGap = breakPoints[0] || null; // 가장 아래에서 무너진 지점
    const topGap = breakPoints.length ? breakPoints[breakPoints.length - 1] : null;
    const summary = [
      safeIdx >= 0 ? `도달 ${grade(safeIdx).label}` : '도달 확인 안 됨',
      rootGap ? `단절 ${rootGap.gradeLabel} ${rootGap.unit}` : '단절 없음',
      plan.length ? `보완 ${plan.length}단원` : '보완 없음',
    ].join(' · ');

    return {
      v: 1, subject: state.subject, subjectLabel: curriculum.subjectLabel(state.subject),
      startGrade: state.startGrade, startGradeLabel: curriculum.gradeLabel(state.startGrade),
      asked: state.asked, correct: state.correct, accuracy: state.asked ? Math.round((state.correct / state.asked) * 100) : 0,
      reached: { grade: grade(safeIdx).id, gradeLabel: grade(safeIdx).label, best: grade(bestIdx).id, bestLabel: grade(bestIdx).label },
      breakPoints,
      fails: Object.values(records).filter((r) => r.status === 'fail').map((r) => r.nodeId), // 사다리 그림용(실패한 모든 단원)
      rootGap: rootGap ? { nodeId: rootGap.nodeId, unit: rootGap.unit, label: rootGap.label, grade: rootGap.grade, gradeLabel: rootGap.gradeLabel, strand: rootGap.strand, strandLabel: rootGap.strandLabel } : null,
      topGap: topGap ? { nodeId: topGap.nodeId, unit: topGap.unit, gradeLabel: topGap.gradeLabel } : null,
      recommendations: plan,
      strands,
      truncated: !!state.truncated,
      complete: !breakPoints.length && strands.length > 0,
      summary,
    };
  }

  // 저장용 레코드(서버 sanitizer 와 같은 모양). 화면은 단원 이름을 계통도에서 다시 찾아 쓴다.
  function toRecord(res, { date, at, id } = {}) {
    return {
      id: id || '', date: date || '', at: at || '',
      subject: res.subject, startGrade: res.startGrade, asked: res.asked, correct: res.correct,
      reached: res.reached.grade, rootGap: res.rootGap ? res.rootGap.nodeId : '',
      breakPoints: res.breakPoints.map((b) => b.nodeId),
      fails: res.fails || [],
      recommendations: res.recommendations.map((r) => r.nodeId),
      strands: res.strands.map((s) => ({ id: s.id, reached: s.reached, gap: s.gap })),
      truncated: !!res.truncated,
    };
  }

  return { SUBJECTS, DEFAULTS, start, answer, result, toRecord, rootsOf, pathTo, questionFor: questionOf };
});
