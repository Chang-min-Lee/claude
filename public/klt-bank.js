// 한국어 레벨테스트 문항 은행 — 레벨 7 × 영역 4 = 28단원, 단원당 2문항(총 56문항)
// ------------------------------------------------------------------------------
// 문항 형식: { q, qVi, choices, choicesVi?, answer, explain, explainVi }
//   q/qVi        : 한국어 줄기 / 베트남어 지시문(베트남 학습자가 한국어를 못 읽어도 과제를 알 수 있게)
//   choices      : 보기 4개 (k0·t1 어휘는 베트남어 뜻을 보기로 쓴다)
//   choicesVi    : 보기에 베트남어 병기가 필요할 때(선택)
//   answer       : choices 안에서 정답의 위치(0~3). klt-data.js 가 위치를 고르게 섞는다.
//   explain/explainVi : 해설(판정이 끝난 뒤에만 내려간다)
(function (root, factory) {
  const v = factory();
  if (typeof module === 'object' && module.exports) module.exports = v;
  else root.KLT_BANK_RAW = v;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return {
    // ---------------- Level 0 · 완전 입문 (한글 자모·모음/자음·기본 받침 읽기) ----------------
    'k0-hangul': [
      { q: '「가」를 바르게 읽은 것은?', qVi: 'Cách đọc đúng của chữ 「가」 là gì?', choices: ['ga', 'na', 'da', 'ma'], answer: 0,
        explain: 'ㄱ(기역) + ㅏ = 가, 「ga」로 읽습니다.', explainVi: 'ㄱ + ㅏ = 가, đọc là “ga”.' },
      { q: '받침 「ㅇ」이 있는 글자는?', qVi: 'Chữ nào có phụ âm cuối (patchim) 「ㅇ」?', choices: ['강', '가', '고', '구'], answer: 0,
        explain: '강은 ㄱ+ㅏ+ㅇ으로, 아래에 받침 ㅇ이 있습니다.', explainVi: '강 gồm ㄱ + ㅏ + ㅇ, có phụ âm cuối ㅇ ở bên dưới.' },
    ],
    'k0-vocab': [
      { q: '「나무」를 바르게 읽은 것은?', qVi: 'Cách đọc đúng của từ 「나무」 là gì?', choices: ['namu', 'namo', 'namul', 'nami'], answer: 0,
        explain: '나무는 「나(na) + 무(mu)」, 「namu」로 읽습니다.', explainVi: '나무 = na + mu, đọc là “namu”.' },
      { q: '「물」을 바르게 읽은 것은?', qVi: 'Cách đọc đúng của từ 「물」 là gì?', choices: ['mul', 'mun', 'mut', 'muk'], answer: 0,
        explain: '물은 받침 ㄹ을 살려 「mul」로 읽습니다.', explainVi: '물 có phụ âm cuối ㄹ nên đọc là “mul”.' },
    ],
    'k0-grammar': [
      { q: '「학교에」에서 「에」를 바르게 읽은 것은?', qVi: 'Trong 「학교에」, trợ từ 「에」 đọc thế nào?', choices: ['e', 'ae', 'ya', 'yeo'], answer: 0,
        explain: '에 = ㅇ + ㅔ, 「e」로 읽습니다.', explainVi: '에 = ㅇ + ㅔ, đọc là “e”.' },
      { q: '「저는」에서 「는」을 바르게 읽은 것은?', qVi: 'Trong 「저는」, chữ 「는」 đọc thế nào?', choices: ['neun', 'nun', 'nam', 'nim'], answer: 0,
        explain: '는 = ㄴ + ㅡ + ㄴ, 「neun」으로 읽습니다.', explainVi: '는 = ㄴ + ㅡ + ㄴ, đọc là “neun”.' },
    ],
    'k0-conv': [
      { q: '「안녕」을 바르게 읽은 것은?', qVi: 'Cách đọc đúng của 「안녕」 là gì?', choices: ['annyeong', 'annyong', 'annyeop', 'annyeok'], answer: 0,
        explain: '안녕은 「an + nyeong」, 「annyeong」으로 읽습니다.', explainVi: '안녕 đọc là “annyeong”.' },
      { q: '받침 「ㄴ」이 있는 글자는?', qVi: 'Chữ nào có phụ âm cuối 「ㄴ」?', choices: ['안', '아', '이', '오'], answer: 0,
        explain: '안은 ㅇ+ㅏ+ㄴ으로 받침 ㄴ이 있습니다. 아·이·오에는 받침이 없습니다.', explainVi: '안 có phụ âm cuối ㄴ; 아, 이, 오 không có phụ âm cuối.' },
    ],

    // ---------------- TOPIK 1급 · 초급 1 (기초 인사·숫자·일상 명사/동사·기본 조사) ----------------
    't1-hangul': [
      { q: '「한국어」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「한국어」 là gì?', choices: ['[한구거]', '[한국어]', '[한구고]', '[항구거]'], answer: 0,
        explain: '받침 ㄱ이 뒤의 모음 ㅓ로 이어져 [한구거]로 발음합니다.', explainVi: 'Phụ âm cuối ㄱ nối sang nguyên âm sau nên đọc là [han-gu-geo].' },
      { q: '「밥을」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「밥을」 là gì?', choices: ['[바블]', '[밥을]', '[바브을]', '[바불]'], answer: 0,
        explain: '받침 ㅂ 뒤에 을이 오면 ㅂ이 이어져 [바블]로 발음합니다.', explainVi: 'ㅂ nối với 을 nên đọc là [ba-beul].' },
    ],
    't1-vocab': [
      { q: '「학교」의 뜻으로 알맞은 것은?', qVi: 'Nghĩa đúng của từ 「학교」 là gì?', choices: ['trường học', 'bệnh viện', 'nhà ga', 'cửa hàng'], answer: 0,
        explain: '학교(學校)는 「trường học」입니다.', explainVi: '학교 nghĩa là “trường học”.' },
      { q: '「먹다」의 뜻으로 알맞은 것은?', qVi: 'Nghĩa đúng của từ 「먹다」 là gì?', choices: ['ăn', 'uống', 'ngủ', 'đi'], answer: 0,
        explain: '먹다는 「ăn」입니다. uống은 마시다, ngủ은 자다입니다.', explainVi: '먹다 = ăn; uống = 마시다; ngủ = 자다.' },
    ],
    't1-grammar': [
      { q: '밥___ 먹어요.', qVi: 'Chọn trợ từ đúng: “Tôi ăn cơm.”', choices: ['을', '이', '에', '와'], answer: 0,
        explain: '목적어 뒤에는 목적격 조사 을/를을 씁니다(밥을 먹어요).', explainVi: 'Sau tân ngữ dùng trợ từ 을/를: 밥을 먹어요.' },
      { q: '저___ 학생이에요.', qVi: 'Chọn trợ từ đúng: “Tôi là học sinh.”', choices: ['는', '를', '에', '이'], answer: 0,
        explain: '주제를 나타낼 때 은/는을 씁니다(저는 학생이에요).', explainVi: 'Chủ đề câu dùng 은/는: 저는 학생이에요.' },
    ],
    't1-conv': [
      { q: '가: 안녕하세요?\n나: ___', qVi: 'Chọn câu trả lời đúng cho lời chào.', choices: ['안녕하세요.', '감사합니다.', '미안합니다.', '안녕히 가세요.'], answer: 0,
        explain: '인사를 받으면 같은 인사말로 답합니다.', explainVi: 'Khi được chào, đáp lại bằng lời chào: 안녕하세요.' },
      { q: '가: 이름이 뭐예요?\n나: ___', qVi: 'Chọn câu trả lời đúng cho câu hỏi tên.', choices: ['저는 민수예요.', '네, 맞아요.', '물 주세요.', '여기가 어디예요?'], answer: 0,
        explain: '이름을 묻는 말에는 자기 이름을 답합니다.', explainVi: 'Khi được hỏi tên, trả lời bằng tên của mình.' },
    ],

    // ---------------- TOPIK 2급 · 초급 2 (시제·불규칙 활용·일상 회화·안내문) ----------------
    't2-hangul': [
      { q: '「꽃이」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「꽃이」 là gì?', choices: ['[꼬치]', '[꼬시]', '[꽃이]', '[꼬티]'], answer: 0,
        explain: '받침 ㅊ 뒤에 이가 오면 [치]로 소리 나 [꼬치]로 발음합니다.', explainVi: 'ㅊ + 이 đọc thành [치] nên 꽃이 đọc là [kko-chi].' },
      { q: '「읽어요」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「읽어요」 là gì?', choices: ['[일거요]', '[익어요]', '[일어요]', '[이거요]'], answer: 0,
        explain: '겹받침 ㄺ 뒤에 모음이 오면 ㄹ로 소리 나 [일거요]로 발음합니다.', explainVi: 'Phụ âm kép ㄺ trước nguyên âm đọc thành ㄹ: [il-geo-yo].' },
    ],
    't2-vocab': [
      { q: '「약속」의 뜻으로 알맞은 것은?', qVi: 'Nghĩa đúng của từ 「약속」 là gì?', choices: ['cuộc hẹn', 'thuốc', 'bưu điện', 'thời tiết'], answer: 0,
        explain: '약속은 만나기로 정한 약속, 「cuộc hẹn」입니다. 약은 thuốc입니다.', explainVi: '약속 = cuộc hẹn; 약 = thuốc.' },
      { q: '밑줄 친 말과 바꿔 쓸 수 있는 것은? 「아주」 맛있어요.', qVi: 'Từ nào có thể thay cho từ được gạch chân? 「아주」 맛있어요.',
        choices: ['매우', '조금', '아직', '먼저'], answer: 0,
        explain: '아주와 매우는 정도가 크다는 뜻으로 서로 바꿔 쓸 수 있습니다.', explainVi: '아주 và 매우 đều nghĩa “rất”, có thể thay thế nhau.' },
    ],
    't2-grammar': [
      { q: '어제 영화를 ___.', qVi: 'Chọn dạng đúng: “Hôm qua tôi đã xem phim.”', choices: ['봤어요', '보아요', '볼까요', '보세요'], answer: 0,
        explain: '과거의 일은 「-았/었-」을 써서 봤어요로 말합니다.', explainVi: 'Việc đã xảy ra dùng 「-았/었-」: 봤어요.' },
      { q: '날씨가 ___ 우산을 썼어요.', qVi: 'Chọn dạng đúng: “Vì thời tiết xấu nên tôi đã dùng ô.”', choices: ['나빠서', '나쁘고', '나쁘면', '나쁘지만'], answer: 0,
        explain: '이유를 나타낼 때 「-아서/어서」를 씁니다. 나쁘다 → 나빠서.', explainVi: 'Diễn đạt lý do dùng 「-아서/어서」: 나쁘다 → 나빠서.' },
    ],
    't2-conv': [
      { q: '도서관은 9시에 문을 엽니다. 일요일은 쉽니다.\n도서관에 갈 수 없는 날은?', qVi: 'Đọc thông báo: “Thư viện mở cửa lúc 9 giờ. Chủ nhật nghỉ.” Ngày nào không thể đến thư viện?',
        choices: ['일요일', '월요일', '9시', '아침'], answer: 0,
        explain: '안내문에 일요일은 쉰다고 했으므로 일요일에는 갈 수 없습니다.', explainVi: 'Thông báo ghi Chủ nhật nghỉ nên không đến được.' },
      { q: '가: 오늘 날씨가 어때요?\n나: ___', qVi: 'Chọn câu trả lời đúng cho câu hỏi về thời tiết.', choices: ['비가 와요.', '네, 좋아요.', '두 시예요.', '학생이에요.'], answer: 0,
        explain: '날씨를 묻는 말에는 날씨로 답합니다.', explainVi: 'Khi được hỏi thời tiết, trả lời về thời tiết.' },
    ],

    // ---------------- TOPIK 3급 · 중급 1 (연결어미·피동/사동 기초·사회생활 어휘) ----------------
    't3-hangul': [
      { q: '「국물」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「국물」 là gì?', choices: ['[궁물]', '[국물]', '[구물]', '[굴물]'], answer: 0,
        explain: '받침 ㄱ이 ㄴ 앞에서 비음화되어 [궁물]로 발음합니다.', explainVi: 'ㄱ trước ㄴ bị đồng hóa thành [ng]: [gung-mul].' },
      { q: '「닭을」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「닭을」 là gì?', choices: ['[달글]', '[닥을]', '[다글]', '[닭을]'], answer: 0,
        explain: '겹받침 ㄺ 뒤에 모음이 오면 ㄹ로 소리 나 [달글]로 발음합니다.', explainVi: 'ㄺ trước nguyên âm đọc thành ㄹ: [dal-geul].' },
    ],
    't3-vocab': [
      { q: '「예약」의 뜻으로 알맞은 것은?', qVi: 'Nghĩa đúng của từ 「예약」 là gì?', choices: ['đặt trước', 'giảm giá', 'nhân viên', 'chứng minh'], answer: 0,
        explain: '예약은 미리 자리를 정해 두는 것, 「đặt trước」입니다.', explainVi: '예약 = đặt trước (giữ chỗ trước).' },
      { q: '밑줄 친 말과 의미가 가장 가까운 것은? 「회의를 다음 주로 연기했다」', qVi: 'Từ nào gần nghĩa nhất với từ được gạch chân? 「회의를 다음 주로 연기했다」',
        choices: ['미뤘다', '취소했다', '시작했다', '발표했다'], answer: 0,
        explain: '연기하다는 날짜를 뒤로 미루다는 뜻입니다.', explainVi: '연기하다 = hoãn lại (dời ngày), gần nghĩa với 미루다.' },
    ],
    't3-grammar': [
      { q: '비가 와___ 우산을 썼어요.', qVi: 'Chọn vĩ tố liên kết đúng: “Vì trời mưa nên tôi đã dùng ô.”', choices: ['서', '도록', '려고', '거나'], answer: 0,
        explain: '이유를 나타내는 연결어미는 「-아서/어서」입니다(와서).', explainVi: 'Vĩ tố chỉ lý do là 「-아서/어서」: 와서.' },
      { q: '「동생이 책을 읽었다」를 사동문으로 바꾼 것은?', qVi: 'Chọn câu sai khiến (사동) đúng của 「동생이 책을 읽었다」.',
        choices: ['동생에게 책을 읽혔다.', '동생에게 책이 읽혔다.', '동생을 책이 읽혔다.', '동생에게 책을 읽었다.'], answer: 0,
        explain: '사동 접미사 「-히-」를 붙여 읽히다로 만들고, 시킨 사람은 「에게」로 표시합니다.', explainVi: 'Thêm hậu tố sai khiến 「-히-」 tạo 읽히다; người bị khiến dùng 「에게」.' },
    ],
    't3-conv': [
      { q: '휴대폰을 오래 보면 눈이 쉽게 피로해집니다. 30분마다 창밖을 보고 눈을 쉬게 하세요.\n이 글의 중심 내용은?', qVi: 'Đọc và chọn nội dung chính: “Nhìn điện thoại lâu sẽ khiến mắt mỏi. Cứ 30 phút hãy nhìn ra ngoài cửa sổ để mắt nghỉ.”',
        choices: ['눈을 쉬게 해야 한다', '휴대폰을 사야 한다', '창밖이 어둡다', '눈이 나쁜 사람은 없다'], answer: 0,
        explain: '글은 눈을 쉬게 하라는 조언을 하고 있습니다.', explainVi: 'Bài viết khuyên nên cho mắt nghỉ ngơi.' },
      { q: '가: 이 근처에 은행이 있어요?\n나: ___', qVi: 'Chọn câu trả lời đúng: “Gần đây có ngân hàng không?”',
        choices: ['네, 저기 사거리에 있어요.', '네, 은행원이에요.', '아니요, 은행에 가요.', '네, 돈이 많아요.'], answer: 0,
        explain: '위치를 묻는 말에는 장소로 답합니다.', explainVi: 'Câu hỏi về vị trí thì trả lời bằng địa điểm.' },
    ],

    // ---------------- TOPIK 4급 · 중급 2 (관용표현·기사/설명문·격식/비격식) ----------------
    't4-hangul': [
      { q: '「같이」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「같이」 là gì?', choices: ['[가치]', '[같이]', '[가티]', '[가시]'], answer: 0,
        explain: '받침 ㅌ이 뒷말 이와 만나 구개음화되어 [가치]로 발음합니다.', explainVi: 'ㅌ + 이 bị vòm hóa thành [치]: [ga-chi].' },
      { q: '「꽃잎」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「꽃잎」 là gì?', choices: ['[꼬닙]', '[꽃잎]', '[꼬칩]', '[꼰입]'], answer: 0,
        explain: '받침 ㅊ이 뒤의 ㅇ과 합쳐져 ㄴ으로 나 [꼬닙]으로 발음합니다.', explainVi: '꽃잎 đọc là [kko-nip] (ㅊ + 잎 → ㄴ).' },
    ],
    't4-vocab': [
      { q: '「발이 넓다」의 뜻으로 알맞은 것은?', qVi: 'Thành ngữ 「발이 넓다」 nghĩa là gì?', choices: ['아는 사람이 많다', '걸음이 빠르다', '키가 크다', '돈이 많다'], answer: 0,
        explain: '발이 넓다는 사귀는 사람이 많다는 관용 표현입니다.', explainVi: '「발이 넓다」 = quen biết rộng, có nhiều mối quan hệ.' },
      { q: '「그는 회사의 중책을 맡았다」에서 「중책」의 뜻은?', qVi: 'Trong câu 「그는 회사의 중책을 맡았다」, 「중책」 nghĩa là gì?',
        choices: ['중요한 책임', '무거운 책', '중간 직급', '새로운 업무'], answer: 0,
        explain: '중책(重責)은 무겁고 중요한 책임입니다.', explainVi: '중책 (trọng trách) = trách nhiệm quan trọng.' },
    ],
    't4-grammar': [
      { q: '「내일 시간 돼?」를 격식 있는 표현으로 바꾼 것은?', qVi: 'Chọn cách nói trang trọng tương ứng với 「내일 시간 돼?」.',
        choices: ['내일 시간 괜찮으십니까?', '내일 시간 있어?', '내일 시간 되니?', '내일 시간 될까?'], answer: 0,
        explain: '격식체에서는 「-으십니까」와 높임 어휘를 씁니다.', explainVi: 'Văn phong trang trọng dùng 「-으십니까」 và từ ngữ kính ngữ.' },
      { q: '이 제품은 디자인이 좋은 ___ 가격이 너무 비싸다.', qVi: 'Chọn cách nối đúng: “Sản phẩm này thiết kế đẹp nhưng giá quá đắt.”',
        choices: ['반면에', '데다가', '만큼', '대로'], answer: 0,
        explain: '앞뒤 내용이 반대일 때 「-ㄴ/는 반면에」를 씁니다.', explainVi: 'Khi hai vế đối lập dùng 「-ㄴ/는 반면에」 (trong khi).' },
    ],
    't4-conv': [
      { q: '지난달 우리 시의 대중교통 이용객이 10% 늘었다. 시는 버스 노선을 늘린 것이 이유라고 밝혔다. 그러나 시민들은 배차 간격이 여전히 길다고 말한다.\n이 글의 내용과 같은 것은?',
        qVi: 'Đọc đoạn tin và chọn ý đúng với nội dung.',
        choices: ['버스 이용객이 늘었지만 시민들은 배차 간격에 불만이 있다', '시가 버스 노선을 줄였다', '대중교통 이용객이 줄었다', '시민들이 버스 요금을 내렸다'], answer: 0,
        explain: '이용객은 늘었지만 시민 불만도 함께 전하고 있습니다.', explainVi: 'Lượng khách tăng nhưng người dân vẫn phàn nàn về giãn cách chuyến.' },
      { q: '가: 회의실 예약을 취소하고 싶은데요.\n나: ___', qVi: 'Chọn câu đáp đúng trong cuộc gọi đến cơ quan.',
        choices: ['네, 예약 번호를 말씀해 주시겠어요?', '네, 회의실이 좋아요.', '아니요, 취소했어요.', '네, 여기 회의실입니다.'], answer: 0,
        explain: '업무 상황에서는 요청을 확인하고 필요한 정보를 정중히 묻습니다.', explainVi: 'Trong tình huống công việc, xác nhận yêu cầu và hỏi thông tin cần thiết một cách lịch sự.' },
    ],

    // ---------------- TOPIK 5급 · 고급 1 (한자어·추상 어휘·논설문·고급 문형) ----------------
    't5-hangul': [
      { q: '「밟고」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「밟고」 là gì?', choices: ['[밥꼬]', '[발꼬]', '[밟꼬]', '[바꼬]'], answer: 0,
        explain: '겹받침 ㄼ은 자음 앞에서 ㄹ이 탈락해 [밥꼬]로 발음합니다.', explainVi: 'ㄼ đứng trước phụ âm thì mất ㄹ: [bap-kko].' },
      { q: '「맞히다」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「맞히다」 là gì?', choices: ['[마치다]', '[맞히다]', '[마시다]', '[마티다]'], answer: 0,
        explain: '받침 ㅈ이 히와 만나 [치]로 발음합니다.', explainVi: 'ㅈ + 히 đọc thành [치]: [ma-chi-da].' },
    ],
    't5-vocab': [
      { q: '「개선」과 「개정」의 차이를 바르게 설명한 것은?', qVi: 'Cách giải thích đúng về khác biệt giữa 「개선」 và 「개정」 là gì?',
        choices: ['개선은 좋은 방향으로 고치는 것, 개정은 규정이나 법을 고치는 것', '둘 다 법을 고치는 말이다', '개선은 나쁘게 만드는 것, 개정은 새로 만드는 것', '개선과 개정은 완전히 같은 말이다'], answer: 0,
        explain: '개선(改善)은 더 좋게, 개정(改正)은 잘못된 규정을 바로잡는 것입니다.', explainVi: '개선 = cải thiện theo hướng tốt hơn; 개정 = sửa đổi quy định, luật.' },
      { q: '「그의 발언은 논의의 초점을 흐렸다」에서 「흐리다」의 뜻은?', qVi: 'Trong câu 「그의 발언은 논의의 초점을 흐렸다」, 「흐리다」 nghĩa là gì?',
        choices: ['분명하지 않게 만들다', '물을 더럽히다', '날씨를 나쁘게 하다', '기억을 잃게 하다'], answer: 0,
        explain: '여기서 흐리다는 중심이 분명하지 않게 만든다는 뜻입니다.', explainVi: 'Ở đây 흐리다 = làm cho không rõ ràng (làm mờ trọng tâm).' },
    ],
    't5-grammar': [
      { q: '「그렇게 할 줄은 몰랐다」와 뜻이 가장 가까운 것은?', qVi: 'Câu nào gần nghĩa nhất với 「그렇게 할 줄은 몰랐다」?',
        choices: ['그렇게 할 거라고는 예상하지 못했다', '그렇게 하지 말았어야 했다', '그렇게 했어야 했다', '그렇게 하기로 했다'], answer: 0,
        explain: '「-ㄹ 줄 모르다」는 예상하지 못했다는 뜻입니다.', explainVi: '「-ㄹ 줄 모르다」 = không ngờ rằng…' },
      { q: '약속을 잊지 않았___ 큰일 날 뻔했다.', qVi: 'Chọn cấu trúc đúng: “May mà tôi không quên lời hẹn, không thì đã rắc rối to.”',
        choices: ['기에 망정이지', '는 바람에', '는 김에', '는 대신에'], answer: 0,
        explain: '「-기에 망정이지」는 다행인 조건을 나타냅니다.', explainVi: '「-기에 망정이지」 = may mà… nếu không thì…' },
    ],
    't5-conv': [
      { q: '기술은 편리함을 주지만, 그 편리함이 판단을 대신해서는 안 된다. 우리가 결정을 기술에 맡기는 순간 책임도 함께 넘어간다.\n이 글에서 글쓴이가 강조하는 것은?',
        qVi: 'Đọc đoạn văn và chọn điều tác giả nhấn mạnh.',
        choices: ['기술에 판단과 책임을 맡기지 말아야 한다', '기술은 쓸수록 좋다', '기술은 판단을 정확히 한다', '책임은 기술이 진다'], answer: 0,
        explain: '글쓴이는 편리함과 별개로 판단과 책임은 사람에게 남아야 한다고 말합니다.', explainVi: 'Tác giả nhấn mạnh phán đoán và trách nhiệm phải thuộc về con người.' },
      { q: '본 보고서는 청소년의 수면 부족 실태를 조사하고, 그 원인을 학습 시간과 화면 사용으로 나누어 분석한다. 마지막으로 학교와 가정에서 실천할 수 있는 방안을 제안한다.\n이 글의 목적으로 알맞은 것은?',
        qVi: 'Đọc đoạn văn và chọn mục đích của bài viết.',
        choices: ['조사 결과와 대안을 제시하려고', '청소년 수면을 비판하려고', '연구 방법을 반박하려고', '보고서 작성법을 알려 주려고'], answer: 0,
        explain: '보고서는 실태 조사–원인 분석–제안의 목적을 밝히고 있습니다.', explainVi: 'Báo cáo nêu mục đích: khảo sát, phân tích nguyên nhân và đề xuất giải pháp.' },
    ],

    // ---------------- TOPIK 6급 · 고급 2 (시사/학술 독해·뉘앙스·속담·관용) ----------------
    't6-hangul': [
      { q: '「협력」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「협력」 là gì?', choices: ['[혐녁]', '[협력]', '[혀벽]', '[혐력]'], answer: 0,
        explain: '받침 ㅂ이 ㄹ 앞에서 비음화되고 ㄹ이 ㄴ으로 나 [혐녁]으로 발음합니다.', explainVi: 'ㅂ trước ㄹ → [m], ㄹ → [n]: [hyeom-nyeok].' },
      { q: '「굳히다」의 발음으로 알맞은 것은?', qVi: 'Cách phát âm đúng của 「굳히다」 là gì?', choices: ['[구치다]', '[굳히다]', '[구티다]', '[구지다]'], answer: 0,
        explain: '받침 ㄷ이 히와 만나 [치]로 발음합니다.', explainVi: 'ㄷ + 히 → [치]: [gu-chi-da].' },
    ],
    't6-vocab': [
      { q: '속담 「빈 수레가 요란하다」의 뜻으로 알맞은 것은?', qVi: 'Tục ngữ 「빈 수레가 요란하다」 có nghĩa là gì?',
        choices: ['실속 없는 사람이 더 떠든다', '큰일을 겪으면 조용해진다', '일이 많으면 시끄럽다', '준비가 많을수록 좋다'], answer: 0,
        explain: '내용이 없는 사람일수록 겉으로 드러내며 떠든다는 뜻입니다.', explainVi: '“Xe rỗng kêu to” — người không có thực chất thường nói nhiều, phô trương.' },
      { q: '「그는 그 일을 해냈다」와 뉘앙스가 가장 비슷한 것은?', qVi: 'Câu nào có sắc thái gần nhất với 「그는 그 일을 해냈다」?',
        choices: ['그는 그 일을 끝내고야 말았다', '그는 그 일을 해낼 뻔했다', '그는 그 일을 해냈어야 했다', '그는 그 일을 해내지 않았다'], answer: 0,
        explain: '해내고야 말았다는 어려움을 이겨 끝냈다는 뉘앙스를 더합니다.', explainVi: '「-고야 말았다」 nhấn mạnh đã hoàn thành dù khó khăn.' },
    ],
    't6-grammar': [
      { q: '「그는 화가 났을 것이다」를 추측이 약한 표현으로 바꾼 것은?', qVi: 'Chọn cách diễn đạt phỏng đoán yếu hơn so với 「그는 화가 났을 것이다」.',
        choices: ['그는 화가 났을지도 모른다', '그는 화가 났음이 틀림없다', '그는 화가 났을 수밖에 없다', '그는 화가 나지 않았다'], answer: 0,
        explain: '「-ㄹ지도 모르다」는 가능성이 낮은 추측을 나타냅니다.', explainVi: '「-ㄹ지도 모르다」 diễn đạt phỏng đoán với khả năng thấp.' },
      { q: '「비가 오는 둥 마는 둥 했다」의 뜻으로 알맞은 것은?', qVi: 'Câu 「비가 오는 둥 마는 둥 했다」 nghĩa là gì?',
        choices: ['비가 올 듯 말 듯 했다', '비가 아주 많이 왔다', '비가 전혀 오지 않았다', '비가 그친 뒤에 왔다'], answer: 0,
        explain: '「-는 둥 마는 둥 하다」는 그럴 듯하다가 마는 상태를 나타냅니다.', explainVi: '「-는 둥 마는 둥 하다」 = lúc có lúc không, nửa vời.' },
    ],
    't6-conv': [
      { q: '인공지능이 만든 문장은 유창하지만, 그 유창함이 사실을 보증하지는 않는다. 독자는 문장의 매끄러움에 끌려 검증을 생략하기 쉽다. 따라서 문장의 품질과 정보의 신뢰성을 분리해 평가하는 훈련이 필요하다.\n이 글의 논지로 알맞은 것은?',
        qVi: 'Đọc đoạn văn và chọn luận điểm của bài.',
        choices: ['표현의 유창함과 정보의 신뢰성을 구분해 평가해야 한다', '인공지능 문장은 읽을 가치가 없다', '독자는 문장을 길게 써야 한다', '유창한 문장은 사실과 같다'], answer: 0,
        explain: '글쓴이는 유창함과 신뢰성을 분리해 평가할 것을 주장합니다.', explainVi: 'Luận điểm: cần tách biệt đánh giá độ trôi chảy và độ tin cậy của thông tin.' },
      { q: '「그의 주장은 근거가 빈약하다. ( ) 자료의 해석도 자의적이다.」\n괄호에 들어갈 말로 가장 알맞은 것은?', qVi: 'Chọn từ thích hợp nhất điền vào chỗ trống trong ngoặc.',
        choices: ['게다가', '그러나', '따라서', '비록'], answer: 0,
        explain: '앞 내용에 같은 방향의 문제를 더할 때 「게다가」를 씁니다.', explainVi: 'Thêm một vấn đề cùng chiều dùng 「게다가」 (hơn nữa).' },
    ],
  };
});
