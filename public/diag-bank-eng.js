// 계통 진단고사 문항 은행 — 영어 (초1~고3, 영역 3개 × 학년 12개 = 36단원, 단원당 2문항)
// 문항 형식: [줄기, 정답, [오답1, 오답2, 오답3], 해설]
(function (root, factory) {
  const v = factory();
  if (typeof module === 'object' && module.exports) module.exports = v;
  else (root.DIAG_BANKS = root.DIAG_BANKS || {}).eng = v;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return {
    'eng-e1-vocab': [
      ['Which word starts with the letter "b"?', 'book', ['apple', 'cat', 'dog'], 'book starts with b.'],
      ['"사과"를 영어로 하면?', 'apple', ['banana', 'orange', 'grape'], '사과는 apple이에요.'],
    ],
    'eng-e2-vocab': [
      ['"안녕"에 해당하는 인사말은?', 'Hello', ['Goodbye', 'Sorry', 'Please'], '만날 때는 Hello라고 해요.'],
      ['"어머니"를 영어로 하면?', 'mother', ['father', 'brother', 'sister'], '어머니는 mother예요.'],
    ],
    'eng-e3-vocab': [
      ['Choose the word that means "물".', 'water', ['fire', 'milk', 'juice'], '물은 water예요.'],
      ['"학교"를 영어로 하면?', 'school', ['hospital', 'market', 'station'], '학교는 school이에요.'],
    ],
    'eng-e4-vocab': [
      ['Which word is a job?', 'teacher', ['table', 'yellow', 'run'], 'teacher(선생님)는 직업을 나타내는 말이에요.'],
      ['Which word is a place?', 'library', ['apple', 'happy', 'swim'], 'library(도서관)는 장소를 나타내요.'],
    ],
    'eng-e5-vocab': [
      ['Choose the best word: "I am ___ because I passed the test."', 'happy', ['sad', 'hungry', 'angry'], '시험에 붙었으니 기쁜(happy) 마음이에요.'],
      ['Choose the best word: "It is ___ outside. Take an umbrella."', 'rainy', ['sunny', 'dry', 'warm'], '우산을 챙기라고 했으니 비가 오는(rainy) 날씨예요.'],
    ],
    'eng-e6-vocab': [
      ['The opposite of "big" is?', 'small', ['large', 'tall', 'wide'], 'big(큰)의 반대말은 small(작은)이에요.'],
      ['The opposite of "early" is?', 'late', ['fast', 'slow', 'quick'], 'early(이른)의 반대말은 late(늦은)예요.'],
    ],
    'eng-m1-vocab': [
      ['Choose the correct meaning of "borrow".', '빌리다', ['빌려주다', '사다', '팔다'], 'borrow는 (남의 것을) 빌리다라는 뜻이에요.'],
      ['Choose the word that means "약속".', 'promise', ['present', 'problem', 'project'], '약속은 promise예요.'],
    ],
    'eng-m2-vocab': [
      ['Choose the word closest in meaning to "important".', 'vital', ['tiny', 'quiet', 'empty'], 'important와 vital은 모두 중요한이라는 뜻이에요.'],
      ['Choose the word that best fits: "The road was ___ after the rain."', 'slippery', ['crowded', 'delicious', 'silent'], '비가 온 뒤 길은 미끄러워요(slippery).'],
    ],
    'eng-m3-vocab': [
      ['Choose the correct meaning of "give up".', '포기하다', ['일어나다', '찾아가다', '돌아오다'], 'give up은 포기하다라는 뜻의 구동사예요.'],
      ['Choose the word closest in meaning to "abundant".', 'plentiful', ['rare', 'narrow', 'noisy'], 'abundant와 plentiful은 모두 풍부한이라는 뜻이에요.'],
    ],
    'eng-h1-vocab': [
      ['Choose the word closest in meaning to "essential".', 'necessary', ['optional', 'temporary', 'artificial'], 'essential과 necessary는 모두 필수적인이라는 뜻이에요.'],
      ['Choose the correct meaning of "in spite of".', '~에도 불구하고', ['~때문에', '~하는 대신에', '~하자마자'], 'in spite of는 양보를 나타내요.'],
    ],
    'eng-h2-vocab': [
      ['Choose the meaning of "bear" in "bear the pain".', '참다', ['곰', '낳다', '운반하다'], 'bear는 문맥에 따라 참다라는 뜻으로 쓰여요.'],
      ['Choose the word closest in meaning to "sustain".', 'maintain', ['destroy', 'ignore', 'reduce'], 'sustain은 유지하다(maintain)는 뜻이에요.'],
    ],
    'eng-h3-vocab': [
      ['The prefix "bene-" in "benefit" means?', 'good', ['bad', 'before', 'under'], 'bene-는 좋은(good)이라는 뜻의 접두사예요.'],
      ['Choose the word closest in meaning to "ambiguous".', 'unclear', ['certain', 'simple', 'direct'], 'ambiguous는 모호한, 불분명한이라는 뜻이에요.'],
    ],
    'eng-e1-gram': [
      ['Choose the correct sentence.', 'I am a student.', ['I is a student.', 'I are a student.', 'I be a student.'], 'I 뒤에는 am을 써요.'],
      ['"She ___ my sister." 빈칸에 알맞은 것은?', 'is', ['am', 'are', 'be'], '3인칭 단수 주어에는 is를 써요.'],
    ],
    'eng-e2-gram': [
      ['"He ___ soccer every day." 빈칸에 알맞은 것은?', 'plays', ['play', 'playing', 'played'], '3인칭 단수 현재형에는 동사에 -s를 붙여요.'],
      ['Choose the correct negative sentence.', "I don't like coffee.", ["I doesn't like coffee.", 'I not like coffee.', "I amn't like coffee."], 'I 뒤의 부정은 do not(don\'t)을 써요.'],
    ],
    'eng-e3-gram': [
      ['"They ___ TV now." 빈칸에 알맞은 것은?', 'are watching', ['watch', 'watches', 'watched'], 'now가 있으므로 현재진행형을 써요.'],
      ['The past tense of "go" is?', 'went', ['goed', 'gone', 'going'], 'go의 과거형은 불규칙하게 went예요.'],
    ],
    'eng-e4-gram': [
      ['"___ you swim?" 빈칸에 알맞은 것은?', 'Can', ['Are', 'Do', 'Is'], '능력을 묻는 말에는 조동사 Can을 써요.'],
      ['Choose the correct question.', 'Where do you live?', ['Where you live?', 'Where does you live?', 'Where are you live?'], '의문사 + do + 주어 + 동사원형 순서예요.'],
    ],
    'eng-e5-gram': [
      ['"This book is ___ than that one." 빈칸에 알맞은 것은?', 'more interesting', ['interesting', 'most interesting', 'the most interesting'], '긴 형용사의 비교급은 more를 붙여요.'],
      ['The superlative of "good" is?', 'best', ['gooder', 'better', 'most good'], 'good - better - best로 변해요.'],
    ],
    'eng-e6-gram': [
      ['"I want ___ a doctor." 빈칸에 알맞은 것은?', 'to be', ['be', 'being', 'been'], 'want 뒤에는 to부정사가 와요.'],
      ['Choose the correct sentence.', 'I enjoy reading.', ['I enjoy to read.', 'I enjoy read.', 'I enjoy to reading.'], 'enjoy 뒤에는 동명사(-ing)가 와요.'],
    ],
    'eng-m1-gram': [
      ['"I ___ in Seoul for ten years." 빈칸에 알맞은 것은?', 'have lived', ['live', 'lived', 'am living'], 'for ten years처럼 계속을 나타낼 때 현재완료를 써요.'],
      ['Choose the passive form of "They built the bridge."', 'The bridge was built.', ['The bridge built.', 'The bridge is build.', 'The bridge were built.'], '과거 수동태는 was/were + 과거분사예요.'],
    ],
    'eng-m2-gram': [
      ['"The man ___ lives next door is a doctor." 빈칸에 알맞은 것은?', 'who', ['which', 'what', 'whose'], '사람을 받는 주격 관계대명사는 who예요.'],
      ['"She was sick, ___ she went to school." 빈칸에 알맞은 것은?', 'but', ['so', 'because', 'or'], '아팠지만 학교에 갔다는 반대의 뜻이므로 but을 써요.'],
    ],
    'eng-m3-gram': [
      ['"___ tired, she went to bed." 빈칸에 알맞은 것은?', 'Being', ['Been', 'Be', 'To be'], '분사구문은 Being으로 시작해요.'],
      ['"If I ___ rich, I would travel." 빈칸에 알맞은 것은?', 'were', ['am', 'was', 'be'], '가정법 과거에서는 be동사로 were를 써요.'],
    ],
    'eng-h1-gram': [
      ['"She gave me a book."의 문장 형식은?', '4형식', ['3형식', '5형식', '2형식'], '주어+동사+간접목적어+직접목적어이므로 4형식이에요.'],
      ['"The soup tastes good."에서 good의 역할은?', '보어', ['목적어', '부사', '주어'], 'taste는 2형식 동사로 good은 주격보어예요.'],
    ],
    'eng-h2-gram': [
      ['Choose the grammatically correct sentence.', 'The number of students is increasing.', ['The number of students are increasing.', 'The number of students were increasing.', 'The number of students have increased.'], 'The number of는 단수로 취급해 is를 써요.'],
      ['Choose the correct sentence.', 'He suggested that she go home.', ['He suggested that she goes home.', 'He suggested that she went home.', 'He suggested that she going home.'], 'suggest 뒤 that절에는 동사원형을 써요.'],
    ],
    'eng-h3-gram': [
      ['Choose the grammatically incorrect sentence.', 'Neither of them know the answer.', ['Neither of them knows the answer.', 'Either of them knows the answer.', 'Both of them know the answer.'], 'Neither of는 단수 취급하므로 knows가 맞아요.'],
      ['Choose the correct sentence.', 'Hardly had he arrived when it began to rain.', ['Hardly he had arrived when it began to rain.', 'Hardly had he arrived than it began to rain.', 'Hardly he arrived when began to rain.'], '부정어 도치 구문으로 Hardly had + 주어 + p.p. ... when이에요.'],
    ],
    'eng-e1-read': [
      ['Which word means a thing you read?', 'book', ['spoon', 'shoe', 'cup'], '책(book)은 읽는 것이에요.'],
      ['Which word is an animal?', 'tiger', ['chair', 'bread', 'door'], 'tiger(호랑이)는 동물이에요.'],
    ],
    'eng-e2-read': [
      ['"I have two apples." How many apples?', 'two', ['one', 'three', 'four'], 'two는 2개라는 뜻이에요.'],
      ['"She is my sister." Who is she?', 'my sister', ['my teacher', 'my dog', 'my friend'], 'sister는 언니·누나·여동생이에요.'],
    ],
    'eng-e3-read': [
      ['"Tom gets up at seven. He eats breakfast and goes to school." What does Tom do first?', 'gets up', ['eats breakfast', 'goes to school', 'sleeps'], '일어나고 나서 아침을 먹고 학교에 가요.'],
      ['"The cat is on the sofa." Where is the cat?', 'on the sofa', ['under the table', 'in the box', 'on the bed'], 'on은 ~위에라는 뜻이에요.'],
    ],
    'eng-e4-read': [
      ['"The museum opens at 9 a.m. and closes at 6 p.m. It is closed on Mondays." When is the museum closed?', 'Mondays', ['9 a.m.', '6 p.m.', 'Sundays'], '월요일에는 문을 닫는다고 했어요.'],
      ['"Lunch is served from 12 to 1 p.m. in the cafeteria." Where is lunch served?', 'cafeteria', ['classroom', 'library', 'gym'], 'cafeteria(식당)에서 점심을 준다고 했어요.'],
    ],
    'eng-e5-read': [
      ['"Please turn off your phone during the movie." What is the purpose of this notice?', 'to ask people to be quiet', ['to sell tickets', 'to introduce a movie', 'to advertise a phone'], '영화 중에는 조용히 해 달라는 안내예요.'],
      ['"Thank you for your help. I could finish the project because of you." What is this message for?', 'to say thank you', ['to ask for help', 'to complain', 'to order food'], '도움에 감사하는 메시지예요.'],
    ],
    'eng-e6-read': [
      ['"Many students feel tired in the morning because they sleep late. Going to bed early helps them focus in class." What is the main idea?', 'Going to bed early helps students focus.', ['Students sleep late.', 'Morning classes are short.', 'Students dislike school.'], '일찍 자면 집중에 도움이 된다는 것이 중심 내용이에요.'],
      ['"Recycling saves energy and reduces waste. Everyone should recycle at home." What is the writer asking?', 'to recycle at home', ['to stop recycling', 'to use more energy', 'to buy new things'], '집에서 재활용하자고 요청하고 있어요.'],
    ],
    'eng-m1-read': [
      ['"Many people believe that reading before bed helps them relax. However, some experts say screens, not books, are the problem." What is the topic?', 'reading before bed', ['screens', 'experts', 'sleep'], '잠들기 전 독서에 대한 두 관점을 다루고 있어요.'],
      ['"Our city opened a new park last month. Families now have a place to walk and play." What is the best title?', 'A New Park for Families', ['How to Build a House', 'The History of Our City', 'Why Parks Are Expensive'], '새로 문을 연 공원에 대한 글이에요.'],
    ],
    'eng-m2-read': [
      ['"Volunteering is good for you, not just for others. Studies show that helping others ___ feelings of happiness." Which fits the blank?', 'increases', ['decreases', 'removes', 'ignores'], '봉사가 행복감을 높인다는 흐름이에요.'],
      ['"She was so ___ that she fell asleep during the movie." Which fits the blank?', 'exhausted', ['excited', 'careful', 'famous'], '영화 중에 잠들 만큼 지쳤다(exhausted)는 뜻이에요.'],
    ],
    'eng-m3-read': [
      ['Arrange in order: (A) Then add water. (B) First, put the powder in a cup. (C) Finally, stir it well.', 'B-A-C', ['A-B-C', 'C-B-A', 'B-C-A'], 'First → Then → Finally 순서예요.'],
      ['Which sentence should be inserted? "Sunlight is important for plants. ___ Therefore, plants should be placed near a window."', 'They use light to make food.', ['They need water.', 'Plants are green.', 'Windows are expensive.'], '빛으로 양분을 만든다는 설명이 이어져야 해요.'],
    ],
    'eng-h1-read': [
      ['"The new policy, intended to reduce traffic, has had the opposite effect." What does the writer imply?', 'The policy failed.', ['The policy worked.', 'Traffic decreased.', 'No policy exists.'], '의도와 반대 결과가 나왔다는 뜻이에요.'],
      ['"It is easy to criticize; it is much harder to propose a better plan." What is the writer\'s attitude?', 'critical of thoughtless criticism', ['supportive of criticism', 'indifferent', 'angry at plans'], '비판보다 대안 제시가 어렵다고 말하며 무책임한 비판을 꼬집어요.'],
    ],
    'eng-h2-read': [
      ['"Although the theory was widely accepted for decades, recent experiments have raised doubts about its central claim." What is the main point?', 'The theory is now questioned.', ['The theory is proven.', 'Experiments are unnecessary.', 'The theory is new.'], '최근 실험으로 이론의 핵심 주장에 의문이 생겼다는 내용이에요.'],
      ['Summarize: "Regular exercise improves heart health, reduces stress, and helps sleep. Even 20 minutes a day makes a difference."', 'Exercise has several health benefits.', ['Exercise is bad for the heart.', 'People sleep too much.', '20 minutes is too long.'], '운동의 여러 이점을 요약한 문장이에요.'],
    ],
    'eng-h3-read': [
      ['"The author argues that technology isolates us; yet the same tools connect families across continents." What is the writer doing?', 'presenting a counterexample', ['agreeing fully', 'changing the topic', 'defining technology'], '반래를 들어 필자의 주장에 반박하고 있어요.'],
      ['"Scarcely had the announcement been made when the market reacted." What happened first?', 'the announcement', ['the market reaction', 'neither happened', 'at the same time'], 'Scarcely A when B는 A가 먼저 일어났다는 뜻이에요.'],
    ],
  };
});
