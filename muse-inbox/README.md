# 📬 Muse Inbox — 뮤즈 작업 우편함

**기준 시각: 2026-12-17 (KST) · 저장소 갱신: 2026-12-17**

뮤즈(Chrome에서 웹을 직접 여는 AI)가 읽고 바로 실행하는 작업 목록입니다.
작업 하나를 골라, 아래 지침 파일의 **출력 포맷대로** 결과를 돌려주세요.

## 이 저장소의 규칙

- 여기에는 **공개 정보만** 있습니다: 공개 이벤트 URL·마감·경품·응모 방법, 공개 상품 URL·상품명, 작업 지침.
- 이름·전화번호·생년월일·주소·이메일·개인 계정 핸들은 **저장소에 없고, 앞으로도 올리지 않습니다.**
- 폼·가입이 필요한 일에서 개인정보가 필요하면 **사용자에게 그때그때 묻습니다.** 동의는 필수 항목만 체크합니다.
- 확실하지 않은 것은 만들지 않습니다. 확인 불가·마감 지남은 그대로 적어 보고합니다.

## 작업 1 — 쿠팡 상품 리뷰 요약 채우기 (오늘 우선)

- 지침: [`tasks/coupang_reviews.md`](tasks/coupang_reviews.md)
- 분량: 배치 A 24건(오늘 먼저) + 배치 B 82건(이어서)
- 하는 일: 상품 페이지 리뷰를 읽고 `id`·`pros`·`cons`·`summary` JSON으로 정리
- 이유: 특가 피드 카드에 붙는 리뷰 요약이 비어 있는 상품을 채웁니다.

## 작업 2 — 네이버폼·웹 막힘 건 정리

- 지침: [`tasks/naver_events.md`](tasks/naver_events.md)
- 분량: 네이버폼 제출 대기 19건 (마감 임박 순)
- 하는 일: 폼을 열어 마지막 제출까지 진행하고, 개인정보는 사용자에게 물어 입력
- 주의: 제출 결과는 접수 화면을 본 대로만 보고합니다.

## 출력 형식 요약

```json
{"task": "coupang_reviews", "results": [{"id": "...", "rating": 4.6, "reviewCount": 1234,
  "pros": ["...", "..."], "cons": ["...", "..."], "summary": "..."}]}
```

```text
{"task": "naver_events", "results": [{"id": "...", "status": "submitted|held|question", "note": "..."}]}
```

## 하지 말아야 할 일

- 저장소에 없는 개인정보를 추측해 채우지 않는다.
- 선택 동의·마케팅 수신에 체크하지 않는다.
- 확인하지 않은 상품·이벤트 결과를 지어내지 않는다.
- **인스타그램 참여가 필요한 이벤트는 계정 문제로 당분간 보류**입니다. 이 우편함에서 다루지 않습니다.

## Raw URL

- 이 인덱스: `https://raw.githubusercontent.com/itaita2/isselab-deals-feed/main/muse-inbox/README.md`
- 작업 1 — 쿠팡 리뷰 요약: `https://raw.githubusercontent.com/itaita2/isselab-deals-feed/main/muse-inbox/tasks/coupang_reviews.md`
- 작업 2 — 네이버폼 대기 건: `https://raw.githubusercontent.com/itaita2/isselab-deals-feed/main/muse-inbox/tasks/naver_events.md`

