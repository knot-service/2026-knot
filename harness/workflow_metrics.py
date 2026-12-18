"""AI 워크플로우(하네스) 측정기.

하네스를 바꾸기 전과 뒤를 같은 정의로 다시 잴 수 있게 세 가지 원자료를 읽는다.

- `prs`: PR 리드 타임. git만으로(스쿼시 커밋과 `refs/pull/<번호>/head`) 또는 `gh api`로 잰다.
- `sessions`: Claude Code 세션 기록(`~/.claude/projects/<프로젝트>/*.jsonl`). 사람이 보낸 메시지 수,
  활성 작업 시간, 도구 호출 수, 토큰을 브랜치별로 모은다. 대화 원문은 출력하지 않는다.
- `runs`: knot-feature 실행 기록(`feature_pipeline.py metrics --append`가 남긴 JSONL).

측정 정의와 해석 규칙의 정본은 `.agents/skills/knot-workflow-metrics/SKILL.md`다.
표준 라이브러리만 쓴다.
"""

from __future__ import annotations

import argparse
import json
import re
import statistics
import subprocess
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable

ROOT = Path(__file__).resolve().parents[1]
TEAM_FILE = ROOT / "harness" / "team.json"
PIPELINE_MARKER = "## 노션 변경 사항"
RUN_RECORD_PREFIX = "<!-- knot-harness-run "
SQUASH_TITLE = re.compile(r"\(#(\d+)\)\s*$")
MERGE_TITLE = re.compile(r"^Merge pull request #(\d+) ")
NOREPLY = re.compile(r"^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$")
AREA_TITLE = re.compile(r"^\[(FE|BE)\]")
DEFAULT_GAP_MINUTES = 15


# ---------------------------------------------------------------- 공통 통계


def parse_time(value: str) -> datetime:
    """ISO 8601 문자열을 UTC aware datetime으로 바꾼다. 끝의 Z도 받는다."""
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    parsed = datetime.fromisoformat(text)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def hours_between(start: datetime | None, end: datetime | None) -> float | None:
    if start is None or end is None:
        return None
    return (end - start).total_seconds() / 3600


def percentile(values: list[float], q: float) -> float | None:
    """선형 보간 백분위수. q는 0~100."""
    if not values:
        return None
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    rank = (len(ordered) - 1) * q / 100
    low = int(rank)
    high = min(low + 1, len(ordered) - 1)
    return ordered[low] + (ordered[high] - ordered[low]) * (rank - low)


def summarize(values: Iterable[float | None]) -> dict[str, Any]:
    present = [value for value in values if value is not None]
    if not present:
        return {"n": 0, "median": None, "p90": None, "mean": None}
    return {
        "n": len(present),
        "median": round(statistics.median(present), 2),
        "p90": round(percentile(present, 90), 2),
        "mean": round(statistics.fmean(present), 2),
    }


def share(flags: Iterable[bool | None]) -> dict[str, Any]:
    present = [flag for flag in flags if flag is not None]
    if not present:
        return {"n": 0, "count": 0, "ratio": None}
    count = sum(1 for flag in present if flag)
    return {"n": len(present), "count": count, "ratio": round(count / len(present), 3)}


def change(before: float | None, after: float | None) -> float | None:
    """before 대비 after 변화율. -0.68은 68% 감소다."""
    if before in (None, 0) or after is None:
        return None
    return round((after - before) / before, 3)


# ---------------------------------------------------------------- 팀과 작성자


def load_logins() -> set[str]:
    if not TEAM_FILE.is_file():
        return set()
    team = json.loads(TEAM_FILE.read_text(encoding="utf-8"))
    return {member["github"] for member in team.get("members", []) if member.get("github")}


def resolve_login(name: str, email: str, aliases: dict[str, str], logins: set[str]) -> str:
    """git 작성자를 GitHub 계정으로 맞춘다. 별칭, noreply 주소, 팀 명단 순서로 찾는다."""
    for key in (email, name):
        if key in aliases:
            return aliases[key]
    matched = NOREPLY.match(email)
    if matched:
        return matched.group(1)
    local = email.split("@", 1)[0]
    if local in logins:
        return local
    if name in logins:
        return name
    return name


def parse_aliases(values: list[str] | None) -> dict[str, str]:
    aliases: dict[str, str] = {}
    for value in values or []:
        if "=" not in value:
            raise SystemExit(f"--alias must be NAME_OR_EMAIL=login: {value}")
        key, login = value.split("=", 1)
        aliases[key.strip()] = login.strip()
    return aliases


# ---------------------------------------------------------------- PR 원자료: git


def _git(repo: Path, *args: str) -> str:
    return subprocess.run(
        ["git", "-C", str(repo), *args], check=True, capture_output=True, text=True
    ).stdout


def collect_prs_from_git(
    repo: Path, base: str, pull_ref_prefix: str, aliases: dict[str, str]
) -> list[dict[str, Any]]:
    """base 브랜치의 first-parent 이력에서 PR 하나당 레코드 하나를 만든다.

    제목 끝이 `(#번호)`인 커밋(스쿼시 머지이거나 PR 제목을 쓴 머지 커밋)과
    `Merge pull request #번호` 머지 커밋을 PR 하나로 본다. 머지 커밋이면 두 번째 부모가 PR head다.
    머지 시각은 커밋 시각(committer date)이다. 첫 커밋 시각은 `refs/pull/<번호>/head`에서
    머지 직전 base에 없던 커밋의 작성 시각(author date) 중 가장 이른 값이다. GitHub는 스쿼시
    커밋 본문에 PR 본문을 넣으므로 하네스 표식(「노션 변경 사항」)도 git만으로 읽힌다.
    PR 생성 시각은 git에 없으므로 `created_at`은 비워 둔다.
    """
    logins = load_logins()
    separator = "\x1e"
    log = _git(
        repo,
        "log",
        base,
        "--first-parent",
        f"--format={separator}%H%x1f%P%x1f%an%x1f%ae%x1f%cI%x1f%s%x1f%b",
    )
    records: list[dict[str, Any]] = []
    for chunk in log.split(separator):
        if not chunk.strip():
            continue
        sha, parents, name, email, committed, subject, body = chunk.split("\x1f", 6)
        parent_list = parents.split()
        number = None
        squash = SQUASH_TITLE.search(subject)
        merge = MERGE_TITLE.match(subject)
        if squash:
            number = int(squash.group(1))
        elif merge and len(parent_list) == 2:
            number = int(merge.group(1))
        if number is None:
            continue
        first_commit = _first_commit_time(repo, sha, parent_list, f"{pull_ref_prefix}{number}/head")
        area = AREA_TITLE.match(subject)
        records.append(
            {
                "number": number,
                "title": subject.strip(),
                "area": {"FE": "frontend", "BE": "backend"}.get(area.group(1)) if area else None,
                "author": resolve_login(name, email, aliases, logins),
                "created_at": None,
                "first_commit_at": first_commit.isoformat() if first_commit else None,
                "merged_at": parse_time(committed).isoformat(),
                "pipeline": PIPELINE_MARKER in body,
                "run_record": _run_record(body),
                "size": _size(repo, sha, parent_list),
            }
        )
    records.sort(key=lambda record: record["merged_at"])
    return records


def _first_commit_time(
    repo: Path, sha: str, parents: list[str], pull_ref: str
) -> datetime | None:
    head = pull_ref
    if len(parents) == 2:
        head = parents[1]
    else:
        probe = subprocess.run(
            ["git", "-C", str(repo), "rev-parse", "--verify", "--quiet", pull_ref],
            capture_output=True,
            text=True,
        )
        if probe.returncode != 0:
            return None
    times = _git(repo, "log", "--format=%aI", f"{parents[0]}..{head}").split()
    if not times:
        return None
    return min(parse_time(value) for value in times)


def _size(repo: Path, sha: str, parents: list[str]) -> int:
    numstat = _git(repo, "diff", "--numstat", parents[0], sha)
    total = 0
    for line in numstat.splitlines():
        added, deleted, _ = line.split("\t", 2)
        if added.isdigit() and deleted.isdigit():
            total += int(added) + int(deleted)
    return total


def _run_record(body: str) -> dict[str, Any] | None:
    """PR 본문의 `<!-- knot-harness-run {...} -->` 실행 기록을 읽는다."""
    start = body.find(RUN_RECORD_PREFIX)
    if start < 0:
        return None
    end = body.find("-->", start)
    if end < 0:
        return None
    try:
        return json.loads(body[start + len(RUN_RECORD_PREFIX) : end].strip())
    except json.JSONDecodeError:
        return None


# ---------------------------------------------------------------- PR 원자료: gh api


def collect_prs_from_gh(repo: str, base: str, aliases: dict[str, str]) -> list[dict[str, Any]]:
    """`gh api` REST로 머지된 PR을 모은다. PR 생성 시각과 본문을 그대로 쓴다."""
    records: list[dict[str, Any]] = []
    page = 1
    while True:
        output = subprocess.run(
            [
                "gh",
                "api",
                f"repos/{repo}/pulls?state=closed&base={base}&per_page=100&page={page}",
            ],
            check=True,
            capture_output=True,
            text=True,
        ).stdout
        items = json.loads(output)
        if not items:
            break
        for item in items:
            if not item.get("merged_at"):
                continue
            body = item.get("body") or ""
            title = item.get("title") or ""
            area = AREA_TITLE.match(title)
            login = (item.get("user") or {}).get("login", "")
            records.append(
                {
                    "number": item["number"],
                    "title": title,
                    "area": {"FE": "frontend", "BE": "backend"}.get(area.group(1)) if area else None,
                    "author": aliases.get(login, login),
                    "created_at": parse_time(item["created_at"]).isoformat(),
                    "first_commit_at": None,
                    "merged_at": parse_time(item["merged_at"]).isoformat(),
                    "pipeline": PIPELINE_MARKER in body,
                    "run_record": _run_record(body),
                    "size": None,
                }
            )
        page += 1
    records.sort(key=lambda record: record["merged_at"])
    return records


# ---------------------------------------------------------------- PR 집계


def _record_hours(record: dict[str, Any]) -> dict[str, float | None]:
    merged = parse_time(record["merged_at"])
    first = parse_time(record["first_commit_at"]) if record.get("first_commit_at") else None
    created = parse_time(record["created_at"]) if record.get("created_at") else None
    return {
        "first_commit_to_merge": hours_between(first, merged),
        "created_to_merge": hours_between(created, merged),
    }


def summarize_prs(records: list[dict[str, Any]]) -> dict[str, Any]:
    hours = [_record_hours(record) for record in records]
    lead = [item["first_commit_to_merge"] for item in hours]
    created = [item["created_to_merge"] for item in hours]
    return {
        "prs": len(records),
        "first_commit_to_merge_hours": summarize(lead),
        "created_to_merge_hours": summarize(created),
        "merged_within_3h": share(None if value is None else value <= 3 for value in lead),
        "merged_within_24h": share(None if value is None else value <= 24 for value in lead),
        "size_lines": summarize(record.get("size") for record in records),
        "pipeline_marker": share(record.get("pipeline") for record in records),
        "run_records": sum(1 for record in records if record.get("run_record")),
    }


def filter_prs(
    records: list[dict[str, Any]],
    since: datetime | None,
    until: datetime | None,
    exclude: set[str],
) -> list[dict[str, Any]]:
    selected = []
    for record in records:
        merged = parse_time(record["merged_at"])
        if since and merged < since:
            continue
        if until and merged >= until:
            continue
        if record.get("author") in exclude:
            continue
        selected.append(record)
    return selected


def compare_prs(
    records: list[dict[str, Any]],
    since: datetime | None,
    cutoff: datetime,
    until: datetime | None,
    exclude: set[str],
) -> dict[str, Any]:
    """기준 시점 앞뒤로 나눠 같은 정의로 집계한다."""
    before = filter_prs(records, since, cutoff, exclude)
    after = filter_prs(records, cutoff, until, exclude)
    before_summary = summarize_prs(before)
    after_summary = summarize_prs(after)
    lead_before = before_summary["first_commit_to_merge_hours"]["median"]
    lead_after = after_summary["first_commit_to_merge_hours"]["median"]
    created_before = before_summary["created_to_merge_hours"]["median"]
    created_after = after_summary["created_to_merge_hours"]["median"]
    by_author: dict[str, dict[str, Any]] = {}
    for author in sorted({record["author"] for record in before + after}):
        mine_before = [r for r in before if r["author"] == author]
        mine_after = [r for r in after if r["author"] == author]
        a = summarize(_record_hours(r)["first_commit_to_merge"] for r in mine_before)
        b = summarize(_record_hours(r)["first_commit_to_merge"] for r in mine_after)
        by_author[author] = {"before": a, "after": b, "change": change(a["median"], b["median"])}
    return {
        "window": {
            "since": since.isoformat() if since else None,
            "cutoff": cutoff.isoformat(),
            "until": until.isoformat() if until else None,
            "excluded_authors": sorted(exclude),
        },
        "before": before_summary,
        "after": after_summary,
        "change": {
            "first_commit_to_merge_median": change(lead_before, lead_after),
            "created_to_merge_median": change(created_before, created_after),
        },
        "by_author": by_author,
        "weekly": weekly_medians(filter_prs(records, since, until, exclude)),
        "after_pipeline_split": {
            "with_marker": summarize_prs([r for r in after if r.get("pipeline")]),
            "without_marker": summarize_prs([r for r in after if not r.get("pipeline")]),
        },
    }


def weekly_medians(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """머지 주(월요일 시작, UTC)별 첫 커밋부터 머지까지 중앙값. 도입 전 추세를 보려고 쓴다."""
    buckets: dict[str, list[float]] = defaultdict(list)
    for record in records:
        value = _record_hours(record)["first_commit_to_merge"]
        if value is None:
            continue
        merged = parse_time(record["merged_at"])
        monday = (merged - timedelta(days=merged.weekday())).date().isoformat()
        buckets[monday].append(value)
    return [
        {"week": week, "n": len(values), "median": round(statistics.median(values), 2)}
        for week, values in sorted(buckets.items())
    ]


# ---------------------------------------------------------------- 세션 기록


def _is_human_prompt(entry: dict[str, Any]) -> bool:
    """사람이 직접 보낸 메시지만 센다. 도구 결과, 메타, 슬래시 명령 출력은 뺀다."""
    if entry.get("type") != "user" or entry.get("isMeta") or entry.get("isSidechain"):
        return False
    content = (entry.get("message") or {}).get("content")
    if isinstance(content, str):
        text = content.strip()
    elif isinstance(content, list):
        if any(isinstance(part, dict) and part.get("type") == "tool_result" for part in content):
            return False
        text = " ".join(
            part.get("text", "") for part in content if isinstance(part, dict) and part.get("type") == "text"
        ).strip()
    else:
        return False
    if not text:
        return False
    return not text.startswith(("<local-command", "<command-name>", "<command-message>", "Caveat:"))


def analyze_session(path: Path, gap_minutes: int = DEFAULT_GAP_MINUTES) -> dict[str, Any]:
    """세션 기록 하나를 숫자로만 요약한다. 원문은 담지 않는다."""
    times: list[datetime] = []
    branches: dict[str, int] = defaultdict(int)
    human = 0
    tool_calls = 0
    usage_by_message: dict[str, dict[str, int]] = {}
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        try:
            entry = json.loads(line)
        except json.JSONDecodeError:
            continue
        if not isinstance(entry, dict):
            continue
        stamp = entry.get("timestamp")
        if isinstance(stamp, str):
            try:
                times.append(parse_time(stamp))
            except ValueError:
                pass
        branch = entry.get("gitBranch")
        if isinstance(branch, str) and branch:
            branches[branch] += 1
        if _is_human_prompt(entry):
            human += 1
        message = entry.get("message")
        if entry.get("type") == "assistant" and isinstance(message, dict):
            for part in message.get("content") or []:
                if isinstance(part, dict) and part.get("type") == "tool_use":
                    tool_calls += 1
            usage = message.get("usage")
            if isinstance(usage, dict):
                # 한 응답이 여러 줄로 나뉘어 같은 usage가 반복되므로 메시지 id로 한 번만 센다.
                key = message.get("id") or entry.get("uuid") or str(len(usage_by_message))
                usage_by_message[key] = {
                    name: int(usage.get(name) or 0)
                    for name in (
                        "input_tokens",
                        "output_tokens",
                        "cache_creation_input_tokens",
                        "cache_read_input_tokens",
                    )
                }
    times.sort()
    active = 0.0
    gap = timedelta(minutes=gap_minutes)
    for earlier, later in zip(times, times[1:]):
        if later - earlier <= gap:
            active += (later - earlier).total_seconds()
    tokens = defaultdict(int)
    for usage in usage_by_message.values():
        for name, value in usage.items():
            tokens[name] += value
    main_branch = max(branches, key=branches.get) if branches else None
    return {
        "session": path.stem,
        "branch": main_branch,
        "started_at": times[0].isoformat() if times else None,
        "ended_at": times[-1].isoformat() if times else None,
        "human_messages": human,
        "active_minutes": round(active / 60, 1),
        "tool_calls": tool_calls,
        "assistant_turns": len(usage_by_message),
        "tokens": dict(tokens),
    }


def summarize_sessions(sessions: list[dict[str, Any]]) -> dict[str, Any]:
    by_branch: dict[str, dict[str, Any]] = {}
    for session in sessions:
        branch = session.get("branch") or "(브랜치 없음)"
        bucket = by_branch.setdefault(
            branch,
            {"sessions": 0, "human_messages": 0, "active_minutes": 0.0, "tool_calls": 0, "tokens": 0},
        )
        bucket["sessions"] += 1
        bucket["human_messages"] += session["human_messages"]
        bucket["active_minutes"] = round(bucket["active_minutes"] + session["active_minutes"], 1)
        bucket["tool_calls"] += session["tool_calls"]
        bucket["tokens"] += sum(session["tokens"].values())
    work = [value for key, value in by_branch.items() if key not in ("main", "develop", "(브랜치 없음)")]
    return {
        "sessions": len(sessions),
        "branches": len(work),
        "per_branch": {
            "human_messages": summarize(item["human_messages"] for item in work),
            "active_minutes": summarize(item["active_minutes"] for item in work),
            "tool_calls": summarize(item["tool_calls"] for item in work),
            "tokens": summarize(item["tokens"] for item in work),
        },
        "by_branch": by_branch,
    }


# ---------------------------------------------------------------- knot-feature 실행 기록


def summarize_runs(records: list[dict[str, Any]]) -> dict[str, Any]:
    finished = [record for record in records if record.get("outcome")]
    return {
        "runs": len(records),
        "outcomes": dict(sorted(_count(record.get("outcome") for record in records).items())),
        "wall_minutes": summarize(record.get("wall_minutes") for record in finished),
        "steps": summarize(record.get("steps") for record in records),
        "user_inputs": summarize(record.get("user_inputs") for record in records),
        "repeated_calls": summarize(record.get("repeated_calls") for record in records),
        "contract_retries": summarize(record.get("contract_retries") for record in records),
        "test_fix_attempts": summarize(record.get("test_fix_attempts") for record in records),
        "first_pass": share(
            None if record.get("first_pass") is None else bool(record.get("first_pass"))
            for record in records
        ),
    }


def _count(values: Iterable[Any]) -> dict[str, int]:
    counts: dict[str, int] = defaultdict(int)
    for value in values:
        counts[str(value)] += 1
    return counts


# ---------------------------------------------------------------- 출력


def _fmt_hours(value: float | None) -> str:
    return "-" if value is None else f"{value:.1f}시간"


def _fmt_ratio(value: dict[str, Any]) -> str:
    if value["ratio"] is None:
        return "-"
    return f"{value['ratio'] * 100:.0f}% ({value['count']}/{value['n']})"


def _fmt_change(value: float | None) -> str:
    if value is None:
        return "-"
    if value < 0:
        return f"{-value * 100:.0f}% 감소"
    return f"{value * 100:.0f}% 증가"


def render_pr_markdown(report: dict[str, Any]) -> str:
    before, after = report["before"], report["after"]
    window = report["window"]
    lines = [
        "## PR 리드 타임",
        "",
        f"- 기준 시점: {window['cutoff']}",
        f"- 도입 전: {window['since'] or '처음'}부터, 도입 후: {window['until'] or '마지막'}까지",
        f"- 제외한 작성자: {', '.join(window['excluded_authors']) or '없음'}",
        "",
        "| 지표 | 도입 전 | 도입 후 | 변화 |",
        "| --- | --- | --- | --- |",
        f"| 머지된 PR 수 | {before['prs']} | {after['prs']} | |",
    ]
    for key, label in (
        ("first_commit_to_merge_hours", "첫 커밋부터 머지까지 (중앙값)"),
        ("created_to_merge_hours", "PR 생성부터 머지까지 (중앙값)"),
    ):
        a, b = before[key]["median"], after[key]["median"]
        if a is None and b is None:
            continue
        lines.append(f"| {label} | {_fmt_hours(a)} | {_fmt_hours(b)} | {_fmt_change(change(a, b))} |")
    lines.extend(
        [
            "| 첫 커밋부터 머지까지 (p90) | "
            f"{_fmt_hours(before['first_commit_to_merge_hours']['p90'])} | "
            f"{_fmt_hours(after['first_commit_to_merge_hours']['p90'])} | "
            f"{_fmt_change(change(before['first_commit_to_merge_hours']['p90'], after['first_commit_to_merge_hours']['p90']))} |",
            f"| 3시간 안에 머지 | {_fmt_ratio(before['merged_within_3h'])} | {_fmt_ratio(after['merged_within_3h'])} | |",
            f"| 24시간 안에 머지 | {_fmt_ratio(before['merged_within_24h'])} | {_fmt_ratio(after['merged_within_24h'])} | |",
            f"| 하네스 표식(노션 변경 사항)이 있는 PR | {_fmt_ratio(before['pipeline_marker'])} | {_fmt_ratio(after['pipeline_marker'])} | |",
            f"| PR 크기 (추가+삭제 줄, 중앙값) | {before['size_lines']['median'] or '-'} | {after['size_lines']['median'] or '-'} | |",
            "",
            "### 작성자별 첫 커밋부터 머지까지 (중앙값)",
            "",
            "| 작성자 | 도입 전 | 도입 후 | 변화 |",
            "| --- | --- | --- | --- |",
        ]
    )
    for author, item in report["by_author"].items():
        lines.append(
            f"| {author} | {_fmt_hours(item['before']['median'])} ({item['before']['n']}) | "
            f"{_fmt_hours(item['after']['median'])} ({item['after']['n']}) | {_fmt_change(item['change'])} |"
        )
    lines.extend(["", "### 주별 중앙값 (첫 커밋부터 머지까지)", "", "| 주 시작 | PR 수 | 중앙값 |", "| --- | --- | --- |"])
    for week in report["weekly"]:
        lines.append(f"| {week['week']} | {week['n']} | {_fmt_hours(week['median'])} |")
    return "\n".join(lines) + "\n"


def _dump(payload: Any) -> None:
    print(json.dumps(payload, ensure_ascii=False, indent=2))


def _optional_time(value: str | None) -> datetime | None:
    return parse_time(value) if value else None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="knot AI 워크플로우 측정기")
    sub = parser.add_subparsers(dest="command", required=True)

    prs = sub.add_parser("prs", help="PR 리드 타임을 기준 시점 앞뒤로 비교")
    prs.add_argument("--source", choices=("git", "gh"), default="git")
    prs.add_argument("--repo-dir", default=str(ROOT), help="git 원자료 저장소 경로")
    prs.add_argument("--repo", help="gh 원자료 OWNER/REPO")
    prs.add_argument("--base", default="origin/develop", help="git: 브랜치 ref, gh: base 브랜치 이름")
    prs.add_argument("--pull-ref-prefix", default="refs/pull/", help="PR head ref 접두어")
    prs.add_argument("--cutoff", required=True, help="기준 시점(ISO 8601)")
    prs.add_argument("--since")
    prs.add_argument("--until")
    prs.add_argument("--exclude", action="append", default=[], help="제외할 GitHub 계정")
    prs.add_argument("--alias", action="append", help="git 작성자 이름이나 메일=GitHub 계정")
    prs.add_argument("--records", help="PR 레코드를 이 JSON 파일에 저장")
    prs.add_argument("--format", choices=("json", "md"), default="json")

    sessions = sub.add_parser("sessions", help="Claude Code 세션 기록 요약")
    sessions.add_argument("paths", nargs="+", help="세션 jsonl 파일이나 디렉터리")
    sessions.add_argument("--gap-minutes", type=int, default=DEFAULT_GAP_MINUTES)
    sessions.add_argument("--branch-prefix", action="append", help="이 접두어 브랜치만")

    runs = sub.add_parser("runs", help="knot-feature 실행 기록 요약")
    runs.add_argument("log", help="실행 기록 JSONL, 또는 `prs --records`로 저장한 PR 레코드 JSON")

    args = parser.parse_args(argv)

    if args.command == "prs":
        aliases = parse_aliases(args.alias)
        if args.source == "git":
            records = collect_prs_from_git(Path(args.repo_dir), args.base, args.pull_ref_prefix, aliases)
        else:
            if not args.repo:
                parser.error("--repo is required with --source gh")
            records = collect_prs_from_gh(args.repo, args.base, aliases)
        if args.records:
            Path(args.records).write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
        report = compare_prs(
            records,
            _optional_time(args.since),
            parse_time(args.cutoff),
            _optional_time(args.until),
            set(args.exclude),
        )
        if args.format == "md":
            sys.stdout.write(render_pr_markdown(report))
        else:
            _dump(report)
        return 0

    if args.command == "sessions":
        files: list[Path] = []
        for raw in args.paths:
            path = Path(raw).expanduser()
            files.extend(sorted(path.glob("*.jsonl")) if path.is_dir() else [path])
        analyzed = [analyze_session(path, args.gap_minutes) for path in files]
        if args.branch_prefix:
            analyzed = [
                item for item in analyzed if item["branch"] and item["branch"].startswith(tuple(args.branch_prefix))
            ]
        _dump(summarize_sessions(analyzed))
        return 0

    _dump(summarize_runs(load_run_records(Path(args.log).expanduser())))
    return 0


def load_run_records(path: Path) -> list[dict[str, Any]]:
    """JSONL 실행 기록이나 PR 레코드 배열에서 실행 기록만 꺼낸다."""
    text = path.read_text(encoding="utf-8")
    stripped = text.lstrip()
    if stripped.startswith("["):
        return [item["run_record"] for item in json.loads(stripped) if item.get("run_record")]
    return [json.loads(line) for line in text.splitlines() if line.strip()]


if __name__ == "__main__":
    raise SystemExit(main())
