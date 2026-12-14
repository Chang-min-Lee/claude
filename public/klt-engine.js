// 한국어 레벨테스트 적응형 판정 엔진 — 순수 함수(서버·브라우저가 같은 코드를 쓴다).
// -------------------------------------------------------------------------
// 방식(레벨 블록 사다리)
//  1) 한 레벨을 '블록'으로 본다: 영역 4개(한글·발음 / 필수 어휘 / 조사·문법 / 회화·독해)에서 한 문항씩 = 4문항.
//  2) 블록을 통과하면(4문항 중 3문항 이상) 두 단계 위 레벨을 확인한다(위로 오르기).
//  3) 블록에서 막히면 한 단계 아래 레벨을 확인해 경계를 확정한다(아래로 내려가기). 한 번 내려간 블록으로 판정이 끝난다.
//  4) Level 0 에서 막히면 두 번째 문항으로 한 번 더 확인해 '완전 입문'인지, 자모 일부를 아는지 가른다.
//  → 보통 16문항(최대 20문항)으로 판정하고, 문항 상한에 닿으면 truncated 로 알린다.
// 판정 등급 = 통과한 가장 높은 레벨(없으면 Level 0). 영역별로 '어느 레벨까지 통과했는지'를 남겨 강점/취약을 낸다.
(function (root, factory) {
  const v = factory();
  if (typeof module === 'object' && module.exports) module.exports = v;
  else root.KltEngine = v;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEFAULTS = { rise: 2, passMark: 3, maxQuestions: 20 };
  const PER_BLOCK = 4; // 영역 4개 × 1문항

  const clone = (v) => JSON.parse(JSON.stringify(v));
  const num = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };
  const nodeId = (level, strand) => `${level}-${strand}`;

  function questionOf(state, bank) {
    const c = state.current;
    if (!c) return null;
    const item = (bank[nodeId(c.level, c.strand)] || [])[c.itemIndex];
    if (!item) return null;
    return {
      nodeId: nodeId(c.level, c.strand), level: c.level, levelIndex: c.levelIndex, strand: c.strand,
      itemIndex: c.itemIndex, kind: c.kind, number: state.asked + 1,
      q: item.q, qVi: item.qVi, choices: item.choices.slice(), choicesVi: item.choicesVi ? item.choicesVi.slice() : null,
    };
  }

  // 레벨 하나를 블록(영역 4문항)으로 예약한다.
  function pushBlock(state, levelIndex, itemIndex, kind, curriculum) {
    const levelId = curriculum.levelIds[levelIndex];
    state.visited[levelId] = true;
    for (let s = 0; s < curriculum.strandIds.length; s++) {
      state.tasks.push({ level: levelId, levelIndex, strand: curriculum.strandIds[s], itemIndex, kind });
    }
    state.blk = { level: levelId, levelIndex, itemIndex, kind, correct: 0, n: 0 };
  }

  function pull(state) {
    while (state.tasks.length) {
      const t = state.tasks.shift();
      if (!state.current && t) { state.current = t; return true; }
    }
    state.current = null; state.done = true;
    return false;
  }

  // 블록이 끝났을 때 다음에 확인할 레벨. null 이면 판정 종료.
  function closeBlock(state, curriculum) {
    const blk = state.blk;
    const need = Math.min(state.cfg.passMark, PER_BLOCK);
    const passed = blk.correct >= need;
    state.blocks.push({ level: blk.level, levelIndex: blk.levelIndex, itemIndex: blk.itemIndex, kind: blk.kind, correct: blk.correct, n: blk.n, passed });
    state.blk = null;
    if (passed) state.passed[blk.level] = true;
    else if (state.failedAt === null) state.failedAt = blk.levelIndex;

    // Level 0 재확인 블록
    if (blk.kind === 'confirm') {
      if (passed) { // 자모를 실제로 읽을 수 있음 → 위 레벨로 이어서 확인
        const up = blk.levelIndex + 1;
        if (up < curriculum.levelIds.length && !state.visited[curriculum.levelIds[up]]) return { levelIndex: up, itemIndex: 0, kind: 'probe' };
      }
      return null;
    }
    if (passed) {
      if (state.failedAt !== null) return null; // 한 번 막힌 뒤에는 올라가지 않는다
      const last = curriculum.levelIds.length - 1;
      if (blk.levelIndex >= last) return null;
      let nxt = Math.min(last, blk.levelIndex + state.cfg.rise);
      while (nxt <= last && state.visited[curriculum.levelIds[nxt]]) nxt++;
      return nxt <= last ? { levelIndex: nxt, itemIndex: 0, kind: 'probe' } : null;
    }
    if (blk.levelIndex === 0) { // 바닥: 같은 레벨의 두 번째 문항으로 한 번 더 확인
      const already = state.blocks.some((b) => b.kind === 'confirm');
      return already ? null : { levelIndex: 0, itemIndex: state.cfg.variant ? 0 : 1, kind: 'confirm' }; // 다른 벌의 문항으로 다시 확인
    }
    const down = blk.levelIndex - 1; // 경계 확정: 한 단계 아래
    return state.visited[curriculum.levelIds[down]] ? null : { levelIndex: down, itemIndex: 0, kind: 'probe' };
  }

  // variant 0/1: 같은 단원의 두 문항 중 어느 벌로 물을지(재응시 때 문항이 겹치지 않게 서버가 고른다).
  function start({ curriculum, bank, startLevel, rise, passMark, maxQuestions, variant }) {
    if (!curriculum || !bank) throw new Error('curriculum and bank are required');
    const startIndex = startLevel ? curriculum.levelIndexOf(startLevel) : 0;
    if (startIndex < 0) throw new Error(`unknown level: ${startLevel}`);
    const state = {
      v: 1, track: 'klt', startLevel: curriculum.levelIds[startIndex],
      cfg: { rise: num(rise, 1, 4, DEFAULTS.rise), passMark: num(passMark, 2, 4, DEFAULTS.passMark), maxQuestions: num(maxQuestions, 8, 40, DEFAULTS.maxQuestions), variant: Number(variant) === 1 ? 1 : 0 },
      asked: 0, correct: 0, tasks: [], current: null, blk: null, blocks: [], history: [],
      visited: {}, passed: {}, failedAt: null, done: false, truncated: false,
    };
    pushBlock(state, startIndex, state.cfg.variant, 'probe', curriculum);
    pull(state);
    return { state, question: questionOf(state, bank) };
  }

  function answer(state, choice, { curriculum, bank } = {}) {
    if (!curriculum || !bank) throw new Error('curriculum and bank are required');
    if (state.done || !state.current) throw new Error('this session is finished');
    const next = clone(state);
    const cur = next.current;
    const item = (bank[nodeId(cur.level, cur.strand)] || [])[cur.itemIndex];
    const picked = Number(choice);
    const correct = Number.isInteger(picked) && picked === item.answer;
    next.asked++; if (correct) next.correct++;
    next.history.push({ level: cur.level, strand: cur.strand, itemIndex: cur.itemIndex, kind: cur.kind, correct });
    next.blk.correct += correct ? 1 : 0; next.blk.n++;
    const feedback = {
      correct, explain: item.explain, explainVi: item.explainVi,
      nodeId: nodeId(cur.level, cur.strand), level: cur.level, strand: cur.strand, levelIndex: cur.levelIndex,
    };
    next.current = null;
    let decided = null;
    if (next.blk.n >= PER_BLOCK) {
      decided = { level: cur.level, levelIndex: cur.levelIndex, kind: cur.kind, correct: next.blk.correct, n: next.blk.n };
      const nb = next.blk;
      const step = closeBlock(next, curriculum);
      decided.passed = next.blocks[next.blocks.length - 1].passed;
      decided.strandNodeIds = curriculum.strandIds.map((s) => nodeId(nb.level, s));
      decided.nextLevel = step ? curriculum.levelIds[step.levelIndex] : null;
      if (step) {
        if (next.asked + PER_BLOCK > next.cfg.maxQuestions) { next.truncated = true; next.done = true; return { state: next, question: null, feedback, decided }; }
        pushBlock(next, step.levelIndex, step.itemIndex, step.kind, curriculum);
      }
    }
    if (!next.done && !pull(next)) next.done = true;
    if (next.asked >= next.cfg.maxQuestions && next.current) { next.truncated = true; next.current = null; next.done = true; }
    return { state: next, question: next.current ? questionOf(next, bank) : null, feedback, decided };
  }

  // ---------- 판정 결과 ----------
  // 레벨 하나의 안내 문구(추천 반·로드맵·할 수 있는 것)를 계통도에서 만든다.
  // 저장된 기록(레벨 + 취약 영역 id)만으로도 같은 리포트를 다시 그릴 수 있게 엔진과 화면이 함께 쓴다.
  function outline(curriculum, levelId, weaknesses) {
    const L = curriculum.level(levelId) || curriculum.levels[0];
    const idx = curriculum.levelIndexOf(L.id);
    const cls = curriculum.classOf(L.id) || curriculum.classes.beginner;
    const isTop = idx === curriculum.levels.length - 1;
    const nextLevel = curriculum.levels[Math.min(curriculum.levels.length - 1, idx + 1)];
    const studyLevel = isTop ? L : nextLevel;
    const weak = (weaknesses || []).filter((id) => curriculum.strands[id]);
    const weakKo = weak.map((s) => `${curriculum.strands[s].ko}(${L.units[s].ko})`).join(' · ');
    const weakVi = weak.map((s) => `${curriculum.strands[s].vi} (${L.units[s].vi})`).join(' · ');
    const shortVi = (x) => (x.topik > 0 ? `TOPIK ${x.topik}` : 'Level 0');
    const roadmap = [
      {
        title: { ko: '약점 보완', vi: 'Bổ sung điểm yếu' },
        desc: weak.length
          ? { ko: `${weakKo}부터 다시 확인합니다.`, vi: `Xem lại từ ${weakVi}.` }
          : { ko: '모든 영역이 판정 등급과 같거나 높습니다. 다음 단계로 넘어갑니다.', vi: 'Tất cả kỹ năng đều ngang hoặc trên trình độ được đánh giá. Chuyển sang bước tiếp theo.' },
      },
      {
        title: { ko: isTop ? '등급 유지·심화' : `${studyLevel.label} 준비`, vi: isTop ? 'Duy trì và nâng cao' : `Chuẩn bị ${shortVi(studyLevel)}` },
        desc: { ko: studyLevel.steps.slice(0, 2).map((x) => x.ko).join(' · '), vi: studyLevel.steps.slice(0, 2).map((x) => x.vi).join(' · ') },
      },
      { title: { ko: '반 배정', vi: 'Xếp lớp' }, desc: { ko: `${cls.ko} — ${cls.noteKo}`, vi: `${cls.vi} — ${cls.noteVi}` } },
      { title: { ko: '다음 확인', vi: 'Lần kiểm tra tiếp theo' }, desc: { ko: '4주 뒤 같은 레벨테스트로 다시 확인합니다.', vi: 'Kiểm tra lại bằng bài test này sau 4 tuần.' } },
    ];
    return {
      level: L, classId: cls.id, className: cls.ko, classNameVi: cls.vi, classNote: cls.noteKo, classNoteVi: cls.noteVi,
      focus: { ko: L.focusKo, vi: L.focusVi }, canDo: L.goals.map((g) => ({ ko: g.ko, vi: g.vi })), roadmap,
      nextLevel: { id: nextLevel.id, label: nextLevel.label, labelVi: `${nextLevel.label} · ${nextLevel.vi}`, isTop },
    };
  }

  function result(state, { curriculum } = {}) {
    if (!curriculum) throw new Error('curriculum is required');
    const LS = curriculum.levels;
    const passedLevels = state.blocks.filter((b) => b.passed).map((b) => b.levelIndex);
    const judgedIdx = passedLevels.length ? Math.max(...passedLevels) : 0; // 통과한 레벨이 없으면 Level 0
    const judged = LS[judgedIdx];
    const failedLevels = state.blocks.filter((b) => !b.passed).map((b) => b.levelIndex);
    const topFail = failedLevels.length ? Math.min(...failedLevels) : null;

    const strands = curriculum.strandIds.map((sid) => {
      const meta = curriculum.strands[sid];
      const recs = state.history.filter((h) => h.strand === sid);
      const correctRecs = recs.filter((h) => h.correct);
      const topIdx = correctRecs.length ? Math.max(...correctRecs.map((h) => curriculum.levelIndexOf(h.level))) : -1;
      const lvl = topIdx >= 0 ? LS[topIdx] : null;
      const status = topIdx > judgedIdx ? 'strength' : topIdx === judgedIdx ? 'stable' : 'weak';
      const unitLevel = status === 'weak' ? (lvl ? LS[Math.min(LS.length - 1, topIdx + 1)] : judged) : (lvl || judged);
      const node = curriculum.node(nodeId(unitLevel.id, sid)) || {};
      return {
        id: sid, label: meta.ko, labelVi: meta.vi, status,
        level: lvl ? lvl.id : '', levelLabel: lvl ? lvl.label : '', levelLabelVi: lvl ? `${lvl.label} · ${lvl.vi}` : '',
        asked: recs.length, correct: correctRecs.length,
        unit: node.unit || '', unitVi: node.unitVi || '', unitLevel: unitLevel.id, unitLevelLabel: unitLevel.label,
      };
    });
    const weaknesses = strands.filter((s) => s.status === 'weak').map((s) => s.id);
    const strengths = strands.filter((s) => s.status === 'strength').map((s) => s.id);
    const stable = strands.filter((s) => s.status === 'stable').map((s) => s.id);
    const out = outline(curriculum, judged.id, weaknesses);
    const noteOf = (s) => (s.status === 'weak'
      ? { ko: `${judged.label} ${s.label} — ${s.unit}에서 막혔습니다.`, vi: `Bị mắc ở ${s.labelVi} (${s.unitVi}) của ${judged.label} · ${judged.vi}.` }
      : { ko: `${s.label}는 ${s.levelLabel || judged.label} ${s.unit}까지 통과했습니다.`, vi: `Đã vượt qua ${s.labelVi} đến ${s.levelLabel || judged.label} (${s.unitVi}).` });

    return {
      v: 1, track: 'klt', asked: state.asked, correct: state.correct,
      accuracy: state.asked ? Math.round((state.correct / state.asked) * 100) : 0,
      level: judged.id, levelLabel: judged.label, levelLabelVi: `${judged.label} · ${judged.vi}`,
      levelName: judged.ko, levelNameVi: judged.vi, levelIndex: judgedIdx, topik: judged.topik,
      judgedBy: passedLevels.length ? 'test' : 'floor',
      className: out.className, classNameVi: out.classNameVi, classId: out.classId, classNote: out.classNote, classNoteVi: out.classNoteVi,
      focus: out.focus, canDo: out.canDo, nextLevel: out.nextLevel,
      strands: strands.map((s) => ({ ...s, note: noteOf(s) })),
      strengths, weaknesses, stable, roadmap: out.roadmap,
      complete: !state.truncated && state.blocks.length > 0, truncated: !!state.truncated,
      blocks: state.blocks.map((b) => ({ level: b.level, passed: b.passed, correct: b.correct, n: b.n, kind: b.kind })),
      summary: { ko: `${judged.label} · ${judged.ko} · ${out.className}`, vi: `${judged.label} · ${judged.vi} · ${out.classNameVi}` },
      gapAbove: topFail !== null ? LS[topFail].id : '',
    };
  }

  // 저장용 레코드(서버 sanitizer 와 같은 모양). 이름·문구는 화면에서 계통도로 다시 만든다.
  function toRecord(res, { date, at, id } = {}) {
    return {
      id: id || '', date: date || '', at: at || '',
      level: res.level, asked: res.asked, correct: res.correct, classId: res.classId,
      strands: res.strands.map((s) => ({ id: s.id, level: s.level })),
      weaknesses: res.weaknesses.slice(), strengths: res.strengths.slice(),
      complete: !!res.complete, truncated: !!res.truncated,
    };
  }

  return { DEFAULTS, PER_BLOCK, start, answer, result, toRecord, outline, questionFor: questionOf };
});
