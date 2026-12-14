// 한국어 레벨테스트 — 단계(레벨) 계통도 (입문 Level 0 + TOPIK 1~6급, 베트남어 병기)
// ---------------------------------------------------------------------------------
// 평가 영역(4): 한글·발음(hangul) / 필수 어휘(vocab) / 조사·문법(grammar) / 회화·독해(conv)
// 레벨(7): k0 · t1~t6.  노드 id = `${레벨}-${영역}` (예: k0-hangul, t3-grammar)
// 레벨마다 그 레벨에서 확인하는 내용(unit)을 영역별로 적고, 레벨 정보(focus·goals·steps)는
// 결과 리포트의 판정·추천 반·로드맵에 그대로 쓰인다. 모든 문구는 한국어/베트남어 두 벌이다.
(function (root, factory) {
  const v = factory();
  if (typeof module === 'object' && module.exports) module.exports = v;
  else root.KLT_CURRICULUM = v;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const STRANDS = {
    hangul: { ko: '한글·발음', vi: 'Hangul · Phát âm', en: 'hangul' },
    vocab: { ko: '필수 어휘', vi: 'Từ vựng cần thiết', en: 'vocab' },
    grammar: { ko: '조사·문법', vi: 'Trợ từ · Ngữ pháp', en: 'grammar' },
    conv: { ko: '회화·독해', vi: 'Hội thoại · Đọc hiểu', en: 'conv' },
  };
  const STRAND_IDS = ['hangul', 'vocab', 'grammar', 'conv'];

  // 추천 반(수업 반 배정)
  const CLASSES = {
    beginner: {
      id: 'beginner', ko: '입문반', vi: 'Lớp nhập môn',
      noteKo: '한글 자모부터 시작해 글자를 읽고 쓰는 데 집중합니다.', noteVi: 'Bắt đầu từ bảng chữ Hangul, tập trung đọc và viết chữ.',
    },
    elementary: {
      id: 'elementary', ko: '초급반', vi: 'Lớp sơ cấp',
      noteKo: '생활 회화와 기초 문형으로 TOPIK 1~2급을 마무리합니다.', noteVi: 'Hội thoại sinh hoạt và mẫu câu cơ bản, hoàn thành TOPIK 1–2.',
    },
    intermediate: {
      id: 'intermediate', ko: '중급반', vi: 'Lớp trung cấp',
      noteKo: '연결어미·관용 표현·기사 독해로 TOPIK 3~4급을 준비합니다.', noteVi: 'Vĩ tố liên kết, thành ngữ, đọc tin tức để chuẩn bị TOPIK 3–4.',
    },
    advanced: {
      id: 'advanced', ko: '고급반', vi: 'Lớp cao cấp',
      noteKo: '논설문·학술 지문 독해와 고급 문형으로 TOPIK 5~6급을 준비합니다.', noteVi: 'Đọc văn nghị luận, văn bản học thuật và cấu trúc cao cấp để chuẩn bị TOPIK 5–6.',
    },
  };

  // 레벨 정의: label = 등급 표기, ko/vi = 등급 이름, cls = 추천 반
  const LEVELS = [
    {
      id: 'k0', idx: 0, topik: 0, label: 'Level 0', short: 'Level 0', ko: '완전 입문', vi: 'Nhập môn', cls: 'beginner',
      focusKo: '한글 자모(모음·자음)와 기본 받침을 읽고, 짧은 낱말을 소리 내어 읽습니다.',
      focusVi: 'Đọc nguyên âm, phụ âm Hangul và phụ âm cuối cơ bản; đọc thành tiếng các từ ngắn.',
      goals: [
        { ko: '모음 ㅏ·ㅓ·ㅗ·ㅜ·ㅡ·ㅣ와 기본 자음 ㄱ·ㄴ·ㄷ·ㄹ·ㅁ·ㅂ·ㅅ·ㅇ을 구별합니다.', vi: 'Phân biệt nguyên âm ㅏ·ㅓ·ㅗ·ㅜ·ㅡ·ㅣ và phụ âm cơ bản ㄱ·ㄴ·ㄷ·ㄹ·ㅁ·ㅂ·ㅅ·ㅇ.' },
        { ko: '받침이 있는 한 글자 낱말을 읽습니다.', vi: 'Đọc được từ một âm tiết có phụ âm cuối.' },
      ],
      steps: [
        { ko: '자모 카드로 하루 10자씩 소리 내어 읽기', vi: 'Mỗi ngày đọc to 10 chữ cái bằng thẻ chữ' },
        { ko: '받침 있는 낱말 30개 읽고 받아쓰기', vi: 'Đọc và viết chính tả 30 từ có phụ âm cuối' },
        { ko: '기초 인사말 10문장 따라 말하기', vi: 'Nói theo 10 câu chào hỏi cơ bản' },
      ],
      units: {
        hangul: { ko: '자모·글자 읽기', vi: 'Đọc chữ cái và âm tiết' },
        vocab: { ko: '기본 낱말 읽기', vi: 'Đọc từ cơ bản' },
        grammar: { ko: '조사 글자 읽기', vi: 'Đọc trợ từ' },
        conv: { ko: '짧은 말 읽기', vi: 'Đọc cụm từ ngắn' },
      },
    },
    {
      id: 't1', idx: 1, topik: 1, label: 'TOPIK 1급', short: 'TOPIK 1', ko: '초급 1', vi: 'Sơ cấp 1', cls: 'elementary',
      focusKo: '기초 인사와 숫자, 일상 명사·동사를 익히고 「이/가, 은/는」으로 짧은 문장을 만듭니다.',
      focusVi: 'Nắm lời chào, số đếm, danh từ–động từ thường ngày và đặt câu ngắn với 「이/가, 은/는」.',
      goals: [
        { ko: '자기소개와 안부를 묻고 답합니다.', vi: 'Tự giới thiệu, hỏi thăm và đáp lại.' },
        { ko: '일상 사물과 음식 이름 100개를 읽고 말합니다.', vi: 'Đọc và nói 100 từ chỉ đồ vật, món ăn thường ngày.' },
      ],
      steps: [
        { ko: '기초 어휘 300개(명사·동사) 익히기', vi: 'Học 300 từ vựng cơ bản (danh từ, động từ)' },
        { ko: '조사 은/는·이/가·을/를로 문장 50개 만들기', vi: 'Đặt 50 câu với trợ từ 은/는·이/가·을/를' },
        { ko: '숫자·시간·가격을 읽고 말하기', vi: 'Đọc và nói số, giờ, giá tiền' },
      ],
      units: {
        hangul: { ko: '받침 연음과 기본 발음', vi: 'Nối âm và phát âm cơ bản' },
        vocab: { ko: '일상 명사·동사 뜻 알기', vi: 'Nghĩa danh từ, động từ thường ngày' },
        grammar: { ko: '조사 이/가·은/는·을/를', vi: 'Trợ từ 이/가·은/는·을/를' },
        conv: { ko: '기초 인사와 자기소개', vi: 'Chào hỏi và tự giới thiệu' },
      },
    },
    {
      id: 't2', idx: 2, topik: 2, label: 'TOPIK 2급', short: 'TOPIK 2', ko: '초급 2', vi: 'Sơ cấp 2', cls: 'elementary',
      focusKo: '과거·현재·미래 시제와 불규칙 활용을 익혀 일상 대화와 생활 안내문을 이해합니다.',
      focusVi: 'Nắm thì quá khứ–hiện tại–tương lai và biến đổi bất quy tắc; hiểu hội thoại và thông báo sinh hoạt.',
      goals: [
        { ko: '약속·장보기·병원에서 필요한 대화를 합니다.', vi: 'Hội thoại khi hẹn gặp, mua sắm, đi khám bệnh.' },
        { ko: '생활 안내문과 표지판의 내용을 이해합니다.', vi: 'Hiểu nội dung thông báo và biển chỉ dẫn.' },
      ],
      steps: [
        { ko: '시제 3종과 불규칙 동사 30개 활용 연습', vi: 'Luyện 3 thì và 30 động từ bất quy tắc' },
        { ko: '생활 상황 대화 10개를 듣고 따라 말하기', vi: 'Nghe và nói theo 10 đoạn hội thoại sinh hoạt' },
        { ko: '안내문·표지판 30개 읽고 핵심 찾기', vi: 'Đọc 30 thông báo, biển báo và tìm ý chính' },
      ],
      units: {
        hangul: { ko: '구개음화·겹받침 발음', vi: 'Phát âm biến đổi và phụ âm kép' },
        vocab: { ko: '생활 어휘와 유의어', vi: 'Từ vựng sinh hoạt và từ gần nghĩa' },
        grammar: { ko: '시제와 불규칙 활용', vi: 'Thì và biến đổi bất quy tắc' },
        conv: { ko: '일상 대화와 안내문', vi: 'Hội thoại thường ngày và thông báo' },
      },
    },
    {
      id: 't3', idx: 3, topik: 3, label: 'TOPIK 3급', short: 'TOPIK 3', ko: '중급 1', vi: 'Trung cấp 1', cls: 'intermediate',
      focusKo: '연결어미로 문장을 이어 말하고, 피동·사동 기초와 사회생활 어휘로 의견을 전달합니다.',
      focusVi: 'Nối câu bằng vĩ tố liên kết; dùng bị động–sai khiến cơ bản và từ vựng xã hội để trình bày ý kiến.',
      goals: [
        { ko: '이유·조건·대조를 연결어미로 표현합니다.', vi: 'Diễn đạt lý do, điều kiện, đối lập bằng vĩ tố liên kết.' },
        { ko: '은행·관공서·회사에서 쓰는 어휘를 이해합니다.', vi: 'Hiểu từ vựng dùng ở ngân hàng, cơ quan, công ty.' },
      ],
      steps: [
        { ko: '연결어미 15개로 문장 잇기 연습', vi: 'Luyện nối câu với 15 vĩ tố liên kết' },
        { ko: '사회생활 어휘 200개 정리하기', vi: 'Hệ thống 200 từ vựng xã hội' },
        { ko: '설명문 3~4문장을 읽고 요약하기', vi: 'Đọc đoạn giải thích 3–4 câu và tóm tắt' },
      ],
      units: {
        hangul: { ko: '비음화와 겹받침 발음', vi: 'Đồng hóa mũi và phụ âm kép' },
        vocab: { ko: '사회생활 어휘와 유의어', vi: 'Từ vựng xã hội và từ gần nghĩa' },
        grammar: { ko: '연결어미와 피동·사동', vi: 'Vĩ tố liên kết, bị động và sai khiến' },
        conv: { ko: '설명문·생활 대화', vi: 'Đoạn giải thích và hội thoại sinh hoạt' },
      },
    },
    {
      id: 't4', idx: 4, topik: 4, label: 'TOPIK 4급', short: 'TOPIK 4', ko: '중급 2', vi: 'Trung cấp 2', cls: 'intermediate',
      focusKo: '관용 표현과 기사·설명문을 읽고, 격식체와 비격식체를 상황에 맞게 바꿔 씁니다.',
      focusVi: 'Đọc thành ngữ, tin tức và bài giải thích; chuyển đổi văn phong trang trọng và thân mật theo tình huống.',
      goals: [
        { ko: '신문 기사의 중심 내용과 필자의 태도를 파악합니다.', vi: 'Nắm nội dung chính và thái độ người viết trong bài báo.' },
        { ko: '격식 있는 자리에서 알맞은 표현을 씁니다.', vi: 'Dùng cách nói phù hợp trong tình huống trang trọng.' },
      ],
      steps: [
        { ko: '관용 표현 50개 익히고 예문 만들기', vi: 'Học 50 thành ngữ và đặt câu' },
        { ko: '기사 1편씩 읽고 요약문 쓰기', vi: 'Mỗi ngày đọc 1 bài báo và viết tóm tắt' },
        { ko: '반말과 존댓말 바꿔 쓰기 연습', vi: 'Luyện chuyển đổi giữa cách nói thân mật và lịch sự' },
      ],
      units: {
        hangul: { ko: '구개음화·자음 동화', vi: 'Vòm hóa và đồng hóa phụ âm' },
        vocab: { ko: '관용 표현과 한자어', vi: 'Thành ngữ và từ Hán Hàn' },
        grammar: { ko: '격식·비격식 전환', vi: 'Chuyển văn phong trang trọng – thân mật' },
        conv: { ko: '기사·설명문 독해', vi: 'Đọc tin tức và bài giải thích' },
      },
    },
    {
      id: 't5', idx: 5, topik: 5, label: 'TOPIK 5급', short: 'TOPIK 5', ko: '고급 1', vi: 'Cao cấp 1', cls: 'advanced',
      focusKo: '한자어와 추상 어휘를 익히고, 논설문의 논지와 근거를 구분하며 고급 문형을 사용합니다.',
      focusVi: 'Nắm từ Hán Hàn và từ trừu tượng; phân biệt luận điểm – luận cứ; dùng cấu trúc cao cấp.',
      goals: [
        { ko: '논설문에서 주장·근거·반론을 구분합니다.', vi: 'Phân biệt luận điểm, luận cứ, phản biện trong văn nghị luận.' },
        { ko: '업무·학업 상황의 글을 요약합니다.', vi: 'Tóm tắt văn bản trong công việc và học tập.' },
      ],
      steps: [
        { ko: '한자어 2자 어휘 200개 정리하기', vi: 'Hệ thống 200 từ Hán Hàn hai chữ' },
        { ko: '논설문 2편을 읽고 개요 작성하기', vi: 'Đọc 2 bài nghị luận và lập dàn ý' },
        { ko: '고급 문형 20개로 바꿔 쓰기', vi: 'Luyện 20 cấu trúc cao cấp qua viết lại câu' },
      ],
      units: {
        hangul: { ko: '표준 발음법(겹받침·비음화)', vi: 'Quy tắc phát âm chuẩn (phụ âm kép, đồng hóa mũi)' },
        vocab: { ko: '한자어·추상 어휘', vi: 'Từ Hán Hàn và từ trừu tượng' },
        grammar: { ko: '고급 문형과 바꿔 쓰기', vi: 'Cấu trúc cao cấp và viết lại câu' },
        conv: { ko: '논설문 논지 파악', vi: 'Nắm luận điểm văn nghị luận' },
      },
    },
    {
      id: 't6', idx: 6, topik: 6, label: 'TOPIK 6급', short: 'TOPIK 6', ko: '고급 2', vi: 'Cao cấp 2', cls: 'advanced',
      focusKo: '시사·학술 지문을 읽고 필자의 의도를 추론하며, 속담과 미묘한 뉘앙스 차이를 구별합니다.',
      focusVi: 'Đọc văn bản thời sự, học thuật; suy luận ý đồ tác giả; phân biệt tục ngữ và sắc thái tinh tế.',
      goals: [
        { ko: '학술 지문의 논리 구조를 파악합니다.', vi: 'Nắm cấu trúc lập luận của văn bản học thuật.' },
        { ko: '비슷한 표현의 뉘앙스 차이를 설명합니다.', vi: 'Giải thích khác biệt sắc thái giữa các cách nói gần nghĩa.' },
      ],
      steps: [
        { ko: '시사 칼럼을 주 3편 읽고 요약하기', vi: 'Mỗi tuần đọc 3 bài bình luận thời sự và tóm tắt' },
        { ko: '속담·관용 표현 100개 정리하기', vi: 'Hệ thống 100 tục ngữ và thành ngữ' },
        { ko: '고급 어휘 뉘앙스 비교 노트 쓰기', vi: 'Viết ghi chú so sánh sắc thái từ vựng cao cấp' },
      ],
      units: {
        hangul: { ko: '표준 발음법(비음화·구개음화)', vi: 'Quy tắc phát âm chuẩn (đồng hóa mũi, vòm hóa)' },
        vocab: { ko: '속담과 뉘앙스 차이', vi: 'Tục ngữ và khác biệt sắc thái' },
        grammar: { ko: '고급 문형과 추측 표현', vi: 'Cấu trúc cao cấp và cách diễn đạt phỏng đoán' },
        conv: { ko: '시사·학술 지문 독해', vi: 'Đọc hiểu văn bản thời sự, học thuật' },
      },
    },
  ];

  const levelIndexOf = (id) => LEVELS.findIndex((l) => l.id === id);
  const nodeId = (level, strand) => `${level}-${strand}`;

  const nodes = [];
  for (const L of LEVELS) {
    for (const s of STRAND_IDS) {
      nodes.push({
        id: nodeId(L.id, s), level: L.id, levelIndex: L.idx, strand: s,
        unit: L.units[s].ko, unitVi: L.units[s].vi,
        strandLabel: STRANDS[s].ko, strandLabelVi: STRANDS[s].vi,
        levelLabel: L.label, levelLabelVi: `${L.label} · ${L.vi}`,
        label: `${L.label} ${STRANDS[s].ko}`, guide: L.steps[0].ko,
      });
    }
  }
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

  return {
    version: 1, track: 'klt',
    strandIds: STRAND_IDS, strands: STRANDS,
    levels: LEVELS, levelIds: LEVELS.map((l) => l.id),
    classes: CLASSES, nodes,
    levelIndexOf, level: (id) => LEVELS[levelIndexOf(id)] || null,
    node: (id) => byId[id] || null,
    nodesAt: (levelId) => nodes.filter((n) => n.level === levelId),
    classOf: (levelId) => { const l = LEVELS[levelIndexOf(levelId)]; return l ? CLASSES[l.cls] : null; },
  };
});
