# 🛒 작업 1 — 쿠팡 상품 리뷰 요약 채우기

> ⏸️ **보류 (2026-12-17)** — 사용자 요청으로 이 작업은 **우선 보류**입니다. `to_muse.json`의 `cmd-20261217-002` 상태도 `paused`입니다. 다시 열리기 전까지 이 작업을 진행하지 마세요.

- 기준 데이터: 특가 피드 `coupang_pick/deals.json` (갱신 2026-12-16)
- 이번 작업일: 2026-12-17 (KST)
- 대상: 리뷰 요약이 비어 있는 상품 **106건** — 배치 A 24건(오늘 필수) + 배치 B 82건(이어서)

## 무엇을 하는 작업인가

특가 피드 카드에는 상품별 `reviewSummary`(별점·리뷰 수·리뷰에서 뽑은 짧은 장단점 3줄)가 붙습니다.
아래 상품들은 이 요약이 비어 있거나 한쪽이 없습니다. 상품 페이지의 실제 리뷰를 읽고 **채워 넣을 JSON**을 만들어 주세요.

## 실행 순서 (상품 1건당)

1. 아래 표의 상품 URL을 연다. (링크가 안 열리면 상품명으로 쿠팡에서 검색)
2. 상품 페이지에서 **별점·리뷰 수**를 확인한다. 리뷰 탭에서 **도움순/최신순 리뷰 20~30개**를 읽는다.
3. 반복해서 나오는 칭찬을 `pros`, 반복해서 나오는 불만을 `cons`로 2~4개씩 뽑는다.
   - 배송 관련 불만(파손·지연)은 상품 품질과 구분해서, 진짜 상품 평가만 `cons`에 넣는다.
   - 상품과 무관한 리뷰, 이벤트성 리뷰, 다른 옵션 상품 리뷰는 뺀다.
4. 그 상품을 한 문장으로 정리한 `summary`(25~40자)를 쓴다.
5. 리뷰가 50개 미만이면 억지로 만들지 말고 `"pros": [], "cons": [], "summary": "리뷰 부족"`으로 표시한다.

## 출력 포맷 (JSON 하나로 모아서 답하기)

아래 블록은 **형식 예시**입니다. 숫자·문장은 실제 상품 페이지에서 읽은 값으로 채우세요.

```json
[
  {
    "id": "kimchi-sabal",
    "rating": 4.6,
    "reviewCount": 183987,
    "pros": ["국물이 얼큰하고 김치 맛이 진하다", "12개입이라 사무실·집에 두고 먹기 좋다", "끓는 물만 있으면 3분"],
    "cons": ["면이 얇아 금방 불는다", "건더기가 적은 편"],
    "summary": "매운 김치 국물이 살아 있는 사발면, 12개 묶음 가성비"
  }
]
```

필드 규칙:

- `id`: 아래 표의 상품 ID를 **그대로** 쓴다. (표에 없는 상품은 만들지 않는다)
- `rating`: 상품 페이지 별점(0.1 단위). `reviewCount`: 리뷰 수(정수).
- `pros` / `cons`: 각 2~4개, 한 줄 20자 안팎의 구어체. 리뷰에 없는 내용은 쓰지 않는다.
- `summary`: 25~40자 한 문장. 과장·최상급 표현("최고", "완벽")은 쓰지 않는다.
- 리뷰 작성자 닉네임·프로필·사진 속 얼굴·연락처 등 개인정보는 옮기지 않는다. 리뷰 문장을 그대로 길게 인용하지 말고 요약한다.
- 없는 상품·추측으로 채우지 않는다. 확인이 안 되면 그 상품은 결과에서 빼고 `"id": "...", "note": "확인 불가(사유)"`로 따로 적는다.

## 배치 A — 오늘 먼저 (24건)

리뷰 요약이 아예 없거나 별점이 비어 있는 상품입니다. 여기부터 끝내고 결과를 먼저 보내 주세요.

| # | id | 상품명 | 가격 | 리뷰 수 | 상품 URL |
|---|---|---|---|---|---|
| 1 | `kimchi-sabal` | 농심 김치 사발면 86g, 12개 🔥 | 10,010원 | 183987 | https://www.coupang.com/vp/products/53435829?itemId=53435829&vendorItemId=84993757017 |
| 2 | `electricblanket` | 한일의료기 탄소열선 고급 전기요 HL-D205, 북극곰, M (100 x 180 cm) | 27,900원 | - | https://link.coupang.com/a/jv7buh1sJ2 |
| 3 | `humidifier2` | 2L 대용량 가습기 듀얼 미스트 무드등, 베이지 | 14,150원 | - | https://www.coupang.com/vp/products/29258614129?itemId=29258614129&vendorItemId=96176548114 |
| 4 | `hipass` | 엠피온 무선 하이패스 단말기 SET-525A + 태양광 거치대 | 62,900원 | - | https://www.coupang.com/vp/products/80101346?itemId=80101346&vendorItemId=3136078663 |
| 5 | `calendar` | 아르누보 2027 레트로 탁상 달력, 2개 | 6,910원 | - | https://www.coupang.com/vp/products/29370498669?itemId=29370498669&vendorItemId=96282685666 |
| 6 | `belt` | 라이프컴바인 1+1 남성 가죽벨트 | 9,800원 | - | https://www.coupang.com/vp/products/23357787868?itemId=23357787868&vendorItemId=90388335301 |
| 7 | `hairband` | 헤어센틱 무매듭 머리끈 500개 + 파우치 5개 | 8,900원 | - | https://www.coupang.com/vp/products/28700458335?itemId=28700458335&vendorItemId=95641508517 |
| 8 | `mask` | 타이탄워크 에어홀 방한마스크, 김서림 방지 기모 | 18,900원 | - | https://www.coupang.com/vp/products/24313266834?itemId=24313266834&vendorItemId=91329097733 |
| 9 | `slipper` | 누베 2세대 무중력 에어쿠션 EVA 슬리퍼 | 18,900원 | - | https://www.coupang.com/vp/products/28366367029?itemId=28366367029&vendorItemId=95318815755 |
| 10 | `knit` | 라뷰드 슬림핏 골지 니트 목폴라, 2개 세트 | 19,800원 | - | https://www.coupang.com/vp/products/26529685032?itemId=26529685032&vendorItemId=93503849555 |
| 11 | `training` | 시온 사이드 스냅 와이드 트레이닝팬츠 1+1 | 39,700원 | - | https://www.coupang.com/vp/products/26802709878?itemId=26802709878&vendorItemId=93736151853 |
| 12 | `heatvest` | 2026 갓힛 발열조끼 온열 패딩, 배터리 포함 | 59,800원 | - | https://www.coupang.com/vp/products/27202121812?itemId=27202121812&vendorItemId=94181236577 |
| 13 | `apple-cheongsong` | 정품 고당도 청송 부사사과, 5kg (대과) | 59,500원 | 204 | https://www.coupang.com/vp/products/29327583782?itemId=29327583782&vendorItemId=96241868393 |
| 14 | `shinemuscat` | 최대 21brix 고당도선별 샤인머스켓, 2kg 내외 | 15,900원 | 166 | https://www.coupang.com/vp/products/29442648310?itemId=29442648310&vendorItemId=96352128053 |
| 15 | `apple-hongro` | 고당도 햇 사과 아삭 홍로, 4kg 대과 | 29,800원 | 753 | https://www.coupang.com/vp/products/29056488220?itemId=29056488220&vendorItemId=95983053986 |
| 16 | `apple-gb` | 과즙가득 고당도 경북 햇 부사사과, 5kg 특대과 | 47,000원 | 30 | https://www.coupang.com/vp/products/29391730880?itemId=29391730880&vendorItemId=96302996666 |
| 17 | `superwash` | 슈퍼워시 가루세제 본품, 10kg | 9,030원 | 43283 | https://www.coupang.com/vp/products/24122488788?itemId=24122488788&vendorItemId=86420223759 |
| 18 | `tonymoly-toner` | 토니모리 세라마이드 모찌 토너, 100ml | 4,750원 | 49634 | https://www.coupang.com/vp/products/24217763215?itemId=24217763215&vendorItemId=95436470738 |
| 19 | `yexxi-20k` | YEXXI 대용량 고속충전 보조배터리 20000mAh PD 22.5W, 블랙 | 18,900원 | 3803 | https://www.coupang.com/vp/products/27209030434?itemId=27209030434&vendorItemId=96463818515 |
| 20 | `modis-mag` | 모디스 초경량 무선 충전 맥세이프 보조배터리 5000mAh, 화이트 | 7,150원 | 1981 | https://www.coupang.com/vp/products/26047227258?itemId=26047227258&vendorItemId=93028704269 |
| 21 | `covernat-puffer` | 커버낫 남녀공용 논 퀼팅 숏 푸퍼 패딩 | 84,150원 | 24 | https://www.coupang.com/vp/products/27221564138?itemId=27221564138&vendorItemId=94111879121 |
| 22 | `pga-down` | PGA 26FW 남성 덕다운믹스 후드 패딩점퍼 PGMJP64991 | 129,900원 | 25 | https://www.coupang.com/vp/products/29423644219?itemId=29423644219&vendorItemId=96382035495 |
| 23 | `royal-puppy` | 로얄캐닌 미니 인도어 퍼피 1.5kg | 21,390원 | 16392 | https://www.coupang.com/vp/products/15276064396?itemId=15276064396&vendorItemId=95414137420 |
| 24 | `fresh-salad-gomgom` | 곰곰 원데이 샐러드 채소 3개입, 210g, 1봉 | 3,200원 | 5443 | https://www.coupang.com/vp/products/17013626656?itemId=17013626656&vendorItemId=84189368869 |

## 배치 B — 이어서 (82건)

별점은 있지만 리뷰에서 뽑은 장단점 줄이 비어 있는 상품입니다. 리뷰 수가 많은 순서이니 위에서부터 처리하고,
배치 A 결과를 보낸 뒤 10건씩 나눠서 보내도 됩니다.

### 🥬 로켓프레시 (12건)

| id | 상품명 | 가격 | 리뷰 수 | 상품 URL |
|---|---|---|---|---|
| `fresh-banana-dole` | 돌 스위티오 바나나, 1kg 내외, 1개 | 4,100원 | 756267 | https://www.coupang.com/vp/products/490814306?itemId=490814306&vendorItemId=4242007843 |
| `fresh-milk-gomgom-1a` | 곰곰 신선한 1A 우유, 900ml, 2개 | 3,690원 | 697602 | https://www.coupang.com/vp/products/2189623987?itemId=2189623987&vendorItemId=70187605147 |
| `fresh-egg-gomgom-xl` | 곰곰 무항생제 신선한 특란, 30구, 1개 | 7,090원 | 450331 | https://www.coupang.com/vp/products/2275793934?itemId=2275793934&vendorItemId=70272921457 |
| `fresh-banana-summifru` | 스미후루 필리핀산 감숙왕 바나나, 1kg 내외, 1개 | 3,340원 | 289036 | https://www.coupang.com/vp/products/21611528915?itemId=21611528915&vendorItemId=88662755534 |
| `fresh-tofu-maeunmul` | 맑은물에 국산콩 100% 촌두부, 550g, 1개 | 3,290원 | 276180 | https://www.coupang.com/vp/products/493784831?itemId=493784831&vendorItemId=4252923603 |
| `fresh-tangerine-gyultam` | 귤탐 당도선별 11Brix 감귤, 2kg(로열과), 1개 | 11,740원 | 155231 | https://www.coupang.com/vp/products/16349390568?itemId=16349390568&vendorItemId=82703198400 |
| `fresh-kimchi-jongga` | 종가 맛김치, 1.2kg, 1개 | 14,500원 | 105218 | https://www.coupang.com/vp/products/17319879727?itemId=17319879727&vendorItemId=84490613956 |
| `fresh-pork-handon-500` | 한돈 삼겹살 구이용 (냉장), 500g, 1개 | 12,950원 | 70193 | https://www.coupang.com/vp/products/17891605077?itemId=17891605077&vendorItemId=85054516719 |
| `fresh-pork-gomgom-500` | 곰곰 한돈 삼겹살 구이용 (냉장), 500g, 1개 | 13,590원 | 50902 | https://www.coupang.com/vp/products/3603503962?itemId=3603503962&vendorItemId=71589185727 |
| `fresh-salad-fig` | 피그인더가든 신선함이 오래가는 데일리믹스, 200g, 1개 | 2,990원 | 31926 | https://www.coupang.com/vp/products/24409324872?itemId=24409324872&vendorItemId=91423996171 |
| `fresh-tangerine-gomgom` | 곰곰 고당도 12.5brix 감귤, 1kg(로열과), 1개 | 7,040원 | 29916 | https://www.coupang.com/vp/products/20757924247?itemId=20757924247&vendorItemId=87828151329 |
| `fresh-chicken-gomgom` | 곰곰 무항생제 인증 닭가슴살 (냉장), 400g, 1개 | 4,900원 | 8909 | https://www.coupang.com/vp/products/24497232416?itemId=24497232416&vendorItemId=91510370755 |

### 생필품 (13건)

| id | 상품명 | 가격 | 리뷰 수 | 상품 URL |
|---|---|---|---|---|
| `tspower` | 탐사 파워워시 액체세제 본품, 2.5L, 4개 | 10,990원 | 262561 | https://www.coupang.com/vp/products/963650372?itemId=963650372&vendorItemId=5366789544 |
| `kitchentowel` | 코멧 깨끗한 천연펄프 2겹 키친타월 150매, 8롤, 1개 | 6,870원 | 249874 | https://link.coupang.com/a/jv7hMpRitU |
| `acts-std` | 액츠 퍼펙트 실내건조 액상세제 일반용, 2.7L, 3개 | 26,450원 | 124036 | https://www.coupang.com/vp/products/28833244715?itemId=28833244715&vendorItemId=95809779160 |
| `dishsoap` | 순샘 구연산 자몽향 주방세제 리필, 1.6L, 2개 | 7,600원 | 93096 | https://link.coupang.com/a/jv7llfBKHA |
| `battery` | 벡셀 아이프라임 알카라인 AA건전지, 40개입 | 10,340원 | 59111 | https://www.coupang.com/vp/products/22052097472?itemId=22052097472&vendorItemId=89099363642 |
| `schlecker` | 쉬슬러 액체세제 에이프릴 본품, 2.5L, 4개 | 16,830원 | 45780 | https://www.coupang.com/vp/products/25821486305?itemId=25821486305&vendorItemId=92054229067 |
| `spark-powder` | 스파크 오리지널 분말세제 본품, 5.5kg | 8,300원 | 39919 | https://www.coupang.com/vp/products/19610359789?itemId=19610359789&vendorItemId=86717343361 |
| `acts-baking` | 액츠 퍼펙트 베이킹소다 액상세제 리필, 2L, 2개 | 8,970원 | 34860 | https://www.coupang.com/vp/products/23053834459?itemId=23053834459&vendorItemId=95810175872 |
| `pizi-detergent` | 피지 모락셀라 냄새제거 세탁세제 코튼향, 2.1L | 15,790원 | 28877 | https://www.coupang.com/vp/products/24689455523?itemId=24689455523&vendorItemId=95175775104 |
| `acts-deep` | 액츠 퍼펙트 딥클린 액상세제 리필, 2L, 2개 | 7,970원 | 21904 | https://www.coupang.com/vp/products/23053721197?itemId=23053721197&vendorItemId=95810175871 |
| `touch-detergent` | 터치 고농축 액체세제 코델리아, 3.05L, 8개 | 39,300원 | 18624 | https://www.coupang.com/vp/products/23645814389?itemId=23645814389&vendorItemId=90941717080 |
| `hotpack` | 핫타임 핫팩 핫 보온대 160g, 50개 | 27,160원 | 4292 | https://link.coupang.com/a/jtG4unXaMf |
| `wipes` | 담다 대용량 캡형 물티슈 100매 x 20팩 | 21,740원 | 2204 | https://link.coupang.com/a/jtGCGiDEmi |

### 먹거리 (8건)

| id | 상품명 | 가격 | 리뷰 수 | 상품 URL |
|---|---|---|---|---|
| `samyang-ramen` | 삼양라면 120g, 10개 | 6,160원 | 216398 | https://www.coupang.com/vp/products/20016461988?itemId=20016461988&vendorItemId=84994379967 |
| `tangerine` | 귤탐 당도선별 11Brix 감귤, 2kg | 11,740원 | 154827 | https://www.coupang.com/vp/products/16349390568?itemId=16349390568&vendorItemId=82703198400 |
| `fishcake` | 삼진어묵 오동통 모듬어묵 + 스프, 700g, 1개 | 7,980원 | 20960 | https://link.coupang.com/a/jv7ABPMIge |
| `samyang1963` | 삼양 1963 라면 131g, 12개 | 12,170원 | 13952 | https://www.coupang.com/vp/products/26974495960?itemId=26974495960&vendorItemId=93943366171 |
| `ricenoodle` | 한끼든든 쌀국수 멸치맛, 92g, 12개 | 34,900원 | 5656 | https://www.coupang.com/vp/products/15759531163?itemId=15759531163&vendorItemId=93361494959 |
| `ramen-set19` | 참깨세트 인기 봉지라면 4종 19개입 | 25,500원 | 2865 | https://www.coupang.com/vp/products/26812701245?itemId=26812701245&vendorItemId=90957685527 |
| `paldo-jjambbong` | 팔도 바지락 짬뽕 120g, 4개 | 4,400원 | 2467 | https://www.coupang.com/vp/products/29273764331?itemId=29273764331&vendorItemId=96190734819 |
| `yakgwa` | 김영숙명인 우리밀 찹쌀 약과, 1kg, 1개 | 16,200원 | 2353 | https://link.coupang.com/a/jv7nx6ZzWu |

### 💪 건강·영양제 (9건)

| id | 상품명 | 가격 | 리뷰 수 | 상품 URL |
|---|---|---|---|---|
| `kamut-enzyme` | 카무트 골드 카무트효소 30p, 90g, 6개 | 74,000원 | 89592 | https://www.coupang.com/vp/products/29477110891?itemId=29477110891&vendorItemId=86471114943 |
| `alive-man30` | 얼라이브 원스데일리 포맨 멀티비타민, 30정 | 12,510원 | 65412 | https://www.coupang.com/vp/products/21019421422?itemId=21019421422&vendorItemId=84970944855 |
| `alive-man80` | 얼라이브 원스데일리 포 맨 멀티비타민, 80정 | 25,850원 | 63826 | https://www.coupang.com/vp/products/27136780037?itemId=27136780037&vendorItemId=81352051865 |
| `alive-man60` | 얼라이브 원스데일리 포 맨 멀티비타민, 60정 | 17,450원 | 63814 | https://www.coupang.com/vp/products/27689992950?itemId=27689992950&vendorItemId=3000065023 |
| `gnm-q10` | GNM 코엔자임Q10 비타민 미네랄 10종 / 코큐텐, 120정 | 27,460원 | 25981 | https://www.coupang.com/vp/products/28728548132?itemId=28728548132&vendorItemId=70435758436 |
| `lactofit` | 락토핏 다이어트 유산균 60p, 120g | 13,660원 | 24038 | https://www.coupang.com/vp/products/21983529029?itemId=21983529029&vendorItemId=91737207467 |
| `nutrikei-ps` | 뉴트리케이 두뇌엔 포커스 PS 80 포스파티딜세린, 6박스 | 108,000원 | 17066 | https://www.coupang.com/vp/products/26563268314?itemId=26563268314&vendorItemId=93552707557 |
| `nowfoods` | 나우푸드 L-테아닌 200mg 베지 캡슐, 120정 | 22,520원 | 5049 | https://www.coupang.com/vp/products/11431437027?itemId=11431437027&vendorItemId=3272558772 |
| `ilyang-postbio` | 일양약품 장건강 포스트바이오틱스, 150g, 3개 | 28,350원 | 3769 | https://www.coupang.com/vp/products/10305181656?itemId=10305181656&vendorItemId=80008724654 |

### 💄 뷰티·케어 (9건)

| id | 상품명 | 가격 | 리뷰 수 | 상품 URL |
|---|---|---|---|---|
| `drg-snail` | 닥터지 블랙 스네일크림, 50ml | 11,210원 | 87678 | https://www.coupang.com/vp/products/439209653?itemId=439209653&vendorItemId=4086452551 |
| `illiyoon-cream` | 일리윤 히알루론 모이스춰 수분크림, 100ml | 8,190원 | 70391 | https://www.coupang.com/vp/products/2155653933?itemId=2155653933&vendorItemId=70153899684 |
| `handcream` | 카밀 핸드 앤 네일 크림 클래식, 100ml, 3개 | 7,740원 | 53619 | https://link.coupang.com/a/jtG7GJi6Vg |
| `stridex` | 스트라이덱스 센시티브 패드 180g, 55매입 | 9,200원 | 24495 | https://www.coupang.com/vp/products/23743312359?itemId=23743312359&vendorItemId=3608104677 |
| `welajou` | 웰라쥬 리얼 히알루로닉 블루 앰플, 100ml | 17,670원 | 21440 | https://www.coupang.com/vp/products/21287117540?itemId=21287117540&vendorItemId=79107118397 |
| `ahc-set` | AHC 바이탈 골든 콜라겐 유스 토탈 케어 5종 세트 | 34,120원 | 20378 | https://www.coupang.com/vp/products/15181053236?itemId=15181053236&vendorItemId=82402320512 |
| `drg-cica` | 닥터지 레드 블레미쉬 시카 토너 200ml + 로션 150ml 세트 | 22,950원 | 11864 | https://www.coupang.com/vp/products/14579392052?itemId=14579392052&vendorItemId=81821492138 |
| `drg-barrier` | 닥터지 더모이스처 배리어디 인텐스 크림, 100ml | 12,540원 | 6648 | https://www.coupang.com/vp/products/23900602212?itemId=23900602212&vendorItemId=86421470806 |
| `roundlab-ampoule` | 라운드랩 1025 독도 앰플, 45g | 7,500원 | 3781 | https://www.coupang.com/vp/products/3456356314?itemId=3456356314&vendorItemId=71442742522 |

### 🐶 반려동물 (8건)

| id | 상품명 | 가격 | 리뷰 수 | 상품 URL |
|---|---|---|---|---|
| `tspet-chicken` | 탐사 강아지 사료 치킨 레시피, 6kg | 29,990원 | 77190 | https://www.coupang.com/vp/products/217880717?itemId=217880717&vendorItemId=83935569151 |
| `mypetdoctor` | 마이펫닥터 강아지 시그니처 티어스 컨트롤 기능성 사료, 1kg | 17,100원 | 25659 | https://www.coupang.com/vp/products/12475256045?itemId=12475256045&vendorItemId=79744077664 |
| `cesar-adult` | 시저 어덜트 강아지 건식사료, 소, 1kg, 2개 | 14,980원 | 20931 | https://www.coupang.com/vp/products/19790203129?itemId=19790203129&vendorItemId=86892826948 |
| `naturallab` | 네츄럴랩 강아지 케어 유기농 기능성 사료, 2.5kg | 22,770원 | 18939 | https://www.coupang.com/vp/products/24949776072?itemId=24949776072&vendorItemId=76736025871 |
| `labiandog` | 라비앙독 전연령 강아지 S 건식사료, 4.8kg | 35,050원 | 14083 | https://www.coupang.com/vp/products/27126094174?itemId=27126094174&vendorItemId=75475779834 |
| `anf-soft` | ANF 전연령용 독 소프트사료, 연어, 1.2kg | 12,180원 | 5566 | https://www.coupang.com/vp/products/3115798877?itemId=3115798877&vendorItemId=86125826730 |
| `deerlabs` | 디어랩스 강아지 울애기 쌩쌩 프리미엄 스팀 베이크드 수제사료, 1kg, 2개 | 54,600원 | 5322 | https://www.coupang.com/vp/products/28862394356?itemId=28862394356&vendorItemId=95795903562 |
| `tspet-puppy` | 탐사 퍼피 도그푸드, 연어, 2.5kg | 9,490원 | 1591 | https://www.coupang.com/vp/products/20783284607?itemId=20783284607&vendorItemId=87853027818 |

### 🍳 주방·리빙 (11건)

| id | 상품명 | 가격 | 리뷰 수 | 상품 URL |
|---|---|---|---|---|
| `cookncook-pan` | 쿡앤쿡 인덕션 베로나 멀티플렉스 팬, 20cm, 크림아이보리 | 24,900원 | 15749 | https://www.coupang.com/vp/products/5209920602?itemId=5209920602&vendorItemId=72519053638 |
| `comest-pot` | 코멧 키친 세라믹 한손 냄비, 18cm, 베이지 | 14,990원 | 12297 | https://www.coupang.com/vp/products/26050162484?itemId=26050162484&vendorItemId=93031582312 |
| `tefal-onepick` | 테팔 인덕션 원픽냄비팬, 22cm, 양송이베이지 | 29,580원 | 8709 | https://www.coupang.com/vp/products/15002739401?itemId=15002739401&vendorItemId=82225588796 |
| `tspceramic` | 탐사 세라믹 편수 냄비 (인덕션 사용 가능), 18cm, 딥블랙 | 14,070원 | 7644 | https://www.coupang.com/vp/products/16952282300?itemId=16952282300&vendorItemId=84129626381 |
| `potset-yc300` | 냄비세트 인덕션 멀티핸들 5종세트 YC300, 아이보리 | 34,900원 | 3242 | https://www.coupang.com/vp/products/22963103516?itemId=22963103516&vendorItemId=96194689039 |
| `steel-pot3` | 테인리스 솥 3종 세트 | 26,500원 | 3235 | https://www.coupang.com/vp/products/25287156446?itemId=25287156446&vendorItemId=95983954671 |
| `comest-alum` | 코멧 국내생산 편수 노란 양은냄비, 18cm | 8,990원 | 3205 | https://www.coupang.com/vp/products/21713514954?itemId=21713514954&vendorItemId=88762887241 |
| `oyeah-pot2` | OYEAH 알루미늄 합금 세라믹 냄비 2종 세트, 1.5L+2.8L | 26,900원 | 2094 | https://www.coupang.com/vp/products/26260322268?itemId=26260322268&vendorItemId=96389184303 |
| `parseul-set` | 파르셀 올스텐 IH 냄비세트 3종 | 29,800원 | 1432 | https://www.coupang.com/vp/products/23838596983?itemId=23838596983&vendorItemId=90862215471 |
| `tefal-mint` | 테팔 인덕션 티타늄 블라썸 편수냄비, 18cm, 민트 | 31,110원 | 1398 | https://www.coupang.com/vp/products/18664089260?itemId=18664089260&vendorItemId=85798632245 |
| `happycall-set` | 해피콜 풀인덕션 냄비 후라이팬 세트 3종(5P) SAVE | 69,890원 | 146 | https://www.coupang.com/vp/products/25852211313?itemId=25852211313&vendorItemId=92838626358 |

### 가전·디지털 (5건)

| id | 상품명 | 가격 | 리뷰 수 | 상품 URL |
|---|---|---|---|---|
| `klife-20k` | KLIFE 고속충전 대용량 보조배터리 20000mAh PD 22.5W | 18,800원 | 9911 | https://www.coupang.com/vp/products/18657342774?itemId=18657342774&vendorItemId=96184304860 |
| `bova-grip` | 보바 그립 22.5W 고속충전 보조배터리 20000mAh, 블랙 | 44,900원 | 4161 | https://www.coupang.com/vp/products/27646278805?itemId=27646278805&vendorItemId=94608823409 |
| `thousta-30k` | THOUSTA 대용량 보조배터리 고속충전 30000mAh, 블랙 | 19,800원 | 2378 | https://www.coupang.com/vp/products/25720026926?itemId=25720026926&vendorItemId=92284873098 |
| `smatec-dual` | 스마텍 듀얼포트 슬림보조배터리 20000mAh, 화이트 | 13,400원 | 1403 | https://www.coupang.com/vp/products/27501359962?itemId=27501359962&vendorItemId=85850475001 |
| `anker-nano45` | 앤커 나노 파워뱅크 케이블 일체형 45W 보조배터리 10000mAh, 화이트 | 59,900원 | 855 | https://www.coupang.com/vp/products/27096583253?itemId=27096583253&vendorItemId=94064775006 |

### 패션·잡화 (7건)

| id | 상품명 | 가격 | 리뷰 수 | 상품 URL |
|---|---|---|---|---|
| `insole` | 이노벨런스 기능성 아치 쿠션 깔창 | 9,800원 | 7104 | https://www.coupang.com/vp/products/23797483244?itemId=23797483244&vendorItemId=90821456619 |
| `backpack` | 스위스톤 대용량 노트북 백팩 확장형 ST4D18 | 29,800원 | 2366 | https://www.coupang.com/vp/products/29058362309?itemId=29058362309&vendorItemId=91686147684 |
| `balaclava` | 라세르 겨울 방한 기모 바라클라바 | 9,800원 | 2212 | https://www.coupang.com/vp/products/24231896813?itemId=24231896813&vendorItemId=91249474951 |
| `socks` | 양과말 털빠짐없는 무압박 수면양말 4P | 7,900원 | 411 | https://link.coupang.com/a/jtZCk7W5JY |
| `neckwarmer` | 해피블루 남자 넥워머 겨울용 목토시 | 10,970원 | 355 | https://link.coupang.com/a/jv7fBImGQ0 |
| `pouch` | 미니유 프리미엄 여행용 압축파우치 6종 세트 | 22,800원 | 306 | https://www.coupang.com/vp/products/26933297039?itemId=26933297039&vendorItemId=93905721667 |
| `earring` | FISIVER 미니 큐빅 귀걸이, S999 순은침 | 13,900원 | 283 | https://www.coupang.com/vp/products/29122625969?itemId=29122625969&vendorItemId=96046927197 |

