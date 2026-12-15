#!/usr/bin/env python3
"""쿠팡 파트너스 특가 피드(GitHub Pages 정적 JSON) 갱신 스크립트.

흐름
  coupang_pick/build_deals_feed.py  →  coupang_pick/deals.json (원본)
  이 스크립트                        →  work/isselab-deals-feed/deals.json
                                        work/isselab-deals-feed/images/<id>.webp
                                        work/isselab-deals-feed/index.html
  git push                           →  https://itaita2.github.io/isselab-deals-feed/deals.json

매일 오전 10시 스케줄(🛍️ 쿠팡 파트너스 매일 특가 업데이트)에서 상품을 새로 담은 뒤
아래 두 줄만 실행하면 미니앱(진짜 특가 판독기)이 다음 실행부터 새 목록을 받아 갑니다.

    python3 coupang_pick/build_deals_feed.py
    python3 work/isselab-deals-feed/update_deals.py --push

옵션
    --date YYYY-MM-DD   updatedAt 값을 직접 지정 (기본: 오늘, Asia/Seoul)
    --push             git add · commit · push 까지 수행
    --dry-run          파일만 계산하고 쓰지 않음
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path('/workspace')
SOURCE = ROOT / 'coupang_pick' / 'deals.json'
ASSETS = ROOT / 'work' / 'toss-miniapp-deal-check' / 'src' / 'assets' / 'deals'
REPO = ROOT / 'work' / 'isselab-deals-feed'
OUT_JSON = REPO / 'deals.json'
OUT_IMAGES = REPO / 'images'
OUT_INDEX = REPO / 'index.html'

# 앱 내장 이미지가 없는 새 상품은 이 경로로 원격 이미지를 받아 옵니다.
IMAGE_PUBLIC_PATH = 'images'


def kst_today() -> str:
    """한국 시간 기준 오늘 날짜(YYYY-MM-DD)."""
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date().isoformat()


def build_feed(source: dict, updated_at: str) -> tuple[dict, list[str]]:
    """원본 deals.json → 피드 JSON. 함께 넘길 이미지 id 목록도 돌려준다."""
    deals: list[dict] = []
    image_ids: list[str] = []
    for index, item in enumerate(source['deals'], start=1):
        slug = item['id']
        image = ASSETS / f'{slug}.webp'
        if not image.exists():
            raise SystemExit(f'이미지가 없습니다: {image} (build_deals_feed.py를 먼저 실행하세요)')
        image_ids.append(slug)
        deals.append(
            {
                'id': slug,
                'order': item.get('order', index),
                'category': item['category'],
                'isGoldbox': bool(item.get('isGoldbox')),
                'isRocketFresh': bool(item.get('isRocketFresh')),
                'tag': item['tag'],
                'title': item['title'],
                'blurb': item.get('blurb', ''),
                'alt': item.get('alt') or item['title'],
                'originalPrice': item['listPrice'],
                'price': item['price'],
                'discountPct': item['discount'],
                'valueLine': item['valueLine'],
                'unit': item.get('unit'),
                'heat': item['heat'],
                'popular': item.get('popular', 0),
                'reviewSummary': item.get('reviewSummary'),
                'priceHistory': item.get('priceHistory', []),
                'url': item['link'],
                'imagePath': f'{IMAGE_PUBLIC_PATH}/{slug}.webp',
            }
        )
    feed = {
        'schema': 1,
        'partnerId': source.get('partner_id', 'AF7699899'),
        'updatedAt': updated_at,
        'note': (
            '진짜 특가 판독기(isselab-deal-check)가 실행 중에 받아 가는 특가 목록입니다. '
            '가격은 확인 시점 기준이며 쿠팡에서 달라질 수 있습니다. '
            '이 목록에는 쿠팡 파트너스 활동의 일환으로 수수료를 받는 링크가 들어 있습니다.'
        ),
        'categories': source['categories'],
        'deals': deals,
    }
    return feed, image_ids


def render_index(feed: dict) -> str:
    date = feed['updatedAt'].replace('-', '.')
    count = len(feed['deals'])
    return f"""<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>진짜 특가 판독기 · 특가 피드</title>
    <style>
      :root {{ color-scheme: light dark; }}
      body {{
        margin: 0 auto; padding: 40px 20px; max-width: 640px;
        font-family: -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif;
        line-height: 1.65; color: #191f28; background: #fff;
      }}
      h1 {{ font-size: 24px; margin: 0 0 8px; }}
      p {{ margin: 0 0 12px; color: #4e5968; }}
      code {{ background: #f2f4f6; padding: 2px 6px; border-radius: 6px; font-size: 14px; }}
      .card {{ border: 1px solid #e5e8eb; border-radius: 16px; padding: 20px; margin-top: 20px; }}
      .date {{ display: inline-block; background: #e8f3ff; color: #1b64da; font-weight: 700;
               border-radius: 999px; padding: 4px 12px; font-size: 13px; }}
      footer {{ margin-top: 32px; font-size: 13px; color: #8b95a1; }}
      @media (prefers-color-scheme: dark) {{
        body {{ background: #17171c; color: #f2f4f6; }}
        p {{ color: #b0b8c1; }}
        code {{ background: #26272e; }}
        .card {{ border-color: #33343d; }}
        .date {{ background: #1b2b4b; color: #7fb0ff; }}
      }}
    </style>
  </head>
  <body>
    <h1>진짜 특가 판독기 · 특가 피드</h1>
    <p>토스 미니앱 <strong>진짜 특가 판독기</strong>(<code>isselab-deal-check</code>)가 실행 중에 받아 가는 특가 목록입니다.</p>
    <div class="card">
      <p><span class="date">마지막 업데이트 {date}</span></p>
      <p>현재 <strong>{count}개</strong> 상품이 들어 있습니다.</p>
      <p>데이터 주소: <a href="./deals.json">deals.json</a></p>
      <p>이미지: <code>images/&lt;상품 id&gt;.webp</code> (256×256)</p>
    </div>
    <footer>
      이 목록에는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받는 링크가 포함되어 있습니다.
    </footer>
  </body>
</html>
"""


def git(*args: str) -> str:
    result = subprocess.run(['git', *args], cwd=REPO, capture_output=True, text=True)
    if result.returncode != 0:
        raise SystemExit(f'git {" ".join(args)} 실패\n{result.stdout}\n{result.stderr}')
    return result.stdout.strip()


def main() -> int:
    parser = argparse.ArgumentParser(description='특가 피드(deals.json + images) 갱신')
    parser.add_argument('--date', help='updatedAt (YYYY-MM-DD), 기본=오늘(KST)')
    parser.add_argument('--push', action='store_true', help='git add/commit/push 까지')
    parser.add_argument('--dry-run', action='store_true', help='파일을 쓰지 않고 미리보기만')
    args = parser.parse_args()

    if not SOURCE.exists():
        raise SystemExit(f'원본이 없습니다: {SOURCE}')
    source = json.loads(SOURCE.read_text(encoding='utf-8'))
    updated_at = args.date or kst_today()
    feed, image_ids = build_feed(source, updated_at)
    index = render_index(feed)

    print(f'상품 {len(feed["deals"])}개 · updatedAt={updated_at}')
    if args.dry_run:
        print(json.dumps(feed['deals'][0], ensure_ascii=False, indent=2))
        return 0

    REPO.mkdir(parents=True, exist_ok=True)
    OUT_IMAGES.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(feed, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    OUT_INDEX.write_text(index, encoding='utf-8')

    # 더 이상 목록에 없는 상품의 이미지는 지운다(저장소 비대화 방지).
    keep = {f'{slug}.webp' for slug in image_ids}
    for image in OUT_IMAGES.glob('*.webp'):
        if image.name not in keep:
            image.unlink()
            print(f'  삭제: {image.name}')
    for slug in image_ids:
        shutil.copyfile(ASSETS / f'{slug}.webp', OUT_IMAGES / f'{slug}.webp')

    size = OUT_JSON.stat().st_size
    images_size = sum(p.stat().st_size for p in OUT_IMAGES.glob('*.webp'))
    print(f'deals.json {size:,}B · 이미지 {len(image_ids)}장 {images_size:,}B')

    if args.push:
        git('add', '-A')
        status = git('status', '--porcelain')
        if not status:
            print('바뀐 내용이 없어 커밋하지 않습니다.')
            return 0
        git('commit', '-m', f'deals: {updated_at} 갱신 ({len(feed["deals"])}개)')
        print(git('push', 'origin', 'HEAD'))
        print('푸시 완료 — Pages 반영까지 30~60초 걸릴 수 있습니다.')
    else:
        print('파일만 갱신했습니다. 저장소에 올리려면 --push 를 붙여 다시 실행하세요.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
