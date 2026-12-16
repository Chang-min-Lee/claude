// 사용자 데이터(동기화 키) 서버 검증. 알려진 필드만, 길이·범위를 제한해서 저장한다.
const GROUPS = ['elementary', 'middle', 'high', 'college', 'adult'];
// 학습 트랙: student = 학생(초1~고3 교과·학부모 리포트), adult = 성인(목표·학습계획·스터디카페),
// korean = 한국어 학습(레벨테스트 TOPIK·학습 목적·목표 급수·영역별 로드맵)
// 계정(user.track)에 저장하고, 로그인 전 체험은 profile.track 에도 남긴다. 값이 없으면 student 로 본다.
const TRACKS = ['student', 'adult', 'korean'];
// 한국어 트랙 학습 목적: TOPIK 취득 / 한국 유학 / 취업·비자 / 일상 회화 / 기타
const KOREAN_PURPOSES = ['topik', 'study', 'work', 'daily', 'other'];
// 성인 트랙 학습 분야: 자격증·시험 / 직무·AI / 어학 / 자기계발 / 기타
const ADULT_FOCUS = ['cert', 'job', 'lang', 'self', 'other']; // 성인 트랙 학습 분야
const ADULT_PURPOSES = KOREAN_PURPOSES; // 옛 이름(2트랙 시절 성인=한국어). 새 코드는 KOREAN_PURPOSES 를 쓴다.
const GOAL_TYPES = ['abroad', 'school', 'career', 'general'];
const ORG_TYPES = ['language', 'academy', 'studyroom', 'studycafe', 'consultant', 'self']; // 어학원 / 학원 / 공부방 / 스터디카페 / 학습 컨설턴트 / 혼자 공부
const STATUS = ['', 'green', 'yellow', 'red'];
const KINDS = ['self', 'school', 'extra'];
const ENROLL = ['active', 'paused', 'left']; // 재원 / 휴원 / 퇴원
const ATT = ['p', 'l', 'a', 'e']; // 출석 / 지각 / 결석 / 사유결석
const JOB_STATUS = ['interested', 'applied', 'interview', 'offer', 'rejected', 'closed'];

// 심층검사 id별 영역 키. wellbeing(정서웰빙)은 민감 정보라 보호자에게는 절대 공개하지 않는다.
const DEEP_CATS = {
  holland: 'RIASEC', bigfive: 'OCEAN',
  workvalues: ['growth', 'stability', 'reward', 'autonomy', 'recognition', 'fun'],
  aptitude: ['lang', 'math', 'spatial', 'social', 'logic', 'creative'],
  sdl: ['plan', 'monitor', 'goal', 'persist'],
  wellbeing: ['stable', 'energy', 'relation', 'stress'],
};
const SHARED_DEEP = ['holland', 'bigfive', 'workvalues', 'aptitude', 'sdl'];

// 계통 진단고사: 학년(초1~고3)과 과목. 문항·계통도는 public/diag-*.js 에 있고, 여기서는 저장되는 결과만 검증한다.
const GRADE_IDS = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'm1', 'm2', 'm3', 'h1', 'h2', 'h3'];
const DIAG_SUBJECTS = ['kor', 'eng', 'math', 'sci', 'soc'];
const gradeId = (v) => (GRADE_IDS.includes(v) ? v : '');

// 한국어 레벨테스트(입문 + TOPIK 1~6급). 문항·레벨 계통도는 public/klt-*.js 에 있고, 여기서는 저장되는 결과만 검증한다.
const KLT_LEVELS = ['k0', 't1', 't2', 't3', 't4', 't5', 't6'];
const KLT_STRANDS = ['hangul', 'vocab', 'grammar', 'conv'];
const KLT_CLASSES = ['beginner', 'elementary', 'intermediate', 'advanced'];
const kltLevel = (v) => (KLT_LEVELS.includes(v) ? v : '');

const clip = (v, n) => String(v ?? '').trim().slice(0, n); // HTML 이스케이프는 화면 출력 시점(esc)에서 처리한다
const int = (v, lo, hi, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
// 범위를 벗어난 값은 보정하지 않고 -1(무효)로 처리
const strict = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : -1; };
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const arr = (v, max) => (Array.isArray(v) ? v.slice(-max) : []);
const dateOr = (s) => (isDate(s) ? s : '');
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

function sanitizeDeep(d) {
  const out = {};
  if (!d || typeof d !== 'object') return out;
  const num = (v) => (Number.isFinite(+v) ? Math.min(5, Math.max(1, Math.round(+v * 10) / 10)) : null);
  for (const [id, cats] of Object.entries(DEEP_CATS)) {
    if (!Array.isArray(d[id])) continue;
    const keys = Array.isArray(cats) ? cats : cats.split('');
    out[id] = d[id].slice(-5).map((r) => {
      const cat = {};
      for (const k of keys) { const v = num(r?.cat?.[k]); if (v === null) return null; cat[k] = v; }
      const overall = num(r.overall);
      if (overall === null) return null;
      return { date: dateOr(r.date), cat, overall, v: arr(r.v, 3).filter((x) => ['same', 'run', 'flat'].includes(x)) };
    }).filter(Boolean);
  }
  return out;
}

const pairs = (v, maxN, maxA, maxB) => arr(v, maxN).map((p) => (Array.isArray(p) ? [clip(p[0], maxA), clip(p[1], maxB)] : null)).filter((p) => p && p[0]);

const sanitizers = {
  profile(p) {
    p = obj(p);
    const sv = obj(p.services);
    return {
      name: clip(p.name, 20), group: GROUPS.includes(p.group) ? p.group : '', grade: gradeId(p.grade), // grade: 초1~고3 (진단고사 학년 자동 선택)
      track: TRACKS.includes(p.track) ? p.track : '', // 빈 값이면 계정(user.track) → 없으면 student
      services: { study: sv.study !== false, career: sv.career !== false },
      school: clip(p.school, 40), note: clip(p.note, 200), teacherNote: clip(p.teacherNote, 300),
      orgType: ORG_TYPES.includes(p.orgType) ? p.orgType : '', // 운영 모델: 어학원 / 공부방 / 학습 컨설턴트
      className: clip(p.className, 40), parentName: clip(p.parentName, 20), parentPhone: clip(p.parentPhone, 30),
      status: ENROLL.includes(p.status) ? p.status : 'active', nextSession: dateOr(p.nextSession),
      snoozeUntil: dateOr(p.snoozeUntil), seat: clip(p.seat, 20), passType: clip(p.passType, 30), // 스터디카페: 좌석, 이용권 종류
      startDate: dateOr(p.startDate), endDate: dateOr(p.endDate) || dateOr(p.passEnd), // 등록일·종료일 (예전 passEnd 는 종료일로 옮겨 담는다)
    };
  },
  answers(a) {
    const out = {};
    for (const [k, v] of Object.entries(obj(a))) { const i = strict(k, 0, 11); if (i >= 0) out[i] = int(v, 1, 5, 3); }
    return out;
  },
  tasks: (t) => arr(t, 200).map((x) => ({ text: clip(x?.text, 80), done: !!x?.done })).filter((x) => x.text),
  log(l) {
    const out = {};
    for (const [k, v] of Object.entries(obj(l)).slice(-400)) if (isDate(k)) out[k] = int(v, 0, 1440, 0);
    return out;
  },
  chat: (c) => arr(c, 50).map((m) => ({ role: m?.role === 'assistant' ? 'assistant' : 'user', content: clip(m?.content, 4000) })),
  quiz: (q) => arr(q, 100).map((x) => ({ date: dateOr(x?.date), subject: clip(x?.subject, 60), score: int(x?.score, 0, 50, 0), total: int(x?.total, 1, 50, 1) })),
  wrong: (w) => arr(w, 50).map((x) => ({
    subject: clip(x?.subject, 60), q: clip(x?.q, 300), choices: arr(x?.choices, 4).map((c) => clip(c, 120)),
    answer: int(x?.answer, 0, 3, 0), explain: clip(x?.explain, 300),
  })).filter((x) => x.q && x.choices.length === 4),
  deep: sanitizeDeep,
  consent: (c) => ({ wellbeing: !!obj(c).wellbeing, research: !!obj(c).research }), // research: 개인을 알 수 없게 통계로 쓰는 것에 동의
  // 주간 시간표 블록: 요일 0(월)~6(일), 시작/끝 시각(정수)
  schedule: (s) => arr(s, 80).map((b) => {
    const start = strict(b?.start, 5, 23), end = strict(b?.end, 6, 24);
    return { day: strict(b?.day, 0, 6), start, end, label: clip(b?.label, 30), color: /^#[0-9a-fA-F]{6}$/.test(b?.color || '') ? b.color : '#6D28D9' };
  }).filter((b) => b.day >= 0 && b.start >= 0 && b.end > b.start && b.label),
  // 주간 학습계획표: 과목·구분·세부내용 + 요일별 이행 상태(초록/노랑/빨강)
  weekplan: (w) => arr(w, 20).map((r) => ({
    subject: clip(r?.subject, 30), kind: KINDS.includes(r?.kind) ? r.kind : 'self', detail: clip(r?.detail, 80),
    days: [...Array(7)].map((_, i) => (STATUS.includes(arr(r?.days, 7)[i]) ? arr(r?.days, 7)[i] : '')),
  })).filter((r) => r.subject),
  weekhist: (h) => arr(h, 30).map((x) => ({ date: dateOr(x?.date), subjects: arr(x?.subjects, 20).map((s) => clip(s, 30)) })),
  goal(g) {
    g = obj(g);
    return {
      type: GOAL_TYPES.includes(g.type) ? g.type : 'general', label: clip(g.label, 60), date: dateOr(g.date), note: clip(g.note, 200),
      milestones: arr(g.milestones, 12).map((m) => ({ text: clip(m?.text, 60), date: dateOr(m?.date), done: !!m?.done })).filter((m) => m.text),
    };
  },
  grades: (g) => arr(g, 200).map((x) => ({ subject: clip(x?.subject, 30), score: clip(x?.score, 12), date: dateOr(x?.date), note: clip(x?.note, 60) })).filter((x) => x.subject && x.score),
  checkins(c) { // 하루 한 번(출석 체크인)
    const seen = new Set();
    return arr(c, 400).map((x) => ({ date: dateOr(x?.date), time: /^\d{2}:\d{2}$/.test(x?.time || '') ? x.time : '' })).filter((x) => x.date && !seen.has(x.date) && seen.add(x.date));
  },
  closeouts: (c) => arr(c, 52).map((x) => ({ date: dateOr(x?.date), done: int(x?.done, 0, 500, 0), total: int(x?.total, 0, 500, 0) })),
  // 메시지·상담일지는 서버가 만들어 붙이는 값(POST 전용). PUT 으로는 절대 덮어쓸 수 없다.
  messages: (m) => arr(m, 200).map((x) => ({ id: clip(x?.id, 40), at: clip(x?.at, 30), from: x?.from === 'staff' ? 'staff' : 'learner', name: clip(x?.name, 20), text: clip(x?.text, 500) })).filter((x) => x.id && x.text),
  counsel: (c) => arr(c, 300).map((x) => ({ id: clip(x?.id, 40), date: dateOr(x?.date), at: clip(x?.at, 30), by: clip(x?.by, 20), byId: clip(x?.byId, 60), text: clip(x?.text, 1000), topic: clip(x?.topic, 60), next: dateOr(x?.next), actions: arr(x?.actions, 5).map((a) => clip(a, 100)).filter(Boolean) })).filter((x) => x.id && x.text),
  diag(d) {
    d = obj(d);
    if (!d.date) return {};
    return {
      date: dateOr(d.date), lang: d.lang === 'vi' ? 'vi' : 'ko',
      before: clip(d.before, 700), insight: clip(d.insight, 400), intensityLabel: clip(d.intensityLabel, 30), intensityReason: clip(d.intensityReason, 200),
      purpose: clip(d.purpose, 900), overall: clip(d.overall, 1800), timeAnalysis: clip(d.timeAnalysis, 1200), career: clip(d.career, 1400),
      subjects: pairs(d.subjects, 8, 40, 500), etc: pairs(d.etc, 6, 40, 500),
      methods: arr(d.methods, 6).map((m) => (Array.isArray(m) ? [clip(m[0], 40), arr(m[1], 5).map((x) => clip(x, 200))] : null)).filter((m) => m && m[0]),
      tests: Object.fromEntries(SHARED_DEEP.filter((id) => Number.isFinite(+obj(d.tests)[id])).map((id) => [id, Math.min(5, Math.max(1, Math.round(+d.tests[id] * 10) / 10))])),
      checklist: arr(d.checklist, 6).map((x) => clip(x, 100)).filter(Boolean),
      weekplan: arr(d.weekplan, 8).map((r) => ({ subject: clip(r?.subject, 30), kind: KINDS.includes(r?.kind) ? r.kind : 'self', detail: clip(r?.detail, 80) })).filter((r) => r.subject),
    };
  },
  // 출결(강사가 기록): 날짜 → p/l/a/e
  attendance(a) {
    const out = {};
    for (const k of Object.keys(obj(a)).filter(isDate).sort().slice(-400)) if (ATT.includes(a[k])) out[k] = a[k];
    return out;
  },
  // 스터디카페 입·퇴실 기록: {date, in:'HH:MM', out:'HH:MM' | ''}
  visits: (v) => arr(v, 300).map((x) => ({ date: dateOr(x?.date), in: /^\d{2}:\d{2}$/.test(x?.in || '') ? x.in : '', out: /^\d{2}:\d{2}$/.test(x?.out || '') ? x.out : '' })).filter((x) => x.date && x.in),
  // 초기 상담 문진
  intake(i) { i = obj(i); return Object.fromEntries(['concern', 'goal', 'strengths', 'interests', 'habits', 'background'].map((k) => [k, clip(i[k], 600)])); },
  // 한국어 트랙 학습 설정: 학습 목적·목표 급수·주당 학습 시간. 학생·성인 트랙에서는 쓰지 않는다.
  korean(k) {
    k = obj(k);
    return {
      purpose: KOREAN_PURPOSES.includes(k.purpose) ? k.purpose : 'topik',
      targetLevel: kltLevel(k.targetLevel) || 't3',
      weeklyHours: int(k.weeklyHours, 1, 40, 5),
      focusNote: clip(k.focusNote, 200),
      updatedAt: dateOr(k.updatedAt),
    };
  },
  // 옛 2트랙 시절 성인(=한국어) 설정. 기존 저장분을 검증·이관하는 데만 쓴다.
  adult(k) { return sanitizers.korean(k); },
  // 성인 트랙 학습 설정: 학습 분야·주당 목표 시간·메모. 학습 목표·일정은 goal, 계획은 weekplan 을 쓴다.
  learner(l) {
    l = obj(l);
    return {
      focus: ADULT_FOCUS.includes(l.focus) ? l.focus : 'cert',
      weeklyHours: int(l.weeklyHours, 1, 40, 5),
      note: clip(l.note, 200),
      updatedAt: dateOr(l.updatedAt),
    };
  },
  // 성인·대학생 커리어 프로필과 지원 현황
  career(c) {
    c = obj(c);
    return { job: clip(c.job, 60), industry: clip(c.industry, 60), years: int(c.years, 0, 60, 0), target: clip(c.target, 80), targetIndustry: clip(c.targetIndustry, 60),
      skills: arr(c.skills, 12).map((x) => clip(x, 30)).filter(Boolean), motive: clip(c.motive, 500), constraints: clip(c.constraints, 400) };
  },
  jobs: (j) => arr(j, 60).map((x) => ({ company: clip(x?.company, 60), role: clip(x?.role, 60), status: JOB_STATUS.includes(x?.status) ? x.status : 'interested', date: dateOr(x?.date), note: clip(x?.note, 200) })).filter((x) => x.company),
  diagHist: (h) => arr(h, 9).map((x) => sanitizers.diag(x)).filter((x) => x.date), // 지난 진단서(재진단 회차)
  // 계통 진단고사 결과: 문항·단원 이름은 계통도(public/diag-curriculum.js)에 있으므로 id 만 저장한다.
  // 서버가 채점·판정해 저장하므로 클라이언트 PUT 으로는 쓸 수 없다(SERVER_ONLY).
  exam: (list) => arr(list, 20).map((r) => {
    r = obj(r);
    return {
      id: clip(r.id, 40), date: dateOr(r.date), at: clip(r.at, 30),
      subject: DIAG_SUBJECTS.includes(r.subject) ? r.subject : '', startGrade: gradeId(r.startGrade),
      asked: int(r.asked, 0, 120, 0), correct: int(r.correct, 0, 120, 0),
      reached: gradeId(r.reached), rootGap: clip(r.rootGap, 40),
      breakPoints: arr(r.breakPoints, 12).map((x) => clip(x, 40)).filter(Boolean),
      fails: arr(r.fails, 16).map((x) => clip(x, 40)).filter(Boolean),
      recommendations: arr(r.recommendations, 24).map((x) => clip(x, 40)).filter(Boolean),
      strands: arr(r.strands, 6).map((s) => ({ id: clip(s?.id, 20), reached: gradeId(s?.reached), gap: clip(s?.gap, 40) })).filter((s) => s.id),
      truncated: !!r.truncated,
    };
  }).filter((r) => r.subject && r.date),
  // 한국어 레벨테스트 결과: 판정 등급과 영역별 도달 레벨만 저장한다(문구는 화면에서 계통도로 만든다).
  // 서버가 채점·판정해 저장하므로 클라이언트 PUT 으로는 쓸 수 없다(SERVER_ONLY).
  klt: (list) => arr(list, 12).map((r) => {
    r = obj(r);
    return {
      id: clip(r.id, 40), date: dateOr(r.date), at: clip(r.at, 30),
      level: kltLevel(r.level), asked: int(r.asked, 0, 40, 0), correct: int(r.correct, 0, 40, 0),
      classId: KLT_CLASSES.includes(r.classId) ? r.classId : '',
      strands: arr(r.strands, 4).map((s) => ({ id: KLT_STRANDS.includes(s?.id) ? s.id : '', level: kltLevel(s?.level) })).filter((s) => s.id),
      weaknesses: arr(r.weaknesses, 4).filter((x) => KLT_STRANDS.includes(x)),
      strengths: arr(r.strengths, 4).filter((x) => KLT_STRANDS.includes(x)),
      complete: !!r.complete, truncated: !!r.truncated,
    };
  }).filter((r) => r.level && r.date),
};

const DATA_KEYS = Object.keys(sanitizers);
// 강의(인강) 추천용 학습 유형 태그
const COURSE_TAGS = ['managed', 'selfdriven', 'short', 'long', 'visual', 'concept', 'story', 'live', 'solo', 'gentle', 'intensive'];
const SERVER_ONLY = ['messages', 'counsel', 'exam', 'klt']; // 서버가 직접 쓰는 키: 클라이언트 PUT 으로는 바꿀 수 없다
const CLIENT_KEYS = DATA_KEYS.filter((k) => !SERVER_ONLY.includes(k)); // PUT 으로 저장 가능한 키
const STAFF_KEYS = ['attendance']; // 강사·관리자만 쓸 수 있는 키(학생 본인은 못 씀)
const MAX_DATA_BYTES = 600 * 1024;

// data 객체에서 들어온 키만 검증해 반환 (알 수 없는 키는 버림)
function sanitizeData(data, allowed = CLIENT_KEYS) {
  const out = {};
  for (const k of allowed) if (data && k in data && sanitizers[k]) out[k] = sanitizers[k](data[k]);
  return out;
}

// 강의 카탈로그 항목 (기관이 직접 관리). 링크는 http/https 만 허용한다.
function sanitizeCourse(c) {
  c = obj(c);
  const url = clip(c.url, 300);
  return {
    title: clip(c.title, 80), platform: clip(c.platform, 40), subjects: arr(c.subjects, 6).map((x) => clip(x, 20)).filter(Boolean),
    groups: arr(c.groups, 5).filter((g) => GROUPS.includes(g)), tags: arr(c.tags, 11).filter((g) => COURSE_TAGS.includes(g)),
    url: /^https?:\/\/[^\s<>"']+$/i.test(url) ? url : '', note: clip(c.note, 200),
  };
}

module.exports = { sanitizers, sanitizeCourse, COURSE_TAGS, ORG_TYPES, STAFF_KEYS, ENROLL, ATT, JOB_STATUS, GROUPS, TRACKS, KOREAN_PURPOSES, ADULT_FOCUS, ADULT_PURPOSES, GOAL_TYPES, KINDS, DEEP_CATS, SHARED_DEEP, GRADE_IDS, DIAG_SUBJECTS, KLT_LEVELS, KLT_STRANDS, KLT_CLASSES, DATA_KEYS, CLIENT_KEYS, MAX_DATA_BYTES, sanitizeData, sanitizeDeep, clip, int, isDate, arr, obj };
