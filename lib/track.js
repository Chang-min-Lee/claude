// 학습 트랙(학생 student / 성인 adult / 한국어 korean) 공통 규칙.
// Node(server.js)와 Cloudflare Worker(src/worker.js)가 이 파일 하나를 함께 쓰므로
// 트랙 판정·전환·숨김·접근 규칙이 두 서버에서 항상 같다. (Worker 는 ESM 에서 default 로 가져와 구조 분해한다)
//
// 저장 위치: 계정은 user.track, 계정 이전(미리보기·옛 데이터)은 data.profile.track.
// 값이 없으면 student — 기존 계정·기존 데이터가 그대로 학생 트랙으로 동작한다(하위 호환).
//
//   student  초1~고3 교과 진단고사 · 학년/학교급 · 반·출결·상담·스터디카페 · 학부모 공유/리포트
//   adult    일반 성인 학습자(자격증·직무/AI·어학·자기계발): 학습 목표·목표 일정·주당 목표 시간,
//            학습 계획·공부 시간 기록·스터디카페 좌석·출결/상담. 학년·학부모·교과 진단고사 없음(KLT 도 메인에서 분리)
//   korean   한국어 학습자: 레벨테스트(Level 0 ~ TOPIK 6급)·학습 목적·목표 급수·영역별 로드맵.
//            학년·학부모·교과 진단고사 없음
const { TRACKS } = require('./sanitize');

const GROUP_OF_GRADE = {
  e1: 'elementary', e2: 'elementary', e3: 'elementary', e4: 'elementary', e5: 'elementary', e6: 'elementary',
  m1: 'middle', m2: 'middle', m3: 'middle', h1: 'high', h2: 'high', h3: 'high',
};
// 성인·한국어 트랙에서 응답에 내리지 않는 프로필 항목(학년·학부모). 저장된 값은 지우지 않는다.
const HIDDEN_PROFILE = ['grade', 'parentName', 'parentPhone'];

// 이 계정의 트랙. 계정 값이 우선이고, 없으면 프로필(미리보기·옛 데이터) 값을 본다.
function trackOf(u) {
  const raw = u?.track || u?.data?.profile?.track || '';
  return TRACKS.includes(raw) ? raw : 'student';
}
const isStudent = (u) => trackOf(u) === 'student';
const isAdult = (u) => trackOf(u) === 'adult';
const isKorean = (u) => trackOf(u) === 'korean';
// 학년·학부모·교과 진단고사는 학생 트랙에만 있다.
const usesGrade = (track) => track === 'student';
const hasParentLink = (track) => track === 'student';
// 한국어 레벨테스트: 한국어 트랙의 중심 기능. 학생 트랙은 옛 계정 호환으로 응시를 계속 허용한다(메뉴는 숨김).
const usesKlt = (track) => track === 'korean' || track === 'student';

// 요청 본문의 track (없거나 잘못된 값이면 fallback)
const trackOfBody = (b, fallback = 'student') => (TRACKS.includes(b?.track) ? b.track : fallback);

// 강사가 수강생을 등록할 때: 화면에서 고른 트랙 → 없으면 나이 구분(성인/직장인)으로 정한다.
const trackForGroup = (wanted, group) => (TRACKS.includes(wanted) ? wanted : group === 'adult' ? 'adult' : 'student');

// 트랙 전환: 프로필의 이름·나이 구분만 트랙에 맞춘다.
// 학년·학부모 값은 지우지 않고 숨기기만 한다(되돌릴 수 있게).
function applyTrack(u, track) {
  if (!TRACKS.includes(track)) return u;
  u.track = track;
  const prof = u.data?.profile;
  if (prof) {
    prof.track = track;
    if (track !== 'student') prof.group = 'adult'; // 성인·한국어 트랙은 모두 성인 학습자
    else if (prof.group === 'adult') prof.group = GROUP_OF_GRADE[prof.grade] || 'high';
  }
  return u;
}

// 성인·한국어 트랙 응답에서 학년·학부모 항목을 뺀다
// (화면에서 감추는 것으로 끝내지 않고 API 에서도 내리지 않는다).
function maskTrackData(data, track) {
  if (track === 'student' || !data || !data.profile) return data;
  const d = { ...data, profile: { ...data.profile } };
  for (const k of HIDDEN_PROFILE) delete d.profile[k];
  return d;
}

// 성인·한국어 트랙 계정이 클라이언트 저장으로 학년·학부모 값을 다시 채우지 못하게 한다.
// 다만 이전에 저장해 둔 값은 지우지 않고 그대로 살려 둔다(트랙을 되돌리면 다시 보이게).
function stripHiddenProfile(clean, track, prev) {
  if (track === 'student' || !clean || !clean.profile) return clean;
  const p = { ...clean.profile };
  const old = prev || {};
  for (const k of HIDDEN_PROFILE) { delete p[k]; if (old[k]) p[k] = old[k]; }
  return { ...clean, profile: p };
}

// 옛 이름(2트랙 시절) — 기존 호출부·테스트 호환용
const maskAdultData = maskTrackData;
const stripAdultProfile = stripHiddenProfile;

module.exports = {
  TRACKS, GROUP_OF_GRADE, HIDDEN_PROFILE,
  trackOf, isStudent, isAdult, isKorean, usesGrade, hasParentLink, usesKlt,
  trackOfBody, trackForGroup, applyTrack, maskTrackData, stripHiddenProfile, maskAdultData, stripAdultProfile,
};
