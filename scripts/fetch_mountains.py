#!/usr/bin/env python3
"""산림청 100대 명산 목록 및 상세 정보 수집 스크립트.

Python 표준 라이브러리(urllib, html.parser, json, time 등)만 사용하여
산림청 공식 100대 명산 페이지에서 원문 데이터를 수집하고 data/mountains100.json에 저장합니다.
"""

from __future__ import annotations

import datetime
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

SOURCE_URL = (
    "https://www.forest.go.kr/kfsweb/kfi/kfs/foreston/main/contents/"
    "FmmntSrch/selectFmmntSrchList.do?mn=AR02_02_05_01"
)
BASE_ORIGIN = "https://www.forest.go.kr"
REQUEST_DELAY_SEC = 1.05
MAX_RETRIES = 3
TIMEOUT_SEC = 20

# 국어의 로마자 표기법 기반 초성/중성/종성 테이블 (slug 생성용)
_CHOSEONG = [
    "g", "kk", "n", "d", "tt", "r", "m", "b", "pp",
    "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h",
]
_JUNGSEONG = [
    "a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae",
    "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i",
]
_JONGSEONG = [
    "", "k", "k", "k", "n", "n", "n", "t", "l", "l", "l", "l", "l",
    "l", "l", "l", "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t",
]

# 대표 산/지역의 관용 로마자 매핑(동명이산 접미사 및 주요 산 일관성)
_KNOWN_SLUGS: dict[str, str] = {
    "한라산": "hallasan",
    "지리산": "jirisan",
    "설악산": "seoraksan",
    "덕유산": "deogyusan",
    "태백산": "taebaeksan",
    "오대산": "odaesan",
    "소백산": "sobaeksan",
    "치악산": "chiaksan",
    "무등산": "mudeungsan",
    "속리산": "songnisan",
    "북한산": "bukhansan",
    "월출산": "wolchulsan",
    "주왕산": "juwangsan",
    "관악산": "gwanaksan",
    "백운산": "baegunsan",
}

# 시·도 표준화 접두사 매핑
_SIDO_PREFIXES: list[tuple[str, str]] = [
    ("서울특별시", "서울"),
    ("서울시", "서울"),
    ("서울", "서울"),
    ("부산광역시", "부산"),
    ("부산시", "부산"),
    ("부산", "부산"),
    ("대구광역시", "대구"),
    ("대구시", "대구"),
    ("대구", "대구"),
    ("인천광역시", "인천"),
    ("인천시", "인천"),
    ("인천", "인천"),
    ("광주광역시", "광주"),
    ("광주시", "광주"),
    ("광주", "광주"),
    ("대전광역시", "대전"),
    ("대전시", "대전"),
    ("대전", "대전"),
    ("울산광역시", "울산"),
    ("울산시", "울산"),
    ("울산", "울산"),
    ("세종특별자치시", "세종"),
    ("세종시", "세종"),
    ("세종", "세종"),
    ("경기도", "경기"),
    ("경기", "경기"),
    ("강원특별자치도", "강원"),
    ("강원도", "강원"),
    ("강원", "강원"),
    ("충청북도", "충북"),
    ("충북", "충북"),
    ("충청남도", "충남"),
    ("충남", "충남"),
    ("전북특별자치도", "전북"),
    ("전라북도", "전북"),
    ("전북", "전북"),
    ("전라남도", "전남"),
    ("전남", "전남"),
    ("경상북도", "경북"),
    ("경북", "경북"),
    ("경상남도", "경남"),
    ("경남", "경남"),
    ("제주특별자치도", "제주"),
    ("제주도", "제주"),
    ("제주", "제주"),
]


def romanize_korean(text: str) -> str:
    """한글 문자열을 영문 소문자 로마자 slug로 변환합니다."""
    cleaned = text.strip()
    if cleaned in _KNOWN_SLUGS:
        return _KNOWN_SLUGS[cleaned]

    # 괄호 표기(예: 백운산(광양), 덕유산(향적봉))는 하이픈으로 분리해 각각 변환
    m = re.match(r"^([^(]+)\(([^)]+)\)$", cleaned)
    if m:
        left = romanize_korean(m.group(1))
        right = romanize_korean(m.group(2))
        return f"{left}-{right}"

    out: list[str] = []
    for ch in cleaned:
        code = ord(ch)
        if 0xAC00 <= code <= 0xD7A3:
            offset = code - 0xAC00
            cho = offset // 588
            jung = (offset % 588) // 28
            jong = offset % 28
            out.append(_CHOSEONG[cho] + _JUNGSEONG[jung] + _JONGSEONG[jong])
        elif ch.isascii() and ch.isalnum():
            out.append(ch.lower())
        elif ch in (" ", "-", "_", "/", "(", ")"):
            out.append("-")
    slug = re.sub(r"-+", "-", "".join(out)).strip("-")
    return slug or "mountain"


def normalize_whitespace(text: str) -> str:
    """연속 공백과 줄바꿈을 단일 공백으로 정리합니다."""
    return re.sub(r"\s+", " ", text).strip()


def extract_region(address: str, fallback_region: str = "") -> str:
    """소재지 문자열에서 대표 시·도 명칭을 추출합니다."""
    for candidate in (address, fallback_region):
        text = normalize_whitespace(candidate)
        if not text:
            continue
        for prefix, short_name in _SIDO_PREFIXES:
            if text.startswith(prefix):
                return short_name
        # 앞부분 외에 포함된 경우 탐색
        for prefix, short_name in _SIDO_PREFIXES:
            if len(prefix) >= 2 and prefix in text:
                return short_name
    return normalize_whitespace(fallback_region or address.split(" ")[0])


def extract_sigungu_slug(address: str) -> str:
    """동명이산 구분용 시·군·구 로마자 접미사를 추출합니다."""
    tokens = re.split(r"[\s,·ㆍ/]+", normalize_whitespace(address))
    # 첫 번째 토큰이 시·도면 두 번째 시/군/구 토큰 우선 선택
    for tok in tokens[1:]:
        m = re.match(r"^([가-힣]{2,6})(시|군|구)$", tok)
        if m:
            return romanize_korean(m.group(1))
    # 광역시·특별시 자체일 경우 첫 토큰에서 접미사 제거
    for tok in tokens:
        for suffix in ("특별자치도", "특별자치시", "특별시", "광역시", "시", "군", "구", "도"):
            if tok.endswith(suffix) and len(tok) > len(suffix):
                return romanize_korean(tok[: -len(suffix)])
    return romanize_korean(tokens[0] if tokens else "kr")


def parse_elevation(raw_text: str) -> int | float:
    """높이 문자열(예: '1050.9m', '1,950 m')에서 숫자를 추출합니다."""
    text = raw_text.replace(",", "")
    m = re.search(r"(\d+(?:\.\d+)?)", text)
    if not m:
        raise ValueError(f"높이 숫자를 파싱할 수 없습니다: {raw_text!r}")
    val = float(m.group(1))
    return int(val) if val.is_integer() else val


def clean_detail_url(href: str) -> str:
    """jsessionid를 제거한 정규 상세 페이지 URL을 생성합니다."""
    no_session = re.sub(r";jsessionid=[^?]+", "", href.strip())
    full = urllib.parse.urljoin(BASE_ORIGIN, no_session)
    parsed = urllib.parse.urlsplit(full)
    qs = urllib.parse.parse_qs(parsed.query)
    mntn_id = qs.get("mntnId", [""])[0]
    if mntn_id:
        return (
            f"{BASE_ORIGIN}/kfsweb/kfi/kfs/foreston/main/contents/"
            f"ClbngManage/selectMntnInfoDetail.do?mntnId={mntn_id}&mn=AR02_02_05_01"
        )
    return full


def fetch_html(url: str, stop_after_detail: bool = False) -> str:
    """재시도(최대 3회)를 포함해 HTML을 UTF-8로 가져옵니다.

    상세 페이지(800KB 이상)는 하단 GIS/스크립트 영역 스트리밍이 매우 느리므로,
    stop_after_detail=True일 때 div#txt 및 서비스 유형 테이블 수신 직후 스트림을 종료합니다.
    """
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
    }
    last_err: Exception | None = None
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=TIMEOUT_SEC) as resp:
                charset = resp.headers.get_content_charset() or "utf-8"
                if not stop_after_detail:
                    raw = resp.read()
                else:
                    chunks: list[bytes] = []
                    marker_seen = False
                    tail = b""
                    while True:
                        chunk = resp.read(16384)
                        if not chunk:
                            break
                        chunks.append(chunk)
                        window = tail + chunk
                        if not marker_seen and b"myMountain_content" in window:
                            marker_seen = True
                            after = window.split(b"myMountain_content", 1)[1]
                            if b"</table>" in after:
                                break
                        elif marker_seen and b"</table>" in window:
                            break
                        tail = chunk[-256:]
                    raw = b"".join(chunks)
                return raw.decode(charset, errors="replace")
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_err = exc
            print(
                f"  [경고] 요청 실패 ({attempt}/{MAX_RETRIES}): {url} -> {exc}",
                file=sys.stderr,
            )
            if attempt < MAX_RETRIES:
                time.sleep(1.5 * attempt)
    raise RuntimeError(f"최대 재시도 초과: {url} ({last_err})")


class ListPageParser(HTMLParser):
    """산림청 100대 명산 목록 페이지(ul.lst_thumb) 파서."""

    def __init__(self) -> None:
        super().__init__()
        self.items: list[dict[str, str]] = []
        self._in_list_ul = False
        self._ul_depth = 0
        self._in_item_li = False
        self._item_li_depth = 0
        self._current: dict[str, Any] | None = None
        self._in_list_info = False
        self._in_strong = False
        self._in_lst_t = False
        self._in_lst_t_li = False
        self._in_span = False
        self._span_buf: list[str] = []
        self._li_spans: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        cls = attr_map.get("class") or ""

        if tag == "ul":
            if not self._in_list_ul and "lst_thumb" in cls.split():
                self._in_list_ul = True
                self._ul_depth = 1
                return
            if self._in_list_ul:
                self._ul_depth += 1
                if self._in_item_li and "lstT" in cls.split():
                    self._in_lst_t = True
                return

        if not self._in_list_ul:
            return

        if tag == "li":
            if not self._in_item_li and self._ul_depth == 1:
                self._in_item_li = True
                self._item_li_depth = 1
                self._current = {
                    "href": "",
                    "name": "",
                    "elev_raw": "",
                    "address": "",
                }
            elif self._in_item_li:
                self._item_li_depth += 1
                if self._in_lst_t:
                    self._in_lst_t_li = True
                    self._li_spans = []
            return

        if not self._in_item_li or self._current is None:
            return

        if tag == "a" and not self._current["href"]:
            href = attr_map.get("href") or ""
            if "selectMntnInfoDetail.do" in href:
                self._current["href"] = href
        elif tag == "div" and "list_info" in cls.split():
            self._in_list_info = True
        elif tag == "strong" and self._in_list_info:
            self._in_strong = True
        elif tag == "span" and self._in_lst_t_li:
            self._in_span = True
            self._span_buf = []

    def handle_endtag(self, tag: str) -> None:
        if not self._in_list_ul:
            return

        if tag == "span" and self._in_span:
            self._in_span = False
            self._li_spans.append(normalize_whitespace("".join(self._span_buf)))
        elif tag == "strong" and self._in_strong:
            self._in_strong = False
        elif tag == "li" and self._in_item_li:
            if self._in_lst_t_li:
                self._in_lst_t_li = False
                if self._current is not None and len(self._li_spans) >= 2:
                    label, val = self._li_spans[0], self._li_spans[1]
                    if "높이" in label:
                        self._current["elev_raw"] = val
                    elif "소재지" in label:
                        self._current["address"] = val
            self._item_li_depth -= 1
            if self._item_li_depth == 0:
                if self._current and self._current["name"]:
                    self.items.append(self._current)
                self._current = None
                self._in_item_li = False
                self._in_list_info = False
        elif tag == "ul":
            if self._in_lst_t and self._ul_depth == 2:
                self._in_lst_t = False
            self._ul_depth -= 1
            if self._ul_depth == 0:
                self._in_list_ul = False

    def handle_data(self, data: str) -> None:
        if self._in_strong and self._current is not None:
            self._current["name"] += data
        elif self._in_span:
            self._span_buf.append(data)


class DetailPageParser(HTMLParser):
    """산림청 100대 명산 상세 페이지(div#txt) 파서."""

    def __init__(self) -> None:
        super().__init__()
        self.sections: dict[str, list[str]] = {}
        self.table_fields: dict[str, str] = {}
        self._in_txt = False
        self._txt_depth = 0
        self._in_h5 = False
        self._h5_buf: list[str] = []
        self._current_section = ""
        self._capture_tag: str | None = None
        self._capture_buf: list[str] = []
        self._in_tbl = False
        self._in_tr = False
        self._in_td = False
        self._td_buf: list[str] = []
        self._tr_cells: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        if tag == "div":
            if not self._in_txt and attr_map.get("id") == "txt":
                self._in_txt = True
                self._txt_depth = 1
                return
            if self._in_txt:
                self._txt_depth += 1
                if "myMountain_content" in (attr_map.get("class") or "").split():
                    self._current_section = ""
                return

        if not self._in_txt:
            return

        if tag == "h5":
            self._in_h5 = True
            self._h5_buf = []
        elif tag in ("p", "li") and self._current_section and not self._in_tbl:
            self._capture_tag = tag
            self._capture_buf = []
        elif tag == "table" and "tbl" in (attr_map.get("class") or "").split():
            self._in_tbl = True
        elif tag == "tr" and self._in_tbl:
            self._in_tr = True
            self._tr_cells = []
        elif tag == "td" and self._in_tr:
            self._in_td = True
            self._td_buf = []

    def handle_endtag(self, tag: str) -> None:
        if not self._in_txt:
            return

        if tag == "div":
            self._txt_depth -= 1
            if self._txt_depth == 0:
                self._in_txt = False
            return

        if tag == "h5" and self._in_h5:
            self._in_h5 = False
            self._current_section = normalize_whitespace("".join(self._h5_buf))
            self.sections.setdefault(self._current_section, [])
        elif tag == self._capture_tag and self._capture_tag is not None:
            text = normalize_whitespace("".join(self._capture_buf))
            if text and self._current_section:
                self.sections.setdefault(self._current_section, []).append(text)
            self._capture_tag = None
            self._capture_buf = []
        elif tag == "td" and self._in_td:
            self._in_td = False
            self._tr_cells.append(normalize_whitespace("".join(self._td_buf)))
        elif tag == "tr" and self._in_tr:
            self._in_tr = False
            if len(self._tr_cells) >= 2 and self._tr_cells[0]:
                self.table_fields[self._tr_cells[0]] = self._tr_cells[1]
        elif tag == "table" and self._in_tbl:
            self._in_tbl = False

    def handle_data(self, data: str) -> None:
        if self._in_h5:
            self._h5_buf.append(data)
        elif self._capture_tag is not None:
            self._capture_buf.append(data)
        elif self._in_td:
            self._td_buf.append(data)


def collect_list_items() -> list[dict[str, str]]:
    """목록 페이지에서 100대 명산 항목 전체를 수집합니다."""
    print("[1/3] 산림청 100대 명산 목록 수집 시작...")
    # 먼저 mntUnit=100 단일 페이지 요청 시도
    single_url = f"{SOURCE_URL}&mntIndex=1&mntUnit=100"
    html = fetch_html(single_url)
    parser = ListPageParser()
    parser.feed(html)
    if len(parser.items) == 100:
        print("  -> mntUnit=100 단일 페이지에서 100건 확인")
        return parser.items

    # 그렇지 않으면 10건씩 1~10페이지 순회
    print(f"  -> 단일 페이지 건수={len(parser.items)}, 페이지별 순회로 전환")
    all_items: list[dict[str, str]] = []
    for page in range(1, 11):
        time.sleep(REQUEST_DELAY_SEC)
        page_url = f"{SOURCE_URL}&mntIndex={page}&mntUnit=10"
        page_html = fetch_html(page_url)
        page_parser = ListPageParser()
        page_parser.feed(page_html)
        print(f"  -> 페이지 {page}/10: {len(page_parser.items)}건")
        all_items.extend(page_parser.items)
    return all_items


def collect_all() -> dict[str, Any]:
    """목록 및 상세 페이지를 수집·검증하여 최종 데이터 구조를 반환합니다."""
    raw_items = collect_list_items()
    if len(raw_items) != 100:
        raise RuntimeError(
            f"수집 건수가 100건이 아닙니다: {len(raw_items)}건. 중단합니다."
        )

    # 동명이산 판별을 위해 이름별 빈도 사전 계산
    name_counts: dict[str, int] = {}
    for row in raw_items:
        nm = normalize_whitespace(row["name"])
        name_counts[nm] = name_counts.get(nm, 0) + 1

    print("[2/3] 산별 상세 페이지 수집 시작 (요청 간 1초 이상 간격)...")
    items: list[dict[str, Any]] = []
    seen_name_addr: set[tuple[str, str]] = set()
    used_ids: set[str] = set()

    for idx, row in enumerate(raw_items, start=1):
        time.sleep(REQUEST_DELAY_SEC)
        name = normalize_whitespace(row["name"])
        detail_url = clean_detail_url(row["href"])
        detail_html = fetch_html(detail_url, stop_after_detail=True)
        dparser = DetailPageParser()
        dparser.feed(detail_html)

        # 소재지·높이는 상세 페이지 값 우선, 없으면 목록 값 사용
        address_list = dparser.sections.get("소재지", [])
        address = normalize_whitespace(address_list[0] if address_list else row["address"])

        elev_list = dparser.sections.get("산높이", [])
        elev_raw = elev_list[0] if elev_list else row["elev_raw"]
        elev = parse_elevation(elev_raw)

        # 선정 이유 및 특징 요약
        reason_parts = dparser.sections.get("특징 및 선정이유", [])
        if not reason_parts:
            reason_parts = dparser.sections.get("상세정보", [])[:1]
        reason = normalize_whitespace(" ".join(reason_parts))

        table_region = dparser.table_fields.get("지역", "")
        region = extract_region(address, table_region)

        # slug 생성 (동명이산은 지역 접미사 추가)
        base_slug = romanize_korean(name)
        if name_counts[name] > 1:
            suffix = extract_sigungu_slug(address)
            slug = f"{base_slug}-{suffix}"
        else:
            slug = base_slug

        # 만약 동명이산 시군구까지 겹치는 예외가 있으면 번호 부여 방지용 전체 지역 활용
        if slug in used_ids:
            region_slug = romanize_korean(region)
            slug = f"{slug}-{region_slug}"
            counter = 2
            while slug in used_ids:
                slug = f"{base_slug}-{counter}"
                counter += 1

        key = (name, address)
        if key in seen_name_addr:
            raise RuntimeError(f"이름+소재지 중복 발견: {key}")
        seen_name_addr.add(key)
        used_ids.add(slug)

        if not (100 <= elev <= 2000):
            raise RuntimeError(f"높이 범위(100~2000) 이탈: {name} = {elev}")
        if not name or not region or not address:
            raise RuntimeError(f"필수 필드 누락: {name=} {region=} {address=}")

        items.append(
            {
                "id": slug,
                "name": name,
                "region": region,
                "address": address,
                "elev": elev,
                "reason": reason,
                "detailUrl": detail_url,
            }
        )
        if idx % 10 == 0 or idx == 1 or idx == 100:
            print(f"  -> 진행 {idx}/100: {name} ({region}, {elev}m, id={slug})")

    print("[3/3] 검증 완료: 100건 정상 수집")
    return {
        "source": SOURCE_URL,
        "retrieved": datetime.date.today().isoformat(),
        "items": items,
    }


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    out_path = root / "data" / "mountains100.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    data = collect_all()
    out_path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"저장 완료: {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
