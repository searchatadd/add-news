#!/usr/bin/env python3
"""국방과학연구소 기사 모니터링 notes.md → data.js 동기화 도구.

사용법:
    python3 sync.py /path/to/notes.md

- notes.md 의 `last_checked:` 와 `- YYYY-MM-DD | [주요 또는 참고] | 언론사 | 제목 | URL` 줄을 읽어
  data.js 를 다시 씁니다(최신 날짜가 위로).
- 중요도 태그는 `[주요]` → `important: true`, `[참고]` 또는 태그 없음 → `important: false`.
- 내용이 실제로 바뀐 경우에만 파일을 쓰고, index.html 의 `data.js?v=N` 숫자를 올려
  브라우저 캐시(약 10분) 없이 바로 반영되게 합니다.
- 바뀐 기사 수를 표준출력으로 알려 줍니다.
"""
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
# - 날짜 | 언론사 | 제목 | URL            (태그 없음 → 참고)
# - 날짜 | [주요] | 언론사 | 제목 | URL
LINE = re.compile(
    r"^-\s*(\d{4}-\d{2}-\d{2})\s*\|\s*(?:\[(주요|참고)\]\s*\|\s*)?"
    r"(?:\[([^\]|]+?)\]\s*\|\s*)?"
    r"([^|]+?)\s*\|\s*(.+?)\s*\|\s*(\S+)\s*$"
)


def host_of(url: str) -> str:
    m = re.match(r"^[a-zA-Z]+://([^/]+)", url)
    return m.group(1).replace("www.", "", 1) if m else ""


def parse(path: pathlib.Path):
    text = path.read_text(encoding="utf-8")
    m = re.search(r"last_checked:\s*(\S+)", text)
    last_checked = m.group(1) if m else ""
    items, seen = [], set()
    for line in text.splitlines():
        mm = LINE.match(line.strip())
        if not mm:
            continue
        date, tag, topic, outlet, title, url = mm.groups()
        if url in seen:          # 같은 링크는 한 번만
            continue
        seen.add(url)
        item = {"date": date, "important": tag == "주요", "outlet": outlet,
                "title": title, "url": url, "host": host_of(url)}
        if topic:
            item["topic"] = topic.strip()
        items.append(item)
    items.sort(key=lambda a: a["date"], reverse=True)   # 안정 정렬: 같은 날은 기록 순서
    return last_checked, items


def render(last_checked: str, items) -> str:
    """data.js 본문. important 키를 항상 넣어 화면 쪽에서 기본값 없이 읽게 한다."""
    out = [
        "/* ADD 기사 모니터링 데이터 — sync.py 가 notes.md 에서 생성합니다. */",
        "/* 손으로 고쳐도 되지만, 다음 동기화 때 덮어써집니다. */",
        "window.ADD_NEWS = {",
        '  "last_checked": %s,' % json.dumps(last_checked, ensure_ascii=False),
        '  "articles": [',
    ]
    for i, a in enumerate(items):
        out.append("    " + json.dumps(a, ensure_ascii=False) + ("," if i < len(items) - 1 else ""))
    out += ["  ]", "};", ""]
    return "\n".join(out)


def bump_version(index: pathlib.Path, token: str):
    text = index.read_text(encoding="utf-8")
    m = re.search(r"\b%s\?v=(\d+)" % re.escape(token), text)
    if not m:
        return None
    nxt = m.group(1) and int(m.group(1)) + 1
    text = re.sub(r"\b%s\?v=\d+" % re.escape(token), "%s?v=%d" % (token, nxt), text)
    index.write_text(text, encoding="utf-8")
    return nxt


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    src = pathlib.Path(sys.argv[1])
    last_checked, items = parse(src)
    if not items:
        print("기사 항목을 찾지 못했습니다:", src)
        return 1

    data = HERE / "data.js"
    new = render(last_checked, items)
    old = data.read_text(encoding="utf-8") if data.exists() else ""
    if new == old:
        print("변경 없음 — %d건, 마지막 확인 %s" % (len(items), last_checked))
        return 0

    data.write_text(new, encoding="utf-8")
    ver = bump_version(HERE / "index.html", "data.js")
    print("data.js 갱신 — %d건(주요 %d건), 마지막 확인 %s%s" %
          (len(items), sum(1 for a in items if a["important"]), last_checked,
           " (data.js?v=%d)" % ver if ver else ""))
    print("이제 commit & push 하세요.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
