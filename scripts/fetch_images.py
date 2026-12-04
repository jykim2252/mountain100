#!/usr/bin/env python3
"""위키백과·위키미디어 공용 100대 명산 이미지 수집 스크립트.

Python 표준 라이브러리만 사용하여 data/mountains100.json의 각 산에 대해
1) 한국어 위키백과 API로 소재지 일치 문서 및 대표 이미지(pageimage) 조회
2) 위키미디어 공용 API로 저작자·라이선스·원본 링크·폭 800px 썸네일 URL 조회
3) 라이선스·사진 유효성 검증 후 assets/img/{id}.jpg 다운로드
4) data/images.json 및 data/review.md 생성

Wikimedia API 정책에 따라 연락처가 포함된 User-Agent를 필수 인자(--contact)로 받습니다.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path
from typing import Any

KO_WIKI_API = "https://ko.wikipedia.org/w/api.php"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
REQUEST_DELAY_SEC = 1.05
MAX_RETRIES = 3
TIMEOUT_SEC = 20

# 시·도별 대략적 위경도 경계(도 경계 산을 고려해 약 ±0.35도 여유 포함)
_REGION_BBOX: dict[str, tuple[float, float, float, float]] = {
    "서울": (37.10, 38.05, 126.45, 127.55),
    "인천": (36.85, 38.15, 124.50, 127.10),
    "경기": (36.60, 38.55, 126.10, 128.15),
    "강원": (36.70, 38.90, 126.85, 129.65),
    "충북": (35.70, 37.55, 127.00, 128.80),
    "충남": (35.65, 37.35, 125.70, 127.75),
    "대전": (35.90, 36.85, 126.90, 127.95),
    "세종": (36.10, 37.05, 126.85, 127.80),
    "전북": (34.95, 36.50, 126.05, 128.25),
    "전남": (33.65, 35.85, 124.80, 128.15),
    "광주": (34.70, 35.65, 126.40, 127.45),
    "경북": (35.25, 37.95, 127.45, 131.35),
    "대구": (35.25, 36.40, 128.00, 129.20),
    "경남": (34.35, 36.25, 127.15, 129.55),
    "부산": (34.70, 35.75, 128.45, 129.65),
    "울산": (35.05, 36.05, 128.60, 129.80),
    "제주": (32.90, 33.90, 125.90, 127.30),
}

_REGION_KEYWORDS: dict[str, list[str]] = {
    "서울": ["서울", "도봉구", "관악구", "강북구", "은평구"],
    "인천": ["인천", "강화"],
    "경기": ["경기", "포천", "가평", "양평", "동두천", "남양주", "파주", "양주", "의정부", "과천", "안양"],
    "강원": ["강원", "속초", "인제", "양양", "홍천", "춘천", "평창", "정선", "태백", "삼척", "동해", "강릉", "원주", "횡성", "영월", "화천", "양구", "철원"],
    "충북": ["충청북", "충북", "단양", "제천", "충주", "괴산", "보은", "영동", "옥천"],
    "충남": ["충청남", "충남", "공주", "계룡", "논산", "금산", "청양", "예산", "홍성"],
    "대전": ["대전", "유성"],
    "세종": ["세종"],
    "전북": ["전라북", "전북", "무주", "장수", "진안", "완주", "정읍", "순창", "부안", "고창", "남원", "김제", "전주", "임실"],
    "전남": ["전라남", "전남", "광양", "구례", "순천", "담양", "장성", "영암", "강진", "장흥", "해남", "고흥", "신안", "홍도", "화순", "영광"],
    "광주": ["광주", "화순", "담양"],
    "경북": ["경상북", "경북", "경주", "포항", "청송", "영덕", "문경", "상주", "김천", "구미", "칠곡", "성주", "영주", "봉화", "울진", "청도", "영천", "군위", "울릉"],
    "대구": ["대구", "달성", "팔공", "비슬"],
    "경남": ["경상남", "경남", "합천", "거창", "함양", "산청", "하동", "남해", "통영", "사량", "창녕", "밀양", "양산", "창원", "마산", "고성"],
    "부산": ["부산", "금정", "동래"],
    "울산": ["울산", "울주"],
    "제주": ["제주", "서귀포"],
}

_NON_PHOTO_KEYWORDS = (
    "map", "locator", "location", "flag", "logo", "icon", "emblem",
    "coat_of_arms", "diagram", "chart", "stamp", "symbol", "sign",
    "blank", "placeholder", "question_book", "wikinews", "commons-logo",
    "지도", "위치도", "위치", "로고", "기호", "마크", "문장", "도표", "노선",
)

_DISALLOWED_LICENSE_KEYWORDS = (
    "fair use", "non-free", "nonfree", "all rights reserved", "restricted",
    "permission", "copyrighted free use",
)


def strip_html(raw: str) -> str:
    """HTML 태그를 제거하고 엔티티 및 공백을 정리합니다."""
    if not raw:
        return ""
    no_tags = re.sub(r"<[^>]+>", " ", raw)
    unescaped = html.unescape(no_tags)
    return re.sub(r"\s+", " ", unescaped).strip()


def extract_address_regions(address: str, primary_region: str) -> list[str]:
    """소재지 문자열에 언급된 모든 시·도 약칭 목록을 반환합니다."""
    regions: list[str] = [primary_region]
    mapping = [
        ("서울", "서울"), ("인천", "인천"), ("경기", "경기"), ("강원", "강원"),
        ("충청북", "충북"), ("충북", "충북"), ("충청남", "충남"), ("충남", "충남"),
        ("대전", "대전"), ("세종", "세종"), ("전라북", "전북"), ("전북", "전북"),
        ("전라남", "전남"), ("전남", "전남"), ("광주", "광주"), ("경상북", "경북"),
        ("경북", "경북"), ("대구", "대구"), ("경상남", "경남"), ("경남", "경남"),
        ("부산", "부산"), ("울산", "울산"), ("제주", "제주"),
    ]
    for token, short in mapping:
        if token in address and short not in regions:
            regions.append(short)
    return regions


def extract_sigungu_names(address: str) -> list[str]:
    """소재지에서 시·군·구·도서 명칭 목록을 추출합니다(접미사 제거 포함)."""
    tokens = re.split(r"[\s,·ㆍ/()]+", address)
    names: list[str] = []
    for tok in tokens:
        m = re.match(r"^([가-힣]{2,6})(시|군|구|읍|면)$", tok)
        if m:
            base, suffix = m.group(1), m.group(2)
            if suffix in ("시", "군", "구"):
                if tok not in names:
                    names.append(tok)
                if base not in names:
                    names.append(base)
            elif tok in ("사량면", "흑산면") and base not in names:
                names.append(base)
    if "홍도" in address and "홍도" not in names:
        names.append("홍도")
    if "울릉" in address and "울릉" not in names:
        names.append("울릉")
    return names


def split_mountain_name(name: str) -> tuple[str, str]:
    """'백운산(광양)' -> ('백운산', '광양'), '설악산' -> ('설악산', '')."""
    m = re.match(r"^([^(]+)\(([^)]+)\)$", name.strip())
    if m:
        return m.group(1).strip(), m.group(2).strip()
    return name.strip(), ""


class WikiClient:
    """요청 간 1초 이상 지연과 연락처 User-Agent를 준수하는 HTTP 클라이언트."""

    def __init__(self, user_agent: str) -> None:
        self.user_agent = user_agent
        self._last_request_ts = 0.0

    def _throttle(self) -> None:
        elapsed = time.monotonic() - self._last_request_ts
        if elapsed < REQUEST_DELAY_SEC:
            time.sleep(REQUEST_DELAY_SEC - elapsed)

    def get_bytes(self, url: str) -> tuple[bytes, str]:
        last_err: Exception | None = None
        for attempt in range(1, MAX_RETRIES + 1):
            self._throttle()
            self._last_request_ts = time.monotonic()
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": self.user_agent,
                    "Accept": "application/json, image/*;q=0.9, */*;q=0.5",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=TIMEOUT_SEC) as resp:
                    ctype = resp.headers.get("Content-Type", "")
                    return resp.read(), ctype
            except urllib.error.HTTPError as exc:
                last_err = exc
                wait = float(exc.headers.get("Retry-After") or (2.0 * attempt))
                print(
                    f"  [경고] HTTP {exc.code} ({attempt}/{MAX_RETRIES}): {url}",
                    file=sys.stderr,
                )
                if exc.code in (429, 500, 502, 503, 504) and attempt < MAX_RETRIES:
                    time.sleep(max(wait, REQUEST_DELAY_SEC))
                    continue
                raise
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                last_err = exc
                print(
                    f"  [경고] 네트워크 오류 ({attempt}/{MAX_RETRIES}): {url} -> {exc}",
                    file=sys.stderr,
                )
                if attempt < MAX_RETRIES:
                    time.sleep(2.0 * attempt)
        raise RuntimeError(f"요청 실패: {url} ({last_err})")

    def get_json(self, base_url: str, params: dict[str, Any]) -> dict[str, Any]:
        qs = urllib.parse.urlencode(params)
        raw, _ = self.get_bytes(f"{base_url}?{qs}")
        return json.loads(raw.decode("utf-8"))


def query_wiki_page(client: WikiClient, title: str) -> dict[str, Any] | None:
    """한국어 위키백과 문서 1건을 조회합니다."""
    data = client.get_json(
        KO_WIKI_API,
        {
            "action": "query",
            "format": "json",
            "redirects": "1",
            "prop": "pageimages|pageprops|coordinates|extracts",
            "piprop": "name",
            "exintro": "1",
            "explaintext": "1",
            "exchars": "500",
            "titles": title,
        },
    )
    pages = data.get("query", {}).get("pages", {})
    for page_id, page in pages.items():
        if str(page_id) == "-1" or page.get("missing") is not None:
            return None
        return page
    return None


def search_wiki_titles(client: WikiClient, query: str, limit: int = 5) -> list[str]:
    """한국어 위키백과 검색으로 후보 문서 제목 목록을 가져옵니다."""
    data = client.get_json(
        KO_WIKI_API,
        {
            "action": "query",
            "format": "json",
            "list": "search",
            "srsearch": query,
            "srlimit": str(limit),
            "srnamespace": "0",
        },
    )
    hits = data.get("query", {}).get("search", [])
    return [h["title"] for h in hits if "title" in h]


def verify_page_matches_mountain(
    page: dict[str, Any],
    mountain: dict[str, Any],
) -> tuple[bool, str]:
    """조회된 위키백과 문서가 해당 산림청 100대 명산과 일치하는지 검증합니다."""
    if "disambiguation" in page.get("pageprops", {}):
        return False, "동명이산(동음이의) 문서"

    title = page.get("title", "")
    extract = page.get("extract", "") or ""
    base_name, paren = split_mountain_name(mountain["name"])
    regions = extract_address_regions(mountain["address"], mountain["region"])
    sigungus = extract_sigungu_names(mountain["address"])

    # 제목/본문이 산과 무관한 행정구역·인물·사찰 등인지 기본 필터
    if "산" in base_name or "봉" in base_name:
        if (
            base_name not in title
            and (not paren or paren not in title)
            and base_name not in extract[:120]
        ):
            return False, f"문서 제목 불일치({title})"
        # 행정구역(군/시/구/면) 문서 오매칭 방지 (예: '금산' -> '금산군')
        if re.search(r"(군|시|구|읍|면|동|리|역|강|호)$", title) and "산" not in title.split("(")[0][-1:]:
            return False, f"비산악 문서({title})"

    # 좌표 검증 (좌표가 있으면 소재지 시·도 경계 박스 안에 있어야 함)
    coords = page.get("coordinates") or []
    coord_ok: bool | None = None
    if coords:
        lat = coords[0].get("lat")
        lon = coords[0].get("lon")
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
            in_any_box = False
            for reg in regions:
                bbox = _REGION_BBOX.get(reg)
                if bbox and bbox[0] <= lat <= bbox[1] and bbox[2] <= lon <= bbox[3]:
                    in_any_box = True
                    break
            coord_ok = in_any_box
            if not in_any_box:
                return False, f"좌표 불일치({title}: {lat:.3f},{lon:.3f}, 기대={regions})"

    # 본문 텍스트 소재지 일치 확인
    haystack = f"{title} {extract}"
    sigungu_hit = any(s in haystack for s in sigungus)
    region_hit = False
    for reg in regions:
        if any(kw in haystack for kw in _REGION_KEYWORDS.get(reg, [reg])):
            region_hit = True
            break

    # 괄호 지역 표기(예: 백운산(광양), 지리산(통영))가 소재지 일부라면 반드시 일치 확인
    if paren and paren in mountain["address"]:
        if paren not in haystack and not sigungu_hit:
            return False, f"괄호 지역 불일치({title}, 기대={paren})"

    if coord_ok is True:
        # 좌표가 경계 내에 있고, 본문이 다른 완전히 다른 도(예: 북한/해외)가 아니면 통과
        if "조선민주주의인민공화국" in extract[:150] and not region_hit:
            return False, f"북한 소재 산({title})"
        return True, f"좌표·소재지 확인({title})"

    if sigungu_hit or region_hit:
        return True, f"본문 소재지 확인({title})"

    return False, f"소재지 확인 불가({title})"


def find_mountain_wiki_page(
    client: WikiClient,
    mountain: dict[str, Any],
) -> tuple[dict[str, Any] | None, bool, str]:
    """산림청 산 항목에 대응하는 한국어 위키백과 문서를 탐색합니다.

    Returns:
        (page_or_none, was_homonym_resolved, note)
    """
    base_name, paren = split_mountain_name(mountain["name"])
    sigungus = extract_sigungu_names(mountain["address"])
    regions = extract_address_regions(mountain["address"], mountain["region"])

    tried: set[str] = set()
    was_homonym = False
    last_reason = "위키 문서 없음"

    # 1차 후보 제목 목록 구성
    candidates: list[str] = []
    if paren and paren in mountain["address"]:
        # 백운산(광양), 지리산(통영) 등 지역 구분 동명이산 우선
        was_homonym = True
        candidates.append(f"{base_name} ({paren})")
        for s in sigungus:
            if paren in s or s in paren:
                candidates.append(f"{base_name} ({s})")
    else:
        candidates.append(base_name)
        if paren:
            # 덕숭산(수덕산), 덕유산(향적봉) 등 별칭/봉우리
            candidates.append(paren)

    # 동명이산 대응 추가 후보
    for s in sigungus[:4]:
        candidates.append(f"{base_name} ({s})")
    for reg in regions[:2]:
        candidates.append(f"{base_name} ({reg})")

    for cand in candidates:
        if cand in tried:
            continue
        tried.add(cand)
        page = query_wiki_page(client, cand)
        if page is None:
            continue
        if "disambiguation" in page.get("pageprops", {}):
            was_homonym = True
            last_reason = f"동명이산 문서({cand})"
            continue
        ok, reason = verify_page_matches_mountain(page, mountain)
        if ok:
            if cand != base_name:
                was_homonym = True
            return page, was_homonym, reason
        last_reason = reason
        if cand == base_name:
            was_homonym = True

    # 2차: 위키백과 검색 폴백
    search_queries: list[str] = []
    if paren and paren in mountain["address"]:
        search_queries.append(f"{base_name} {paren}")
    if sigungus:
        search_queries.append(f"{base_name} {sigungus[0]}")
    search_queries.append(f"{base_name} {mountain['region']} 산")

    for sq in search_queries:
        titles = search_wiki_titles(client, sq, limit=5)
        for t in titles:
            if t in tried:
                continue
            tried.add(t)
            # 산 이름이 제목에 포함되거나 괄호 별칭이 포함된 경우만 상세 조회
            if base_name not in t and (not paren or paren not in t):
                continue
            page = query_wiki_page(client, t)
            if page is None:
                continue
            ok, reason = verify_page_matches_mountain(page, mountain)
            if ok:
                was_homonym = True
                return page, was_homonym, f"검색 매칭: {reason}"
            last_reason = reason

    return None, was_homonym, last_reason


def is_non_photo_filename(filename: str) -> bool:
    """파일명이나 확장자로 지도·로고·아이콘·SVG 여부를 판별합니다."""
    lower = filename.lower()
    if lower.endswith((".svg", ".gif", ".pdf", ".ogg", ".ogv", ".webm", ".djvu")):
        return True
    for kw in _NON_PHOTO_KEYWORDS:
        if kw in lower:
            return True
    return False


def fetch_commons_image_info(
    client: WikiClient,
    filename: str,
) -> tuple[dict[str, Any] | None, str]:
    """위키미디어 공용 API에서 파일 정보와 라이선스·저작자 메타데이터를 검증합니다."""
    if is_non_photo_filename(filename):
        return None, f"비사진/지도·SVG 제외({filename})"

    data = client.get_json(
        COMMONS_API,
        {
            "action": "query",
            "format": "json",
            "prop": "imageinfo",
            "iiprop": "url|extmetadata|mime|size",
            "iiurlwidth": "800",
            "titles": f"File:{filename}",
        },
    )
    pages = data.get("query", {}).get("pages", {})
    page = next(iter(pages.values()), None)
    if not page or page.get("missing") is not None or not page.get("imageinfo"):
        return None, f"공용에 없는 파일/로컬 비자유 가능({filename})"

    info = page["imageinfo"][0]
    mime = (info.get("mime") or "").lower()
    if mime not in ("image/jpeg", "image/png", "image/webp"):
        return None, f"지원하지 않는 MIME({mime}: {filename})"

    meta = info.get("extmetadata") or {}
    categories = strip_html((meta.get("Categories") or {}).get("value", "")).lower()
    obj_name = strip_html((meta.get("ObjectName") or {}).get("value", "")).lower()
    desc = strip_html((meta.get("ImageDescription") or {}).get("value", "")).lower()

    # PNG 파일 중 지도·도표·로고 성격 제외
    if mime == "image/png":
        combined = f"{filename.lower()} {obj_name} {categories}"
        if any(k in combined for k in ("map", "locator", "diagram", "logo", "emblem", "지도", "위치")):
            return None, f"PNG 지도/도표 제외({filename})"

    artist = strip_html((meta.get("Artist") or {}).get("value", ""))
    if not artist:
        artist = strip_html((meta.get("Credit") or {}).get("value", ""))
    license_name = strip_html((meta.get("LicenseShortName") or {}).get("value", ""))
    license_url = strip_html((meta.get("LicenseUrl") or {}).get("value", ""))
    page_url = (info.get("descriptionurl") or "").strip()

    # 퍼블릭 도메인·CC0 등 LicenseUrl이 비어있는 경우 표준 공용 라이선스 URL 보완 금지 vs 확인
    # 규칙: 라이선스 정보를 얻지 못한 파일은 사용하지 않는다.
    if not license_name:
        return None, f"라이선스명 누락({filename})"

    lower_lic = license_name.lower()
    if any(bad in lower_lic for bad in _DISALLOWED_LICENSE_KEYWORDS):
        return None, f"비자유/제한 라이선스 제외({license_name}: {filename})"

    if not license_url:
        if lower_lic in ("cc0", "cc0 1.0"):
            license_url = "https://creativecommons.org/publicdomain/zero/1.0/"
        elif "public domain" in lower_lic or lower_lic == "pd":
            license_url = "https://creativecommons.org/publicdomain/mark/1.0/"
        else:
            return None, f"라이선스 URL 누락({license_name}: {filename})"

    if not artist:
        return None, f"저작자 정보 누락({filename})"
    if not page_url:
        return None, f"원본 파일 페이지 URL 누락({filename})"

    thumb_url = info.get("thumburl") or info.get("url")
    if not thumb_url:
        return None, f"이미지 URL 누락({filename})"

    width = int(info.get("thumbwidth") or info.get("width") or 800)
    height = int(info.get("thumbheight") or info.get("height") or 600)

    return {
        "thumbUrl": thumb_url,
        "width": width,
        "height": height,
        "artist": artist,
        "license": license_name,
        "licenseUrl": license_url,
        "page": page_url,
        "mime": mime,
        "filename": filename,
    }, "OK"


def write_review_markdown(
    out_path: Path,
    mountains: list[dict[str, Any]],
    courses: list[dict[str, Any]],
    images_map: dict[str, Any],
    homonym_rows: list[dict[str, str]],
    excluded_rows: list[dict[str, str]],
) -> None:
    """단계 A-3 사람 확인용 data/review.md를 생성합니다."""
    total = len(mountains)
    ok_entries = [v for v in images_map.values() if v is not None]
    n_ok = len(ok_entries)
    n_none = total - n_ok

    # 산림청 vs 보강 표 높이 비교
    m_by_name = {m["name"]: m for m in mountains}
    m_by_base: dict[str, list[dict[str, Any]]] = {}
    for m in mountains:
        base, _ = split_mountain_name(m["name"])
        m_by_base.setdefault(base, []).append(m)

    elev_diffs: list[tuple[str, str, Any, Any, str]] = []
    for c in courses:
        matched = m_by_name.get(c["name"])
        if matched is None:
            cands = m_by_base.get(c["name"], [])
            if len(cands) == 1:
                matched = cands[0]
        if matched is not None:
            if float(matched["elev"]) != float(c["elev"]):
                diff = round(float(matched["elev"]) - float(c["elev"]), 1)
                sign = "+" if diff > 0 else ""
                elev_diffs.append(
                    (
                        c["name"],
                        matched["name"],
                        matched["elev"],
                        c["elev"],
                        f"{sign}{diff} m",
                    )
                )

    lic_counts = Counter(entry["license"] for entry in ok_entries)

    lines: list[str] = [
        "# 단계 A 데이터 수집 검토 보고서 (review.md)",
        "",
        "산림청 100대 명산 목록 및 위키백과·위키미디어 공용 이미지 수집 결과입니다.",
        "검토 후 이상이 없으면 **\"진행\"**이라고 알려주시면 단계 B(웹앱 구현)를 시작합니다.",
        "",
        "## 1. 수집 요약",
        "",
        "| 항목 | 건수 | 비고 |",
        "|---|---:|---|",
        f"| 산림청 100대 명산 목록 | {total} | `data/mountains100.json` (중복 0건, 높이 100~2,000m 검증 완료) |",
        f"| 보강 코스 데이터 | {len(courses)} | `data/courses.json` (원문 표 14곳) |",
        f"| 이미지 확보 (로컬 저장) | {n_ok} | `assets/img/*.jpg`, 라이선스·저작자·원본 링크 검증 완료 |",
        f"| 이미지 없음 (SVG 대체) | {n_none} | `data/images.json`에서 `null`, 고도 기반 SVG 능선 표시 |",
        "",
        "## 2. 산림청 높이 vs 보강 표 높이 차이",
        "",
        "> 화면 기본 고도는 1차 출처인 **산림청 값**을 표시합니다. (`덕유산`은 산림청 원문 명칭이 `덕유산(향적봉)`입니다.)",
        "",
        "| 보강 표 산 이름 | 산림청 원문 이름 | 산림청 높이 (m) | 보강 표 높이 (m) | 차이 (산림청 − 보강) |",
        "|---|---|---:|---:|---:|",
    ]
    if elev_diffs:
        for cname, fname, felev, celev, diff_str in elev_diffs:
            lines.append(f"| {cname} | {fname} | {felev} | {celev} | {diff_str} |")
    else:
        lines.append("| (차이 없음) | - | - | - | - |")

    lines.extend(
        [
            "",
            "## 3. 동명이산 및 별칭 위키 문서 처리 결과",
            "",
            "| ID | 산 이름 | 소재지 | 선택한 위키 문서 | 처리 메모 |",
            "|---|---|---|---|---|",
        ]
    )
    if homonym_rows:
        for row in homonym_rows:
            lines.append(
                f"| `{row['id']}` | {row['name']} | {row['address']} | {row['wikiTitle']} | {row['note']} |"
            )
    else:
        lines.append("| - | (해당 없음) | - | - | - |")

    lines.extend(
        [
            "",
            "## 4. 이미지 제외(없음) 산 목록 및 사유",
            "",
            f"총 {len(excluded_rows)}곳은 위키백과 문서 부재, 소재지 불확실, 지도/로고 이미지, 또는 라이선스 정보 누락으로 이미지를 제외하고 SVG 능선 일러스트로 대체합니다.",
            "",
            "| ID | 산 이름 | 소재지 | 위키 문서 | 제외 사유 |",
            "|---|---|---|---|---|",
        ]
    )
    if excluded_rows:
        for row in excluded_rows:
            lines.append(
                f"| `{row['id']}` | {row['name']} | {row['address']} | {row['wikiTitle']} | {row['reason']} |"
            )
    else:
        lines.append("| - | (제외 없음) | - | - | - |")

    lines.extend(
        [
            "",
            "## 5. 확보 이미지 라이선스 종류별 분포",
            "",
            "| 라이선스 | 건수 |",
            "|---|---:|",
        ]
    )
    for lic, cnt in lic_counts.most_common():
        lines.append(f"| {lic} | {cnt} |")
    lines.append(f"| **합계** | **{n_ok}** |")
    lines.append("")

    out_path.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="위키백과·위키미디어 공용 100대 명산 이미지 수집기"
    )
    parser.add_argument(
        "--contact",
        required=True,
        help="Wikimedia API User-Agent에 포함할 사용자 제공 연락처(이메일 또는 URL)",
    )
    args = parser.parse_args()
    contact = args.contact.strip()
    if not contact:
        print("오류: --contact 값이 비어 있습니다.", file=sys.stderr)
        return 2

    user_agent = f"Korea100MountainsExplorer/1.0 ({contact})"
    client = WikiClient(user_agent=user_agent)

    root = Path(__file__).resolve().parent.parent
    mountains_data = json.loads((root / "data" / "mountains100.json").read_text(encoding="utf-8"))
    courses_data = json.loads((root / "data" / "courses.json").read_text(encoding="utf-8"))
    mountains: list[dict[str, Any]] = mountains_data["items"]
    courses: list[dict[str, Any]] = courses_data["items"]

    img_dir = root / "assets" / "img"
    img_dir.mkdir(parents=True, exist_ok=True)

    images_map: dict[str, Any] = {}
    homonym_rows: list[dict[str, str]] = []
    excluded_rows: list[dict[str, str]] = []

    print(f"[1/2] 100대 명산 위키백과·공용 이미지 수집 시작 (User-Agent: {user_agent})")

    for idx, m in enumerate(mountains, start=1):
        mid = m["id"]
        name = m["name"]
        address = m["address"]

        try:
            page, was_homonym, match_note = find_mountain_wiki_page(client, m)
        except Exception as exc:
            images_map[mid] = None
            excluded_rows.append(
                {
                    "id": mid,
                    "name": name,
                    "address": address,
                    "wikiTitle": "-",
                    "reason": f"위키 API 오류: {exc}",
                }
            )
            print(f"  [{idx:3d}/100] {name}: 오류 ({exc})")
            continue

        if page is None:
            images_map[mid] = None
            excluded_rows.append(
                {
                    "id": mid,
                    "name": name,
                    "address": address,
                    "wikiTitle": "-",
                    "reason": match_note,
                }
            )
            if was_homonym:
                homonym_rows.append(
                    {
                        "id": mid,
                        "name": name,
                        "address": address,
                        "wikiTitle": "(매칭 실패)",
                        "note": match_note,
                    }
                )
            print(f"  [{idx:3d}/100] {name}: 문서 미확보 ({match_note})")
            continue

        wiki_title = page.get("title", name)
        if was_homonym:
            homonym_rows.append(
                {
                    "id": mid,
                    "name": name,
                    "address": address,
                    "wikiTitle": wiki_title,
                    "note": match_note,
                }
            )

        pageimage = page.get("pageimage")
        if not pageimage:
            images_map[mid] = None
            excluded_rows.append(
                {
                    "id": mid,
                    "name": name,
                    "address": address,
                    "wikiTitle": wiki_title,
                    "reason": "대표 이미지(pageimage) 없음",
                }
            )
            print(f"  [{idx:3d}/100] {name} ({wiki_title}): 대표 이미지 없음")
            continue

        try:
            info, status_msg = fetch_commons_image_info(client, pageimage)
        except Exception as exc:
            images_map[mid] = None
            excluded_rows.append(
                {
                    "id": mid,
                    "name": name,
                    "address": address,
                    "wikiTitle": wiki_title,
                    "reason": f"공용 API 오류: {exc}",
                }
            )
            print(f"  [{idx:3d}/100] {name} ({wiki_title}): 공용 API 오류 ({exc})")
            continue

        if info is None:
            images_map[mid] = None
            excluded_rows.append(
                {
                    "id": mid,
                    "name": name,
                    "address": address,
                    "wikiTitle": wiki_title,
                    "reason": status_msg,
                }
            )
            print(f"  [{idx:3d}/100] {name} ({wiki_title}): 제외 — {status_msg}")
            continue

        # 썸네일 다운로드
        rel_file = f"assets/img/{mid}.jpg"
        out_img = root / rel_file
        try:
            raw_bytes, ctype = client.get_bytes(info["thumbUrl"])
            if len(raw_bytes) < 1024:
                raise ValueError(f"이미지 파일 크기 비정상({len(raw_bytes)} bytes)")
            out_img.write_bytes(raw_bytes)
        except Exception as exc:
            images_map[mid] = None
            excluded_rows.append(
                {
                    "id": mid,
                    "name": name,
                    "address": address,
                    "wikiTitle": wiki_title,
                    "reason": f"이미지 다운로드 실패: {exc}",
                }
            )
            print(f"  [{idx:3d}/100] {name} ({wiki_title}): 다운로드 실패 ({exc})")
            continue

        images_map[mid] = {
            "file": rel_file,
            "src": rel_file,
            "width": info["width"],
            "height": info["height"],
            "artist": info["artist"],
            "license": info["license"],
            "licenseUrl": info["licenseUrl"],
            "page": info["page"],
            "wikiTitle": wiki_title,
        }
        print(
            f"  [{idx:3d}/100] {name} ({wiki_title}): 저장 완료 "
            f"[{info['license']}, {info['width']}x{info['height']}]"
        )

    images_json_path = root / "data" / "images.json"
    images_json_path.write_text(
        json.dumps(images_map, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    review_path = root / "data" / "review.md"
    write_review_markdown(
        out_path=review_path,
        mountains=mountains,
        courses=courses,
        images_map=images_map,
        homonym_rows=homonym_rows,
        excluded_rows=excluded_rows,
    )

    ok_cnt = sum(1 for v in images_map.values() if v is not None)
    print(f"[2/2] 완료: 이미지 확보 {ok_cnt}/100, 없음 {100 - ok_cnt}/100")
    print(f"저장: {images_json_path}, {review_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
