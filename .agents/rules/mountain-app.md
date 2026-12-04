---
trigger: always_on
---
# Mountain App — 항상 지킬 규칙

## 기술 제약
- 빌드 도구·프레임워크 없음: HTML + 모던 CSS + Vanilla JS(ES 모듈). React/Next.js/Tailwind/번들러 금지.
- 패키지 설치 금지. 데이터 수집은 Python 표준 라이브러리(urllib, json, html.parser, time)만, 테스트는 Node 내장 node:test만 사용.
- 외부 리소스는 웹폰트 CSS(Pretendard jsDelivr npm 1.3.9, Google Fonts Inter·JetBrains Mono)와 Open-Meteo API만 런타임에 호출. 산림청·위키백과는 런타임에 호출하지 않는다(수집 스크립트로 한 번만 받아 로컬 JSON·이미지로 저장).
- 이미지는 (1) 수집 스크립트가 위키미디어 공용(Wikimedia Commons)에서 받아 assets/img/에 저장한 파일, (2) 코드로 그린 SVG만 사용. source.unsplash.com(2024년 종료) 등 그 외 외부 이미지 URL 금지.
- 아이콘: Lucide 스타일 인라인 SVG 스프라이트.

## 데이터 정확성
- 산 목록·소재지·높이의 1차 출처는 산림청 100대 명산 페이지. 이름·높이를 임의로 만들거나 고치지 않는다. 다른 값과 다르면 산림청 값을 표시하고 차이를 data/review.md에 기록한다.
- 코스 거리·시간·난이도·출발 고도는 작업 프롬프트의 "보강 데이터 표"에 있는 산만 표시한다. 나머지 산은 "코스 정보 없음"으로 두고 추정해 채우지 않는다.
- 개략값·개략 곡선·일러스트는 화면에 그렇게 표기한다.

## 이미지 라이선스
- 모든 사진에 저작자, 라이선스명, 라이선스 링크, 원본 파일 페이지 링크를 표시한다(사진 위 캡션 또는 크레딧 패널).
- 라이선스 정보를 얻지 못한 파일, 비자유(non-free)·공정 이용 파일은 사용하지 않고 SVG로 대체한다.
- 위키미디어 API 호출 시 연락처가 포함된 User-Agent를 설정하고 요청 간 1초 이상 간격을 둔다. 연락처는 사람에게 물어서 넣고 임의로 만들지 않는다.

## 코드 품질
- 계층 분리: data / store / logic(순수 함수) / components(state → HTML) / main(이벤트·효과).
- 외부에서 받은 문자열(산림청·위키 텍스트 포함)은 HTML 삽입 전 이스케이프. localStorage는 try/catch.
- 접근성: WCAG 2.2 AA 대비, 키보드 전 기능, 가시적 포커스, 터치 대상 44px, 입력 16px, prefers-reduced-motion 존중, word-break: keep-all.
- 콘솔 오류 0건, 360px 폭 가로 스크롤 0.

## 작업 방식
- Task List·Implementation Plan을 먼저 만들고, 단계 A가 끝나면 멈춰서 사람 확인을 받는다. 끝나면 Walkthrough에 검증 증거를 남긴다.
- 워크스페이스 밖 파일 수정·삭제, 배포, 유료 API 호출 금지. 같은 항목 3회 연속 실패 시 중단하고 보고.
