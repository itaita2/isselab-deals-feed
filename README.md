# isselab-deals-feed

진짜 특가 판독기(토스 미니앱 `isselab-deal-check`)가 **실행 중에 받아 가는 특가 목록**입니다.
GitHub Pages로 정적 파일만 올려 두고, 앱은 화면을 먼저 그린 뒤 백그라운드에서 이 파일을 확인해 최신 목록으로 바꿉니다.

- 특가 JSON: <https://itaita2.github.io/isselab-deals-feed/deals.json>
- 상품 이미지: `images/<상품 id>.webp` (256×256 WebP)
- 출처: 쿠팡 파트너스 `AF7699899` 상품 탐색 결과. 가격은 확인 시점 기준이며 쿠팡에서 달라질 수 있습니다.
- 이 목록의 링크에는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받는 링크가 포함되어 있습니다.

## 고치는 방법

앱과 같은 저장소(작업 공간)에서 두 줄만 실행합니다.

```bash
python3 coupang_pick/build_deals_feed.py      # 상품 목록·번들 이미지 갱신(deals.ts 포함)
python3 work/isselab-deals-feed/update_deals.py --push   # 이 저장소의 deals.json·images·index.html 갱신 후 푸시
```

- `--date YYYY-MM-DD` 로 `updatedAt`을 직접 지정할 수 있습니다(기본: 오늘, KST).
- `--dry-run` 은 파일을 쓰지 않고 첫 상품만 미리 보여 줍니다.
- 푸시 후 GitHub Pages 반영까지 보통 30~60초 걸립니다.

## deals.json 형식

```json
{
  "schema": 1,
  "partnerId": "AF7699899",
  "updatedAt": "2026-12-15",
  "categories": [{ "id": "food", "label": "식품·음료" }],
  "deals": [
    {
      "id": "tissue",
      "order": 1,
      "category": "life",
      "tag": "생활필수",
      "title": "코멧 순백 3겹 라벤더 바닐라 롤화장지, 30m, 30롤",
      "blurb": "한 달은 넉넉한 30롤 구성",
      "alt": "코멧 순백 3겹 라벤더 바닐라 롤화장지 30롤",
      "originalPrice": 19900,
      "price": 10890,
      "discountPct": 45,
      "valueLine": "1롤당 363원",
      "unit": { "total": 30, "basis": 1, "label": "1롤" },
      "heat": "좋은 값",
      "popular": 98000,
      "url": "https://link.coupang.com/a/...",
      "imagePath": "images/tissue.webp"
    }
  ]
}
```

- `url` 은 `https://link.coupang.com/...` 형식만 앱이 받아들입니다(다른 주소는 그 상품을 건너뜁니다).
- 앱에 이미 들어 있는 상품(`id`가 같음)은 번들 이미지를 그대로 쓰고, 새 상품만 `imagePath`를 원격에서 불러옵니다.
- `discountPct`는 참고값입니다. **앱은 `price`·`originalPrice`로 할인율을, `unit`으로 단가 문구(`1롤당 363원`)를 직접 다시 계산**합니다.
- 앱은 응답이 4초 안에 오지 않거나 형식이 어긋나거나 상품이 10개 미만이면 내장 목록으로 그대로 동작합니다.
