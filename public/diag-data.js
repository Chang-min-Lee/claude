// 계통 진단고사 데이터 묶음: 교육과정 계통도 + 과목별 문항 은행을 하나로 합친다.
// 문항 원본([줄기, 정답, [오답3], 해설])을 화면·엔진이 쓰는 {q, choices, answer, explain} 로 바꾸고,
// 정답 위치는 줄기 글자의 해시로 정해 네 자리에 고르게 퍼뜨린다(항상 ①이 정답인 식의 찍기 방지).
(function (root, factory) {
  const v = factory();
  if (typeof module === 'object' && module.exports) module.exports = v;
  else root.DIAG_DATA = v;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const CJS = typeof module === 'object' && module.exports;
  const curriculum = CJS ? require('./diag-curriculum.js') : globalThis.DIAG_CURRICULUM;
  const raw = CJS
    ? { kor: require('./diag-bank-kor.js'), eng: require('./diag-bank-eng.js'), math: require('./diag-bank-math.js'), sci: require('./diag-bank-sci.js'), soc: require('./diag-bank-soc.js') }
    : globalThis.DIAG_BANKS;

  const slotOf = (seed) => { let h = 7; for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0; return h % 4; };

  const bank = {};
  const counts = {};
  for (const [subject, nodes] of Object.entries(raw || {})) {
    counts[subject] = 0;
    for (const [nodeId, rows] of Object.entries(nodes)) {
      bank[nodeId] = rows.map((row, i) => {
        const [q, correct, wrong, explain] = row;
        const slot = slotOf(q + '#' + i);
        const choices = wrong.slice();
        choices.splice(slot, 0, correct);
        return { q, choices, answer: slot, explain };
      });
      counts[subject] += rows.length;
    }
  }

  const itemsOf = (nodeId) => bank[nodeId] || [];
  const stats = () => ({
    nodes: curriculum.nodes.length,
    items: Object.values(bank).reduce((a, list) => a + list.length, 0),
    bySubject: Object.fromEntries(curriculum.subjectIds.map((s) => [s, {
      nodes: curriculum.nodesOf(s).length,
      items: counts[s] || 0,
      strands: Object.keys(curriculum.subjects[s].strands).length,
      grades: [...new Set(curriculum.nodesOf(s).map((n) => n.grade))].length,
    }])),
  });

  return { version: 1, curriculum, bank, itemsOf, stats };
});
