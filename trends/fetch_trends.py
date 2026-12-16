#!/usr/bin/env python3
"""실시간 급상승 TOP 10 — 무료 자동 수집 파이프라인.

수집 소스 (전부 무료·키 불필요)
  1) Google Trends 한국 실시간 RSS   https://trends.google.com/trending/rss?geo=KR
     · 실시간 급상승 키워드 / 검색량(ht:approx_traffic) / 관련 뉴스(ht:news_item)
  2) 네이버 자동완성                  https://ac.search.naver.com/nx/ac
     · 키워드별 연관 검색어
  3) Google Suggest                   https://suggestqueries.google.com/complete/search
     · 연관 주제 보조 추출 (RSS 뉴스 헤드라인 키워드와 함께 related_topics 구성)
  4) Google News RSS (키워드별)       https://news.google.com/rss/search
     · 최근 기사 수(상한 100) + 최신 기사 헤드라인·언론사·발행시각·링크
     · 503 등으로 막히면 Bing News RSS 로 자동 대체 (같은 필드, provider 표기)

산출물
  trends/trends.json                      앱이 읽는 원격 피드 (realtime / daily / source_status)
  trends/history/YYYY-MM-DD.json          그날의 실행 기록 (daily 누적 계산용, 날짜가 바뀌면 새로 시작)

실행
  python3 trends/fetch_trends.py                # 파일만 갱신
  python3 trends/fetch_trends.py --push         # 커밋·푸시까지 (로컬 실행용)
  python3 trends/fetch_trends.py --dry-run      # 계산만, 파일 안 씀

GitHub Actions(.github/workflows/update-trends.yml)가 매시간 :05 에 이 스크립트를 실행하고
trends/ 폴더만 커밋·푸시합니다. 외부 유료 API 0원.
"""
from __future__ import annotations

import argparse
import datetime as dt
import email.utils
import json
import math
import pathlib
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from typing import Any

KST = dt.timezone(dt.timedelta(hours=9))
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
)
HT_NS = {"ht": "https://trends.google.com/trending/rss"}

TRENDS_RSS = "https://trends.google.com/trending/rss?geo=KR"
NAVER_AC = "https://ac.search.naver.com/nx/ac"
GOOGLE_SUGGEST = "https://suggestqueries.google.com/complete/search"
GOOGLE_NEWS = "https://news.google.com/rss/search"
BING_NEWS = "https://www.bing.com/news/search"

TOP_N = 10
NEWS_CAP = 100          # 기사 수 상한
NEWS_WINDOW_DAYS = 7    # '최근 기사'로 인정하는 기간
ARTICLES_SHOWN = 5      # 카드·상세에 담는 최신 기사 수
RUNS_KEEP = 48          # 하루치 실행 기록 보관 상한 (매시간 실행 → 24회)

# 요약 문장에서 걸러 낼 흔한 조각들
STOPWORDS = {
    "오늘", "내일", "지난", "관련", "대한", "위해", "통해", "대해", "이번", "모두", "단독",
    "속보", "영상", "포토", "종합", "인터뷰", "기자", "뉴스", "사진", "현장", "라인", "업데이트",
    "만에", "우리", "어떻게", "다시", "모두", "정도", "때문", "이후", "당시", "가운데",
    "the", "and", "for", "with", "vs", "of", "in", "to", "on", "as", "is", "at", "be", "by", "it", "or", "an", "a",
}
# 헤드라인에서 주제어로 쓰기 어려운 어미·조사 덩어리
BAD_ENDINGS = ("했다", "합니다", "입니다", "으로", "에서", "부터", "까지", "라며", "이라고", "라고", "보다", "처럼")


# --------------------------------------------------------------------------- http
def http_get(url: str, timeout: int = 25, tries: int = 2) -> tuple[int, bytes]:
    """(status, body). 네트워크 오류는 tries 만큼 재시도하고 status 0 으로 돌려준다."""
    last_status = 0
    for attempt in range(tries):
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": UA,
                "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
                "Accept": "application/rss+xml,application/xml,application/json,text/html;q=0.8",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as res:
                return res.status, res.read()
        except urllib.error.HTTPError as exc:  # 4xx/5xx 도 본문이 있으면 쓴다
            last_status = exc.code
            try:
                return exc.code, exc.read()
            except Exception:  # noqa: BLE001
                pass
        except Exception:  # noqa: BLE001  (타임아웃·DNS·연결 끊김)
            last_status = last_status or 0
        if attempt + 1 < tries:
            time.sleep(1.5 * (attempt + 1))
    return last_status, b""


def parse_rss(body: bytes) -> ET.Element | None:
    try:
        return ET.fromstring(body)
    except ET.ParseError:
        return None


def parse_date(text: str | None) -> dt.datetime | None:
    if not text:
        return None
    try:
        parsed = email.utils.parsedate_to_datetime(text.strip())
    except (TypeError, ValueError):
        return None
    if parsed is None:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=dt.timezone.utc)
    return parsed.astimezone(KST)


def iso(moment: dt.datetime) -> str:
    return moment.astimezone(KST).replace(microsecond=0).isoformat()


# --------------------------------------------------------------------------- 1) Google Trends RSS
def fetch_trends_rss() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    status, body = http_get(TRENDS_RSS)
    status_doc = {"ok": False, "http": status, "items": 0, "url": TRENDS_RSS}
    root = parse_rss(body) if status == 200 else None
    if root is None:
        return [], status_doc

    items: list[dict[str, Any]] = []
    for node in root.findall("./channel/item")[:TOP_N]:
        title = (node.findtext("title") or "").strip()
        if not title:
            continue
        traffic_text = (node.findtext("ht:approx_traffic", namespaces=HT_NS) or "").strip()
        news = []
        for ni in node.findall("ht:news_item", HT_NS):
            headline = (ni.findtext("ht:news_item_title", namespaces=HT_NS) or "").strip()
            link = (ni.findtext("ht:news_item_url", namespaces=HT_NS) or "").strip()
            source = (ni.findtext("ht:news_item_source", namespaces=HT_NS) or "").strip()
            if headline and link:
                news.append({"title": headline, "url": link, "source": source})
        items.append(
            {
                "keyword": title,
                "traffic": traffic_text,
                "traffic_num": traffic_number(traffic_text),
                "pub_at": iso(parse_date(node.findtext("pubDate")) or dt.datetime.now(KST)),
                "rss_news": news,
            }
        )
    status_doc.update(ok=bool(items), items=len(items))
    return items, status_doc


def traffic_number(text: str) -> int:
    digits = re.sub(r"[^0-9]", "", text or "")
    return int(digits) if digits else 0


# --------------------------------------------------------------------------- 2) 네이버 자동완성
def fetch_naver_suggest(keyword: str) -> list[str]:
    query = urllib.parse.urlencode(
        {"q": keyword, "st": 100, "r_format": "json", "r_enc": "UTF-8", "r_unicode": 0, "t_koreng": 1}
    )
    status, body = http_get(f"{NAVER_AC}?{query}", timeout=15)
    if status != 200:
        return []
    try:
        payload = json.loads(body.decode("utf-8", "replace"))
        rows = payload.get("items", [[]])[0]
    except (ValueError, IndexError, AttributeError):
        return []
    out: list[str] = []
    for row in rows:
        label = row[0] if isinstance(row, list) and row else None
        if isinstance(label, str):
            label = label.strip()
            if label and label != keyword and label not in out:
                out.append(label)
    return out[:8]


# --------------------------------------------------------------------------- 3) Google Suggest
def fetch_google_suggest(keyword: str) -> list[str]:
    query = urllib.parse.urlencode({"client": "firefox", "hl": "ko", "gl": "kr", "q": keyword})
    status, body = http_get(f"{GOOGLE_SUGGEST}?{query}", timeout=15)
    if status != 200:
        return []
    try:
        payload = json.loads(body.decode("utf-8", "replace"))
        rows = payload[1]
    except (ValueError, IndexError, TypeError):
        return []
    out: list[str] = []
    for label in rows:
        if isinstance(label, str):
            label = label.strip()
            if label and label != keyword and label not in out:
                out.append(label)
    return out[:6]


def news_topic_words(titles: list[str], keyword: str) -> list[str]:
    """RSS 뉴스 헤드라인에서 두 번 이상 나온 낱말 = 그 키워드의 맥락 토픽."""
    keyword_tokens = set(re.split(r"\s+", keyword.lower()))
    counts: dict[str, int] = {}
    display: dict[str, str] = {}
    for title in titles:
        for token in re.split(r"[^0-9A-Za-z가-힣]+", title):
            word = token.strip()
            if len(word) < 2 or word.lower() in STOPWORDS or word.lower() in keyword_tokens:
                continue
            if word.isdigit() or word.endswith(BAD_ENDINGS):
                continue
            if word in keyword:
                continue
            counts[word] = counts.get(word, 0) + 1
            display.setdefault(word, word)
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], -len(kv[0])))
    return [display[w] for w, n in ranked if n >= 2][:4]


# --------------------------------------------------------------------------- 4) 뉴스 RSS (Google → Bing)
def real_link(url: str) -> str:
    """Bing News 는 자사 리다이렉트 주소를 주므로 안쪽 원문 주소를 꺼낸다."""
    if "bing.com/news/apiclick.aspx" not in url:
        return url
    query = urllib.parse.urlparse(url).query
    target = urllib.parse.parse_qs(query).get("url", [""])[0]
    return target or url


def parse_news_items(root: ET.Element, provider: str, limit: int) -> list[dict[str, Any]]:
    out = []
    for node in root.findall("./channel/item"):
        title = (node.findtext("title") or "").strip()
        link = real_link((node.findtext("link") or "").strip())
        if not title or not link:
            continue
        source = ""
        for child in node:
            tag = child.tag.split("}")[-1].lower()
            if tag == "source" and (child.text or "").strip():
                source = (child.text or "").strip()
                break
        if not source:
            match = re.search(r"\s-\s([^-]+)$", title)
            source = match.group(1).strip() if match else ""
        clean_title = re.sub(r"\s-\s[^-]+$", "", title).strip() if source else title
        published = parse_date(node.findtext("pubDate"))
        if published is not None and published < dt.datetime.now(KST) - dt.timedelta(days=NEWS_WINDOW_DAYS):
            continue  # 오래된 기사는 '최근 기사'로 세지 않는다
        out.append(
            {
                "title": clean_title,
                "source": source,
                "url": link,
                "published_at": iso(published) if published else "",
                "published_ts": published.timestamp() if published else 0.0,
                "provider": provider,
            }
        )
        if len(out) >= limit:
            break
    return out


def fetch_news_google(keyword: str) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    query = urllib.parse.urlencode({"q": keyword, "hl": "ko", "gl": "KR", "ceid": "KR:ko"})
    status, body = http_get(f"{GOOGLE_NEWS}?{query}", timeout=20)
    root = parse_rss(body) if status == 200 else None
    if root is None:
        return [], {"ok": False, "http": status}
    items = parse_news_items(root, "google_news", NEWS_CAP)
    return items, {"ok": bool(items), "http": status, "items": len(items)}


def fetch_news_bing(keyword: str) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    query = urllib.parse.urlencode(
        {"q": keyword, "format": "RSS", "setlang": "ko", "cc": "KR", "qft": 'sortbydate="1"'}
    )
    status, body = http_get(f"{BING_NEWS}?{query}", timeout=20)
    root = parse_rss(body) if status == 200 else None
    if root is None:
        return [], {"ok": False, "http": status}
    items = parse_news_items(root, "bing_news", NEWS_CAP)
    return items, {"ok": bool(items), "http": status, "items": len(items)}


def fetch_news(keyword: str, status: dict[str, Any]) -> list[dict[str, Any]]:
    """Google News 우선, 실패하면 Bing News. 어느 쪽이 답했는지 status 에 남긴다."""
    items, g_status = fetch_news_google(keyword)
    status.setdefault("google_news_rss", {"ok": 0, "total": 0, "http": g_status.get("http")})
    status["google_news_rss"]["http"] = g_status.get("http")
    if items:
        status["google_news_rss"]["ok"] += 1
        status["google_news_rss"]["total"] += len(items)
        status["news_provider_last"] = "google_news"
        return items

    items, b_status = fetch_news_bing(keyword)
    status.setdefault("bing_news_rss", {"ok": 0, "total": 0, "http": b_status.get("http")})
    status["bing_news_rss"]["http"] = b_status.get("http")
    if items:
        status["bing_news_rss"]["ok"] += 1
        status["bing_news_rss"]["total"] += len(items)
        status["news_provider_last"] = "bing_news"
        return items
    return []


def provider_label(items: list[dict[str, Any]]) -> str:
    providers = {item.get("provider") for item in items if item.get("provider")}
    if providers == {"google_news"}:
        return "Google News"
    if providers == {"bing_news"}:
        return "Bing News"
    if providers:
        return "Google News·Bing News"
    return ""


# --------------------------------------------------------------------------- 점수·요약
def heat_score(rank: int, traffic: int, news_count: int, max_traffic: int, max_news: int) -> int:
    """0~100 화력 온도. 검색량 45% + 기사량 35% + 순위 20% (로그 스케일)."""
    traffic_part = math.log1p(traffic) / math.log1p(max_traffic) if max_traffic > 0 else 0.0
    news_part = math.log1p(min(news_count, NEWS_CAP)) / math.log1p(max(max_news, 1))
    rank_part = max(0.0, (TOP_N + 1 - rank) / TOP_N)
    score = 40 * traffic_part + 30 * news_part + 30 * rank_part
    return max(3, min(100, round(score)))


def short_headline(title: str, limit: int = 44) -> str:
    text = re.sub(r"\s+", " ", title).strip()
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


def make_summary(articles: list[dict[str, Any]], news_count: int, traffic_text: str) -> str:
    """3초 한 줄 요약. 확인된 사실(헤드라인·건수·언론사)만으로 만든다."""
    if not articles:
        tail = f"검색량 {traffic_text}" if traffic_text else "검색량 급증"
        return f"아직 잡힌 기사가 없어요. {tail}으로 TOP 10에 올랐어요."
    top = articles[0]
    head = short_headline(top["title"])
    source = top.get("source") or "주요 언론"
    others = news_count - 1
    if others >= 1:
        return f'"{head}" — {source} 등 {news_count}건이 함께 보도됐어요.'
    return f'"{head}" — {source} 보도로 순위에 올랐어요.'


# --------------------------------------------------------------------------- 일일 누적
def load_history(date_key: str, history_dir: pathlib.Path) -> dict[str, Any]:
    path = history_dir / f"{date_key}.json"
    if not path.exists():
        return {"date": date_key, "runs": []}
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        return {"date": date_key, "runs": []}
    if not isinstance(doc.get("runs"), list):
        doc["runs"] = []
    return doc


def build_daily(history: dict[str, Any], realtime: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """그날 실행 기록 전체를 키워드별로 합산해 '오늘 총합 TOP 10'을 만든다."""
    agg: dict[str, dict[str, Any]] = {}
    for run in history["runs"]:
        for item in run.get("items", []):
            key = item.get("keyword")
            if not key:
                continue
            row = agg.setdefault(
                key,
                {
                    "keyword": key,
                    "appearances": 0,
                    "total_heat": 0.0,
                    "peak_heat": 0,
                    "best_rank": item.get("rank", TOP_N),
                    "last_heat": 0,
                    "last_news_count": 0,
                    "first_seen": item.get("at", ""),
                    "last_seen": item.get("at", ""),
                    "traffic": item.get("traffic", ""),
                    "related_naver": [],
                    "related_topics": [],
                    "summary": "",
                },
            )
            row["appearances"] += 1
            row["total_heat"] += float(item.get("heat_score", 0))
            row["peak_heat"] = max(row["peak_heat"], int(item.get("heat_score", 0)))
            row["best_rank"] = min(row["best_rank"], int(item.get("rank", TOP_N)))
            row["last_seen"] = item.get("at", row["last_seen"])
            row["last_heat"] = int(item.get("heat_score", 0))
            row["last_news_count"] = int(item.get("news_count", 0))
            row["traffic"] = item.get("traffic", row["traffic"]) or row["traffic"]

    # 최신 실행의 요약·연관어로 채운다
    live = {item["keyword"]: item for item in realtime}
    for key, row in agg.items():
        current = live.get(key)
        if current:
            row["summary"] = current.get("summary", "")
            row["related_naver"] = current.get("related_naver", [])
            row["related_topics"] = [t["label"] for t in current.get("related_topics", [])]
            row["news_count"] = current.get("news_count", row["last_news_count"])
        else:
            row["news_count"] = row["last_news_count"]

    rows = sorted(agg.values(), key=lambda r: (-r["total_heat"], r["best_rank"]))
    top_total = rows[0]["total_heat"] if rows else 0.0
    daily: list[dict[str, Any]] = []
    for index, row in enumerate(rows[:TOP_N], start=1):
        score = round(row["total_heat"] / top_total * 100) if top_total > 0 else 0
        daily.append(
            {
                "rank": index,
                "keyword": row["keyword"],
                "heat_score": max(3, min(100, score)),
                "peak_heat": row["peak_heat"],
                "appearances": row["appearances"],
                "best_rank": row["best_rank"],
                "total_heat": round(row["total_heat"], 1),
                "news_count": int(row.get("news_count", 0)),
                "traffic": row.get("traffic", ""),
                "summary": row.get("summary", ""),
                "related_naver": row.get("related_naver", [])[:3],
                "related_topics": row.get("related_topics", [])[:3],
                "first_seen": row.get("first_seen", ""),
                "last_seen": row.get("last_seen", ""),
                "in_realtime": row["keyword"] in live,
            }
        )
    return daily


# --------------------------------------------------------------------------- 메인
def load_yesterday_top(history_dir: pathlib.Path, date_key: str) -> dict[str, Any] | None:
    """어제 마지막 기록의 1위 — '어제 vs 오늘 1위' 비교 카드에 쓴다. 기록이 없으면 None."""
    try:
        yesterday = dt.date.fromisoformat(date_key) - dt.timedelta(days=1)
    except ValueError:
        return None
    doc = load_history(yesterday.isoformat(), history_dir)
    for run in reversed(doc.get("runs", [])):
        for item in run.get("items", []):
            if item.get("rank") == 1 and item.get("keyword"):
                return {
                    "date": yesterday.isoformat(),
                    "keyword": item["keyword"],
                    "news_count": int(item.get("news_count", 0) or 0),
                    "at": run.get("at", ""),
                }
    return None


def rank_change(current_rank: int, previous_rank: int | None) -> str:
    if previous_rank is None:
        return "NEW"
    delta = previous_rank - current_rank
    if delta > 0:
        return f"▲{delta}"
    if delta < 0:
        return f"▼{abs(delta)}"
    return "-"


def build(repo_root: pathlib.Path) -> tuple[dict[str, Any], dict[str, Any]]:
    now = dt.datetime.now(KST)
    date_key = now.strftime("%Y-%m-%d")
    out_dir = repo_root / "trends"
    history_dir = out_dir / "history"
    previous = {}
    prev_path = out_dir / "trends.json"
    if prev_path.exists():
        try:
            prev_doc = json.loads(prev_path.read_text(encoding="utf-8"))
            previous = {item["keyword"]: item["rank"] for item in prev_doc.get("realtime", [])}
        except (ValueError, OSError, KeyError):
            previous = {}

    items, trends_status = fetch_trends_rss()
    if not items:
        raise SystemExit("Google Trends RSS 에서 키워드를 받지 못했습니다 — 이번 실행은 건너뜁니다.")

    src_status: dict[str, Any] = {
        "google_trends_rss": trends_status,
        "naver_autocomplete": {"ok": 0, "total": len(items)},
        "google_suggest": {"ok": 0, "total": len(items)},
        "google_news_rss": {"ok": 0, "total": 0, "http": None},
        "bing_news_rss": {"ok": 0, "total": 0, "http": None},
        "news_provider_last": "",
    }

    max_traffic = max([item["traffic_num"] for item in items] + [1])
    enriched: list[dict[str, Any]] = []
    for index, item in enumerate(items, start=1):
        keyword = item["keyword"]
        naver = fetch_naver_suggest(keyword)
        if naver:
            src_status["naver_autocomplete"]["ok"] += 1
        suggest = fetch_google_suggest(keyword)
        if suggest:
            src_status["google_suggest"]["ok"] += 1
        articles = fetch_news(keyword, src_status)

        articles.sort(key=lambda a: a.get("published_ts", 0), reverse=True)
        news_count = min(len(articles), NEWS_CAP)
        # 지난 1시간 안에 발행된 기사 수 — '1시간 새 m건' 표시에 쓴다 (수집된 기사 기준)
        now_ts = now.timestamp()
        news_new_1h = sum(
            1 for a in articles
            if now_ts - 3600 <= a.get("published_ts", 0) <= now_ts + 300
        )
        topics = [{"label": w, "from": "news"} for w in news_topic_words([a["title"] for a in articles], keyword)]
        for label in suggest:
            if len(topics) >= 8:
                break
            if all(t["label"] != label for t in topics):
                topics.append({"label": label, "from": "suggest"})

        enriched.append(
            {
                "rank": index,
                "keyword": keyword,
                "traffic": item["traffic"],
                "traffic_num": item["traffic_num"],
                "pub_at": item["pub_at"],
                "news_count": news_count,
                "news_new_1h": news_new_1h,
                "news_provider": provider_label(articles),
                "related_naver": naver,
                "related_topics": topics,
                "articles": [
                    {
                        "title": a["title"],
                        "source": a["source"],
                        "published_at": a["published_at"],
                        "url": a["url"],
                        "provider": a["provider"],
                    }
                    for a in articles[:ARTICLES_SHOWN]
                ],
                "_max_traffic": max_traffic,
            }
        )
        time.sleep(0.4)  # 소스에 부담을 주지 않도록 간격을 둔다

    max_news = max([e["news_count"] for e in enriched] + [1])
    realtime = []
    for entry in enriched:
        score = heat_score(entry["rank"], entry["traffic_num"], entry["news_count"], entry["_max_traffic"], max_news)
        prev_rank = previous.get(entry["keyword"])
        realtime.append(
            {
                "rank": entry["rank"],
                "keyword": entry["keyword"],
                "prev_rank": prev_rank,
                "rank_change": rank_change(entry["rank"], prev_rank),
                "traffic": entry["traffic"],
                "heat_score": score,
                "news_count": entry["news_count"],
                "news_new_1h": entry["news_new_1h"],
                "news_provider": entry["news_provider"],
                "summary": make_summary(entry["articles"], entry["news_count"], entry["traffic"]),
                "related_naver": entry["related_naver"],
                "related_topics": entry["related_topics"],
                "articles": entry["articles"],
                "pub_at": entry["pub_at"],
            }
        )

    # 오늘 누적 기록
    history = load_history(date_key, history_dir)
    history["runs"].append(
        {
            "at": iso(now),
            "items": [
                {
                    "keyword": item["keyword"],
                    "rank": item["rank"],
                    "heat_score": item["heat_score"],
                    "news_count": item["news_count"],
                    "traffic": item["traffic"],
                    "at": iso(now),
                }
                for item in realtime
            ],
        }
    )
    history["runs"] = history["runs"][-RUNS_KEEP:]
    daily = build_daily(history, realtime)
    yesterday = load_yesterday_top(history_dir, date_key)

    providers = {item["news_provider"] for item in realtime if item["news_provider"]}
    source_status = {
        **src_status,
        "news_provider": " · ".join(sorted(providers)) or "없음",
        "fetched_at": iso(now),
    }
    doc = {
        "schema": 1,
        "app": "isselab-trends-top10",
        "geo": "KR",
        "lang": "ko",
        "date": date_key,
        "updated_at": iso(now),
        "updated_at_unix": int(now.timestamp()),
        "source_status": source_status,
        "realtime": realtime,
        "daily": daily,
        "yesterday": yesterday,
        "daily_runs": len(history["runs"]),
    }
    return doc, history


def write_outputs(repo_root: pathlib.Path, doc: dict[str, Any], history: dict[str, Any]) -> None:
    out_dir = repo_root / "trends"
    history_dir = out_dir / "history"
    history_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "trends.json").write_text(
        json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    (history_dir / f"{doc['date']}.json").write_text(
        json.dumps(history, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
    )
    # 7일이 지난 기록은 앱이 쓰지 않는다 — 저장소를 가볍게 유지
    cutoff = dt.date.fromisoformat(doc["date"]) - dt.timedelta(days=7)
    for old in history_dir.glob("*.json"):
        try:
            if dt.date.fromisoformat(old.stem) < cutoff:
                old.unlink()
        except ValueError:
            continue


def git_push(repo_root: pathlib.Path) -> None:
    def run(*args: str) -> str:
        return subprocess.run(
            args, cwd=repo_root, check=True, capture_output=True, text=True
        ).stdout.strip()

    run("git", "add", "trends")
    if not run("git", "status", "--porcelain", "trends"):
        print("변경 없음 — 커밋 생략")
        return
    stamp = dt.datetime.now(KST).strftime("%Y-%m-%d %H:%M")
    run("git", "commit", "-m", f"chore(trends): 실시간 급상승 피드 갱신 {stamp} KST")
    # 다른 자동화(쿠팡 피드)가 먼저 푸시했을 수 있어 rebase 후 올린다.
    subprocess.run(["git", "pull", "--rebase", "--autostash", "origin", "HEAD"],
                   cwd=repo_root, capture_output=True, text=True)
    run("git", "push", "origin", "HEAD")
    print("커밋·푸시 완료")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="실시간 급상승 TOP 10 피드 수집")
    parser.add_argument("--repo-root", default=str(pathlib.Path(__file__).resolve().parent.parent))
    parser.add_argument("--push", action="store_true", help="커밋·푸시까지 수행")
    parser.add_argument("--dry-run", action="store_true", help="파일을 쓰지 않고 결과만 출력")
    args = parser.parse_args(argv)

    repo_root = pathlib.Path(args.repo_root).resolve()
    doc, history = build(repo_root)

    if args.dry_run:
        print(json.dumps(doc["realtime"][:3], ensure_ascii=False, indent=1))
        print("daily:", [f"{d['rank']}.{d['keyword']}({d['heat_score']}°)" for d in doc["daily"]])
        return 0

    write_outputs(repo_root, doc, history)
    print(f"trends.json 갱신: {doc['updated_at']} · 실시간 {len(doc['realtime'])}건 · 오늘 누적 {len(doc['daily'])}건")
    for item in doc["realtime"]:
        print(f"  {item['rank']:2d}. {item['keyword']}  {item['heat_score']}°  뉴스 {item['news_count']}건  1시간새 {item.get('news_new_1h', 0)}건  {item['rank_change']}")
    print("  news provider:", doc["source_status"]["news_provider"])

    if args.push:
        git_push(repo_root)
    return 0


if __name__ == "__main__":
    sys.exit(main())
