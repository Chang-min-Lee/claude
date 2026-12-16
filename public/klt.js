// 한국어 레벨테스트 화면: ①안내·시작 ②적응형 응시(레벨 블록) ③판정 리포트(등급·강약점·추천 반·로드맵)
// 채점·판정은 서버(/api/klt/*)가 한다. 로그인 전(체험)·미리보기에서는 브라우저에서 같은 엔진(public/klt-engine.js)으로 계산한다.
let kl = { mode: 'home', session: null, question: null, feedback: null, decided: null, trail: [], records: [], local: false, msg: '', result: null, detail: null };

const KCUR = () => KLT_DATA.curriculum;
const kLevel = (id) => KCUR().level(id);
const kClass = (id) => kLevel(id) ? KCUR().classOf(id) : null;
const kStrand = (id) => KCUR().strands[id] || { ko: id, vi: id };
const kLevelText = (id) => { const l = kLevel(id); return l ? (lang === 'vi' ? `${l.label} · ${l.vi}` : `${l.label} · ${l.ko}`) : '-'; };
const bi = (pair) => (pair ? pair[lang] || pair.ko || '' : '');
const kltHistory = () => (Array.isArray(state.klt) ? state.klt : []).filter((r) => r && r.level);
const kltLatest = () => kltHistory()[0] || null;
const kltLearnerId = () => (state.viewAs ? state.viewAs.id : undefined);
const kltCanWrite = () => !state.ro;
const kltLocalMode = () => !state.token || PREVIEW;

// ---------- 화면 ----------
function renderKlt(app) {
  if (kl.mode === 'take') return renderKltTake(app);
  if (kl.mode === 'result') return renderKltResult(app);
  if (kl.mode === 'detail' && kl.detail) return renderKltDetail(app, kl.detail);
  return renderKltHome(app);
}

function renderKltHome(app) {
  const cur = KCUR();
  const latest = kltLatest();
  const history = kltHistory();
  app.innerHTML = `<div class="card"><h2>${t('kl_title')}</h2><p class="sub">${t('kl_sub')}</p>
      <div class="chips">${cur.strandIds.map((s) => `<span class="tag">${esc(kStrand(s).ko)}${lang === 'ko' ? `<span class="sub"> · ${esc(kStrand(s).vi)}</span>` : ''}</span>`).join('')}</div>
      ${isKorean() ? `<div class="kv"><span>${t('adult_purpose')}</span><b>${purposeLabel(koreanGoal().purpose)}</b></div><div class="kv"><span>${t('adult_target')}</span><b>${adultLevelLabel(koreanGoal().targetLevel)}</b></div>` : ''}
      <p class="sub" style="margin-top:10px">${t('kl_levels')}</p>
      <p class="sub">${t('kl_note')}</p>
      <div class="actions"><button class="primary" id="klstart">${state.viewAs ? t('kl_teacher_run') : t('kl_start')}</button><span class="sub">${t('kl_questions')}</span></div>
      ${kltLocalMode() ? `<p class="sub">${t('kl_local_note')}</p>` : ''}
      ${kl.msg ? `<p class="sub">${esc(kl.msg)}</p>` : ''}</div>
    ${latest ? `<div class="card"><h2>${t('kl_summary')}</h2><div class="kv"><span><b>${esc(kLevelText(latest.level))}</b> · ${esc(kClass(latest.level) ? (lang === 'vi' ? kClass(latest.level).vi : kClass(latest.level).ko) : '')} <span class="sub">(${esc(latest.date)})</span></span><button class="sub" data-kh="0">${t('kl_detail')}</button></div>
      <p class="sub">${esc(kltWeakLine(latest))}</p></div>` : ''}
    <div class="card"><h2>${t('kl_history')}</h2>${history.length ? history.map((r, i) => `<div class="kv"><span>${esc(r.date)} · ${esc(kLevelText(r.level))}${r.classId && kClass(r.level) ? ' · ' + esc(lang === 'vi' ? kClass(r.level).vi : kClass(r.level).ko) : ''}</span><button class="sub" data-kh="${i}">${t('kl_detail')}</button></div>`).join('') : `<p class="sub">${t('kl_no_history')}</p>`}</div>`;
  $('#klstart').onclick = () => kltBegin();
  app.querySelectorAll('[data-kh]').forEach((b) => (b.onclick = () => {
    const rec = history[+b.dataset.kh];
    if (rec) { kl.detail = rec; kl.mode = 'detail'; render(); scrollTo(0, 0); }
  }));
}

// 결과 한 줄 요약(대시보드·리포트 공용)
function kltWeakLine(rec) {
  const weak = (rec.weaknesses || []).filter((s) => kStrand(s));
  if (!weak.length) return t('kl_no_weak');
  return `${t('kl_weak')}: ${weak.map((s) => (lang === 'vi' ? kStrand(s).vi : kStrand(s).ko)).join(' · ')}`;
}

// ---------- 응시 ----------
async function kltBegin() {
  kl.records = []; kl.trail = []; kl.feedback = null; kl.decided = null; kl.question = null; kl.msg = ''; kl.result = null; kl.detail = null;
  if (kltLocalMode()) { // 체험·미리보기: 브라우저에서 같은 엔진으로 계산
    kl.local = true;
    const out = KltEngine.start({ curriculum: KCUR(), bank: KLT_DATA.bank, variant: Math.random() < 0.5 ? 0 : 1 });
    kl.state = out.state;
    kl.session = { startLevel: out.state.startLevel, asked: 0, max: out.state.cfg.maxQuestions };
    kl.question = kltDecoQ(out.question);
    kl.mode = 'take'; render(); scrollTo(0, 0); return;
  }
  kl.local = false;
  try {
    const r = await api('/api/klt/start', { method: 'POST', body: { learnerId: kltLearnerId() } });
    kl.session = r.session; kl.question = kltDecoQ(r.question);
    kl.mode = 'take'; render(); scrollTo(0, 0);
  } catch (e) { kl.msg = e.message; kl.mode = 'home'; render(); }
}

function kltDecoQ(q) {
  if (!q) return null;
  const n = KCUR().node(q.nodeId) || {};
  const L = kLevel(q.level) || {};
  return { ...q, unit: n.unit || '', unitVi: n.unitVi || '', strandLabel: n.strandLabel || '', strandLabelVi: n.strandLabelVi || '', levelLabel: L.label || '', levelName: L.ko || '', levelNameVi: L.vi || '' };
}

function kltDecorate(decided) {
  if (!decided) return null;
  const L = kLevel(decided.level) || {};
  return { ...decided, levelLabel: L.label || '', levelName: L.ko || '', levelNameVi: L.vi || '' };
}

async function kltPick(choice) {
  if (!kl.question) return;
  const picked = choice;
  let out;
  if (kl.local) {
    const r = KltEngine.answer(kl.state, picked, { curriculum: KCUR(), bank: KLT_DATA.bank });
    kl.state = r.state;
    out = {
      question: kltDecoQ(r.question), feedback: r.feedback, decided: kltDecorate(r.decided), done: !r.question,
      result: r.question ? null : KltEngine.result(r.state, { curriculum: KCUR() }),
    };
    if (out.result) out.record = KltEngine.toRecord(out.result, { date: today(), at: new Date().toISOString(), id: 'local-' + Date.now() });
    out.session = { ...kl.session, asked: r.state.asked, max: r.state.cfg.maxQuestions };
  } else {
    try {
      out = await api('/api/klt/answer', { method: 'POST', body: { sessionId: kl.session.id, choice: picked } });
    } catch (e) { kl.msg = e.message; render(); return; }
  }
  kl.session = out.session || kl.session;
  kl.feedback = { ...(out.feedback || {}), picked, question: kl.question, decided: out.decided ? kltDecorate(out.decided) : null };
  if (out.decided) kl.trail.push(kltDecorate(out.decided));
  if (out.done) {
    kl.result = out.result || null;
    if (out.record) kl.records.push(out.record);
    kltRefresh();
  }
  kl.pending = out.question || null;
  render(); scrollTo(0, 0);
}

async function kltRefresh() {
  if (kl.local || !state.token) return;
  const id = kltLearnerId();
  try {
    const r = await api('/api/klt/results' + (id ? `?learnerId=${encodeURIComponent(id)}` : ''));
    state.klt = (r.klt || []).slice();
  } catch { /* 기록 갱신 실패는 결과 화면에 영향 없음 */ }
}

function kltTrailTag(d) {
  const cls = d.passed ? 'strong' : 'weak';
  const mark = d.passed ? '✓' : '✕';
  return `<span class="tag ${cls}">${esc(d.levelLabel)} ${d.correct}/${d.n} ${mark}</span>`;
}

function renderKltTake(app) {
  const s = kl.session || {}, q = kl.question, fb = kl.feedback;
  const asked = s.asked || 0, max = s.max || 20;
  const pct = Math.max(4, Math.min(100, Math.round((asked / max) * 100)));
  const viFirst = lang === 'vi';
  const stem = q ? (viFirst && q.qVi ? q.qVi : q.q) : '';
  const second = q ? (viFirst ? q.q : q.qVi) : '';
  const trail = kl.trail.slice(-6).map(kltTrailTag).join('');
  app.innerHTML = `<div class="card"><div class="row"><b>${t('kl_title')}</b><span class="sub">${q ? `${t('kl_checking')}: ${esc(kLevelText(q.level))} · ${esc(lang === 'vi' ? q.strandLabelVi : q.strandLabel)}` : t('kl_done')}</span><span class="sub" style="margin-left:auto">${t('kl_progress', { a: asked, b: max })}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    ${q ? `<p class="sub" style="margin-top:12px">${t('kl_q_num', { i: q.number })} · ${esc(lang === 'vi' ? q.strandLabelVi : q.strandLabel)} · ${esc(q.unit ? (lang === 'vi' ? q.unitVi : q.unit) : '')}</p>
        <h2 style="margin:6px 0 8px;white-space:pre-line">${esc(stem)}</h2>
        ${second ? `<p class="sub" style="white-space:pre-line;margin-bottom:14px">${esc(second)}</p>` : '<div style="height:8px"></div>'}
        ${q.choices.map((c, i) => {
          const vi = q.choicesVi ? q.choicesVi[i] : '';
          const main = lang === 'vi' && vi ? vi : c;
          const sub = vi && lang !== 'vi' ? `<span class="sub"> · ${esc(vi)}</span>` : '';
          const cls = fb && i === fb.picked ? (fb.correct ? 'on' : '') : '';
          return `<button class="choice ${cls}" data-k="${i}" ${fb ? 'disabled' : ''}>${'①②③④'[i]} ${esc(main)}${sub}</button>`;
        }).join('')}` : ''}
    ${fb ? `<div class="callout ${fb.correct ? '' : 'warn'}" style="border-radius:14px;padding:12px 14px;margin-top:14px"><b>${fb.correct ? '✅ ' + t('kl_correct') : '🔎 ' + t('kl_wrong')}</b>
        <p class="sub" style="margin:6px 0;white-space:pre-line">${esc(lang === 'vi' ? (fb.explainVi || fb.explain) : fb.explain)}</p>
        ${(lang === 'vi' ? fb.explain : fb.explainVi) ? `<p class="sub" style="margin:0;white-space:pre-line">${esc(lang === 'vi' ? fb.explain : fb.explainVi)}</p>` : ''}
        ${fb.decided ? `<p class="sub" style="margin:8px 0 0">${esc(kLevelText(fb.decided.level))} — ${fb.decided.passed ? t('kl_block_pass', { n: fb.decided.correct }) : t('kl_block_fail', { n: fb.decided.correct })}</p>` : ''}</div>` : ''}
    ${trail ? `<div class="sub" style="margin-top:12px">${t('kl_checking')}</div><div class="chips">${trail}</div>` : ''}
    <div class="actions" style="margin-top:14px">${fb ? (kl.pending ? `<button class="primary" id="klnext">${t('kl_next')}</button>` : `<button class="primary" id="kldone">${t('kl_show_result')}</button>`) : ''}<button id="klquit">${t('kl_back')}</button>${kl.msg ? `<span class="sub">${esc(kl.msg)}</span>` : ''}</div></div>`;
  app.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => kltPick(+b.dataset.k)));
  if ($('#klnext')) $('#klnext').onclick = () => { kl.question = kl.pending; kl.pending = null; kl.feedback = null; render(); scrollTo(0, 0); };
  if ($('#kldone')) $('#kldone').onclick = () => { kl.feedback = null; kl.mode = 'result'; render(); scrollTo(0, 0); };
  $('#klquit').onclick = () => { kl.mode = 'home'; kl.feedback = null; kl.question = null; render(); scrollTo(0, 0); };
}

// ---------- 결과 리포트 ----------
// 판정 카드: 저장된 기록(레벨·영역·취약)만으로도 그린다. 학생·강사·학부모 화면이 이 카드를 함께 쓴다.
function kltRecordCard(rec, { compact } = {}) {
  const level = kLevel(rec.level) || KCUR().levels[0];
  const out = KltEngine.outline(KCUR(), rec.level, rec.weaknesses || []);
  const cls = KCUR().classOf(rec.level) || KCUR().classes.beginner;
  const strands = (rec.strands || []).map((s) => ({ ...s, meta: kStrand(s.id), lvl: s.level ? kLevel(s.level) : null }));
  const reached = (s) => (s.lvl ? s.lvl.label : t('kl_not_yet'));
  const statusTag = (id) => {
    const weak = (rec.weaknesses || []).includes(id);
    const strong = (rec.strengths || []).includes(id);
    return weak ? `<span class="tag weak">${t('kl_weak')}</span>` : strong ? `<span class="tag strong">${t('kl_strength')}</span>` : `<span class="tag">${t('kl_stable')}</span>`;
  };
  return `<div class="card"><h2>${t('kl_result_title')} <span class="sub">${esc(rec.date || '')}</span></h2>
    <div class="tiles">
      <div class="tile"><b>${esc(lang === 'vi' ? `${level.label} · ${level.vi}` : `${level.label} · ${level.ko}`)}</b><span class="sub">${t('kl_level')}</span></div>
      <div class="tile"><b>${esc(lang === 'vi' ? cls.vi : cls.ko)}</b><span class="sub">${t('kl_class')}</span></div>
      <div class="tile"><b>${rec.asked || 0}</b><span class="sub">${t('kl_asked')}</span></div>
      <div class="tile"><b>${rec.asked ? Math.round(((rec.correct || 0) / rec.asked) * 100) : 0}%</b><span class="sub">${t('kl_accuracy')}</span></div>
    </div>
    <p class="sub">${esc(t('kl_focus'))}: ${esc(bi(out.focus))}</p>
    ${rec.truncated ? `<p class="sub">${t('kl_truncated')}</p>` : ''}
    <h3 style="margin:16px 0 6px">${t('kl_strands')}</h3>
    <table class="rtbl"><tbody>${strands.map((s) => `<tr><td class="k">${esc(lang === 'vi' ? s.meta.vi : s.meta.ko)} ${statusTag(s.id)}</td><td>${t('kl_reached')} <b>${esc(reached(s))}</b>${(rec.weaknesses || []).includes(s.id) ? `<br><span class="sub">${esc(lang === 'vi' ? `Xem lại ${s.meta.vi} (${out.level.units[s.id].vi}) của ${out.level.label}` : `${out.level.label} ${s.meta.ko} — ${out.level.units[s.id].ko}에서 막혔습니다.`)}</span>` : ''}</td></tr>`).join('')}</tbody></table>
    <h3 style="margin:16px 0 6px">${t('kl_cando')}</h3>
    <ul class="planlist" style="margin:0">${out.canDo.map((g) => `<li>${esc(bi(g))}</li>`).join('')}</ul>
    ${compact ? '' : `<h3 style="margin:18px 0 6px">${t('kl_roadmap')}</h3><p class="sub">${esc(t('kl_roadmap_note', { level: out.nextLevel.isTop ? level.label : out.nextLevel.label }))}</p>
      <ol class="planlist">${out.roadmap.map((r, i) => `<li><b>${esc(bi(r.title))}</b><br><span class="sub">${esc(bi(r.desc))}</span></li>`).join('')}</ol>`}
    <p class="sub" style="margin-top:12px">${esc(t('kl_next_level'))}: <b>${esc(out.nextLevel.isTop ? t('kl_top') : out.nextLevel.label)}</b></p></div>`;
}

function renderKltResult(app) {
  const rec = kl.records[kl.records.length - 1] || kl.records[0];
  const res = kl.result;
  const extra = res ? `<div class="card"><p class="sub">${esc(lang === 'vi' ? res.summary.vi : res.summary.ko)}</p><p class="sub">${esc(t(isStudent() ? 'kl_summary_note' : 'kl_summary_note_adult'))}</p></div>` : '';
  app.innerHTML = `<div class="card"><h2>${t('kl_this_run')}</h2><div class="actions"><button id="klhome">${t('kl_back')}</button><button class="primary" id="klagain">${t('kl_again')}</button></div>${kl.local ? `<p class="sub">${t('kl_local_note')}</p>` : ''}</div>
    ${extra}${rec ? kltRecordCard(rec) : ''}`;
  $('#klhome').onclick = () => { kl.mode = 'home'; render(); scrollTo(0, 0); };
  $('#klagain').onclick = () => { kl.mode = 'home'; kl.records = []; kl.result = null; render(); scrollTo(0, 0); };
}

function renderKltDetail(app, rec) {
  app.innerHTML = `<div class="card"><div class="row"><button id="klback">← ${t('kl_back')}</button></div></div>${kltRecordCard(rec)}`;
  $('#klback').onclick = () => { kl.mode = 'home'; kl.detail = null; render(); };
}

// ---------- 다른 화면(강사 대시보드·보호자 리포트)에서 쓰는 조각 ----------
function kltRowsHtml() {
  const latest = kltLatest();
  if (!latest) return `<p class="sub">${t('kl_no_history')}</p>`;
  const cls = KCUR().classOf(latest.level);
  return `<div class="kv"><span><b>${esc(kLevelText(latest.level))}</b> · ${esc(cls ? (lang === 'vi' ? cls.vi : cls.ko) : '')}</span><span class="sub">${esc(latest.date || '')}</span></div><p class="sub">${esc(kltWeakLine(latest))}</p>`;
}

// 인쇄 문서(학부모 리포트)에 들어가는 레벨테스트 표
function kltDocSection() {
  const recs = kltHistory().slice(0, 3);
  if (!recs.length) return '';
  return `<div class="docsec"><h3>${t('kl_title')}</h3><table class="rtbl"><tbody>${recs.map((r) => {
    const cls = KCUR().classOf(r.level);
    return `<tr><td class="k">${esc(r.date)}</td><td>${t('kl_level')}: <b>${esc(kLevelText(r.level))}</b> · ${t('kl_class')}: <b>${esc(cls ? (lang === 'vi' ? cls.vi : cls.ko) : '-')}</b><br><span class="sub">${esc(kltWeakLine(r))}</span></td></tr>`;
  }).join('')}</tbody></table></div>`;
}
