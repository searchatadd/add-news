# 📰 ADD 기사 모니터링

국방과학연구소(ADD) 관련 보도 기사를 날짜별로 모아 보는 스크랩북입니다.

- 웹 주소: **https://searchatadd.github.io/add-news/**
- 모바일 크롬에서 열고 **홈 화면에 추가**하면 앱처럼 쓸 수 있습니다(다크 모드 자동 대응).

## 구성

| 파일 | 역할 |
|---|---|
| `index.html` | 화면 뼈대 |
| `style.css` | 라이트/다크 테마, 모바일·PC 레이아웃 |
| `app.js` | 날짜별 그룹·검색·중요도 필터·테마 전환 |
| `data.js` | 기사 데이터 (`window.ADD_NEWS`) |
| `manifest.json`, `icon.svg` | 홈 화면 추가용 앱 정보·아이콘 |
| `sync.py` | 모니터링 기록(`notes.md`) → `data.js` 동기화 도구 |

## 기사 갱신 방법

모니터링 기록(`notes.md`)이 있으면 한 줄로 끝납니다.

```bash
python3 sync.py "/path/to/notes.md"   # data.js 다시 쓰기 + data.js?v 숫자 올리기
git add -A && git commit -m "기사 갱신" && git push origin main
```

`notes.md`는 `last_checked: 2026-12-04T09:02:00+09:00` 헤더와 `- 날짜 | [주요 또는 참고] | 언론사 | 제목 | URL` 줄 형식입니다. 중요도 태그가 없는 예전 줄은 `참고`로 처리됩니다.

손으로 고칠 때는 `data.js`의 `last_checked`와 `articles` 배열을 바꾸면 됩니다. `index.html`에서 `data.js?v=1` / `style.css?v=1` / `app.js?v=1`의 숫자를 함께 올리면 브라우저 캐시(약 10분) 없이 바로 새 내용이 보입니다.

```js
window.ADD_NEWS = {
  "last_checked": "2026-12-04T09:02:00+09:00",
  "articles": [
    { "date": "2026-12-04", "important": false, "outlet": "뉴스코리아", "title": "기사 제목", "url": "https://…", "host": "newskorea.ne.kr" }
  ]
};
```

- `articles`는 날짜와 무관하게 넣어도 화면에서 **최신 날짜가 위로** 정렬됩니다.
- `important: true`인 기사는 `🔴 주요` 배지와 빨간 테두리로 강조되고, 화면 위 `주요만 보기` 칩으로 그것만 모아 볼 수 있습니다.
- 같은 날짜 안에서는 배열에 넣은 순서가 유지됩니다.
- 원본 기록은 Pickle의 `scheduled-actions/📰-국방과학연구소-기사-모니터링/notes.md`이며, 모니터링이 새 기사를 기록할 때 이 파일과 함께 갱신합니다.

## 배포

GitHub Pages · `main` 브랜치 · `/ (root)` · 저장소는 공개(Public)입니다.
