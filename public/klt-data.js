// 한국어 레벨테스트 데이터 묶음: 레벨 계통도 + 문항 은행을 하나로 합친다.
// 문항 원본의 정답 위치는 줄기 글자의 해시로 다시 정해 네 자리에 고르게 퍼뜨린다(항상 첫 보기가 정답인 식의 찍기 방지).
// 베트남어 보기(choicesVi)가 있으면 같은 자리 이동을 그대로 적용해 한국어 보기와 짝을 맞춘다.
(function (root, factory) {
  const v = factory();
  if (typeof module === 'object' && module.exports) module.exports = v;
  else root.KLT_DATA = v;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const CJS = typeof module === 'object' && module.exports;
  const curriculum = CJS ? require('./klt-curriculum.js') : globalThis.KLT_CURRICULUM;
  const raw = CJS ? require('./klt-bank.js') : globalThis.KLT_BANK_RAW;

  const slotOf = (seed) => { let h = 11; for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0; return h % 4; };
  const place = (list, correctIdx, slot) => {
    const correct = list[correctIdx];
    const rest = list.filter((_, i) => i !== correctIdx);
    rest.splice(slot, 0, correct);
    return rest;
  };

  const bank = {};
  const counts = { items: 0, byStrand: {}, byLevel: {} };
  for (const [nodeId, rows] of Object.entries(raw || {})) {
    bank[nodeId] = rows.map((row, i) => {
      const slot = slotOf(row.q + '#' + i);
      const answer = row.answer ?? 0;
      const node = curriculum.node(nodeId) || {};
      const out = {
        q: row.q, qVi: row.qVi || '', choices: place(row.choices, answer, slot), answer: slot,
        explain: row.explain || '', explainVi: row.explainVi || '',
        level: node.level || '', strand: node.strand || '',
      };
      if (row.choicesVi) out.choicesVi = place(row.choicesVi, answer, slot);
      return out;
    });
    counts.items += rows.length;
    const node = curriculum.node(nodeId) || {};
    counts.byLevel[node.level] = (counts.byLevel[node.level] || 0) + rows.length;
    counts.byStrand[node.strand] = (counts.byStrand[node.strand] || 0) + rows.length;
  }

  const itemsOf = (nodeId) => bank[nodeId] || [];
  const stats = () => ({
    levels: curriculum.levels.length, nodes: curriculum.nodes.length, items: counts.items,
    perLevel: curriculum.levels.map((L) => ({ id: L.id, label: L.label, items: counts.byLevel[L.id] || 0 })),
    perStrand: curriculum.strandIds.map((s) => ({ id: s, label: curriculum.strands[s].ko, items: counts.byStrand[s] || 0 })),
  });

  return { version: 1, track: 'klt', curriculum, bank, itemsOf, stats };
});
