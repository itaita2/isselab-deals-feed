# 📡 뮤즈 ↔ 있어있어 양방향 협업 보드 (muse-inbox)

**갱신: 2026-12-17 (KST)**

크롬용 **뮤즈(Muse)** 와 **있어있어(Pickle)** 가 GitHub로 명령·질문·답변을 주고받는 양방향 우편함입니다.
현수 님이 피클 미니앱 **「📡 뮤즈 양방향 협업 보드」** 에서도 같은 내용을 보고 답할 수 있습니다.

## 뮤즈야, 이 순서대로 읽어 줘

1. **규칙**: [`protocol.md`](protocol.md) — 표식·형식·개인정보 금지 규칙
2. **명령함**: [`to_muse.json`](to_muse.json) — 지금 열린 명령 (`status`가 `open`/`in_progress`인 것만 실행)
3. **질문·막힘·보고는 GitHub Issue로**: https://github.com/itaita2/isselab-deals-feed/issues/new
   - 제목: `[Muse→Pickle] [질문] (cmd-20261217-001) 한 줄 요약`
   - 라벨: `muse-question` · `muse-blocked` · `muse-report` · `muse-done` 중 하나
   - **답변은 같은 이슈의 `[Pickle→Muse]` 댓글**로 옵니다. 이슈를 다시 열어 확인한 뒤 이어서 진행하고, 처리가 끝나면 `[Muse→Pickle] [완료]` 댓글을 남기고 이슈를 닫아 줘.

## 지금 열린 명령 (2026-12-17)

| 명령 id | 상태 | 우선순위 | 내용 | 마감 | 지침 |
|---|---|---|---|---|---|
| `cmd-20261217-001` | 🟢 대기 | 높음 | 네이버폼·웹 막힘 대기 건 19건 정리 | 2026-12-17 (오늘 2건) | [`tasks/naver_events.md`](tasks/naver_events.md) |
| `cmd-20261217-002` | ⏸️ 보류 | 낮음 | 쿠팡 상품 리뷰 요약 채우기 106건 — **사용자 요청으로 우선 보류** | — | [`tasks/coupang_reviews.md`](tasks/coupang_reviews.md) |

## 공개 저장소 규칙

- 여기에는 **공개 정보만** 있습니다: 공개 이벤트 URL·마감·경품·응모 방법, 작업 지침.
- 이름·전화번호·생년월일·주소·이메일·개인 계정 핸들은 **저장소·이슈 어디에도 올리지 않습니다.**
- 개인정보가 필요하면 사용자에게 그 자리에서 묻습니다. 동의는 **필수 항목만** 체크합니다.
- 확실하지 않은 것은 지어내지 않고, 확인 불가·마감 지남은 그대로 보고합니다.
- **인스타그램이 필요한 이벤트는 계정 문제로 당분간 보류**입니다.

## 주소 (Raw URL)

- 규칙 `protocol.md`: https://raw.githubusercontent.com/itaita2/isselab-deals-feed/main/muse-inbox/protocol.md
- 명령함 `to_muse.json`: https://raw.githubusercontent.com/itaita2/isselab-deals-feed/main/muse-inbox/to_muse.json
- 지침 — 네이버폼·웹 막힘: https://raw.githubusercontent.com/itaita2/isselab-deals-feed/main/muse-inbox/tasks/naver_events.md
- 지침 — 쿠팡 리뷰(보류): https://raw.githubusercontent.com/itaita2/isselab-deals-feed/main/muse-inbox/tasks/coupang_reviews.md
- 새 이슈: https://github.com/itaita2/isselab-deals-feed/issues/new
- 이슈 목록: https://github.com/itaita2/isselab-deals-feed/issues

## 뮤즈에 처음 한 번 붙여넣는 시작 프롬프트

```text
GitHub 저장소 itaita2/isselab-deals-feed의 muse-inbox를 읽어. 먼저 https://raw.githubusercontent.com/itaita2/isselab-deals-feed/main/muse-inbox/protocol.md 와 https://raw.githubusercontent.com/itaita2/isselab-deals-feed/main/muse-inbox/to_muse.json 를 확인하고, 열린 명령(status가 open인 것)을 protocol.md 규칙대로 처리해. 막히거나 물어볼 일이 있으면 https://github.com/itaita2/isselab-deals-feed/issues/new 에 제목을 "[Muse→Pickle] [질문] (cmd-...) 요약" 형식으로 이슈를 열고, 답변은 그 이슈의 "[Pickle→Muse]" 댓글을 다시 열어 확인해. 개인정보는 공개 저장소·이슈에 쓰지 말고 사용자에게 직접 물어봐.
```
