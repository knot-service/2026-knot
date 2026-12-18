"""knot-feature 입구 스킬이 쓰는 결정적 검증기.

서브 에이전트가 돌려주는 반환 규약 JSON과 입구가 관리하는 상태 파일을 검증하고,
`changed` 목록을 이슈와 PR의 「노션 변경 사항」 Markdown으로 렌더링한다.
정본 규칙은 `.agents/skills/knot-feature/references/return-contract.md`다.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

STATUSES = ("done", "needs_user_input", "blocked")
KINDS = ("notion", "figma", "issue", "pr")
KIND_LABELS = {"notion": "노션", "figma": "Figma", "issue": "이슈", "pr": "PR"}
AGENTS = (
    "기능 요구사항",
    "도메인 규칙",
    "API 명세",
    "디자인",
    "QA 시트",
    "이슈",
    "FE 구현 하네스",
    "BE 구현 하네스",
)
PROPOSE_MESSAGE = "기존과 대조해 제안해라"
UPDATE_MESSAGE = "기존과 대조해 업데이트해라"
MESSAGES = (
    PROPOSE_MESSAGE,
    UPDATE_MESSAGE,
    "업데이트해라",
    "시나리오 뽑아 업데이트해라",
    "이슈 생성해",
    "구현해라",
)
AREAS = ("frontend", "backend", "both")
DONE_CONDITIONS = ("issue", "development")
PLAN_CONFIRMATION_STATUSES = ("pending", "confirmed", "rejected", "not_needed")
UNCONFIRMED_STATUSES = ("pending", "rejected")
NOTION_CHANGES_TITLE = "노션 변경 사항"
RUN_OUTCOMES = ("done", "needs_user_input", "blocked", "stopped")
RUN_COUNTERS = ("contract_retries", "test_fix_attempts")
RUN_RECORD_VERSION = 1
RUN_RECORD_PREFIX = "<!-- knot-harness-run "


def _is_nonblank_string(value: Any) -> bool:
    return isinstance(value, str) and value.strip() != ""


def _is_url(value: Any) -> bool:
    return _is_nonblank_string(value) and value.startswith(("http://", "https://"))


def _is_iso_time(value: Any) -> bool:
    if not _is_nonblank_string(value):
        return False
    try:
        _parse_time(value)
    except ValueError:
        return False
    return True


def _parse_time(value: str) -> datetime:
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    parsed = datetime.fromisoformat(text)
    if parsed.tzinfo is None:
        raise ValueError("time must include a UTC offset")
    return parsed.astimezone(timezone.utc)


def _optional_time(container: dict[str, Any], key: str, prefix: str, errors: list[str]) -> None:
    if key in container and container[key] is not None and not _is_iso_time(container[key]):
        errors.append(f"{prefix}{key} must be an ISO 8601 time with offset")


def _string_list(value: Any, field: str, errors: list[str]) -> None:
    if not isinstance(value, list):
        errors.append(f"{field} must be a list")
        return
    for index, item in enumerate(value):
        if not _is_nonblank_string(item):
            errors.append(f"{field}[{index}] must be a non-blank string")


def validate_changed(changed: Any, field: str = "changed") -> list[str]:
    errors: list[str] = []
    if not isinstance(changed, list):
        return [f"{field} must be a list"]
    for index, item in enumerate(changed):
        prefix = f"{field}[{index}]"
        if not isinstance(item, dict):
            errors.append(f"{prefix} must be an object")
            continue
        if item.get("kind") not in KINDS:
            errors.append(f"{prefix}.kind must be one of {', '.join(KINDS)}")
        if not _is_url(item.get("url")):
            errors.append(f"{prefix}.url must be an http(s) URL")
        if not _is_nonblank_string(item.get("summary")):
            errors.append(f"{prefix}.summary must be a non-blank string")
    return errors


def validate_result(result: Any, field: str = "result") -> list[str]:
    """서브 에이전트 반환값 하나를 검증한다."""
    if not isinstance(result, dict):
        return [f"{field} must be an object"]
    errors: list[str] = []
    status = result.get("status")
    if status not in STATUSES:
        errors.append(f"{field}.status must be one of {', '.join(STATUSES)}")
    errors.extend(validate_changed(result.get("changed", []), f"{field}.changed"))
    next_items = result.get("next", [])
    if not isinstance(next_items, list):
        errors.append(f"{field}.next must be a list")
    else:
        for index, item in enumerate(next_items):
            prefix = f"{field}.next[{index}]"
            if not isinstance(item, dict):
                errors.append(f"{prefix} must be an object")
                continue
            if item.get("agent") not in AGENTS:
                errors.append(f"{prefix}.agent must be one of {', '.join(AGENTS)}")
            if item.get("message") not in MESSAGES:
                errors.append(f"{prefix}.message must be one of {', '.join(MESSAGES)}")
    question = result.get("question", "")
    if question is not None and not isinstance(question, str):
        errors.append(f"{field}.question must be a string")
    if status in ("needs_user_input", "blocked") and not _is_nonblank_string(question):
        errors.append(f"{field}.question is required when status is {status}")
    _string_list(result.get("side_effects", []), f"{field}.side_effects", errors)
    return errors


def validate_state(state: Any, plan_confirmers: list[str] | None = None) -> list[str]:
    """입구가 관리하는 상태 파일을 검증한다."""
    if not isinstance(state, dict):
        return ["state must be an object"]
    errors: list[str] = []
    if not _is_nonblank_string(state.get("request")):
        errors.append("request must be a non-blank string")
    existing = state.get("existing_issue_url")
    if existing is not None and not _is_url(existing):
        errors.append("existing_issue_url must be null or an http(s) URL")
    if state.get("area") not in AREAS:
        errors.append(f"area must be one of {', '.join(AREAS)}")
    if state.get("done_condition") not in DONE_CONDITIONS:
        errors.append(f"done_condition must be one of {', '.join(DONE_CONDITIONS)}")
    if not isinstance(state.get("remote_write_authorized", False), bool):
        errors.append("remote_write_authorized must be a boolean")
    answers = state.get("answers", [])
    if not isinstance(answers, list):
        errors.append("answers must be a list")
    else:
        for index, item in enumerate(answers):
            prefix = f"answers[{index}]"
            if not isinstance(item, dict):
                errors.append(f"{prefix} must be an object")
                continue
            for key in ("to", "question", "answer"):
                if not _is_nonblank_string(item.get(key)):
                    errors.append(f"{prefix}.{key} must be a non-blank string")
    steps = state.get("steps", [])
    if not isinstance(steps, list):
        errors.append("steps must be a list")
    else:
        for index, step in enumerate(steps):
            prefix = f"steps[{index}]"
            if not isinstance(step, dict):
                errors.append(f"{prefix} must be an object")
                continue
            if step.get("agent") not in AGENTS:
                errors.append(f"{prefix}.agent must be one of {', '.join(AGENTS)}")
            if step.get("message") not in MESSAGES:
                errors.append(f"{prefix}.message must be one of {', '.join(MESSAGES)}")
            errors.extend(validate_result(step.get("result"), f"{prefix}.result"))
            _optional_time(step, "started_at", f"{prefix}.", errors)
            _optional_time(step, "finished_at", f"{prefix}.", errors)
            if _is_iso_time(step.get("started_at")) and _is_iso_time(step.get("finished_at")):
                if _parse_time(step["finished_at"]) < _parse_time(step["started_at"]):
                    errors.append(f"{prefix}.finished_at must not be before started_at")
    for field in ("issues", "prs"):
        items = state.get(field, [])
        if not isinstance(items, list):
            errors.append(f"{field} must be a list")
            continue
        for index, item in enumerate(items):
            prefix = f"{field}[{index}]"
            if not isinstance(item, dict):
                errors.append(f"{prefix} must be an object")
                continue
            if item.get("area") not in AREAS:
                errors.append(f"{prefix}.area must be one of {', '.join(AREAS)}")
            if not _is_url(item.get("url")):
                errors.append(f"{prefix}.url must be an http(s) URL")
            if field == "issues":
                number = item.get("number")
                if not isinstance(number, int) or isinstance(number, bool) or number <= 0:
                    errors.append(f"{prefix}.number must be a positive integer")
    implementer = state.get("implementer")
    if implementer is not None and not _is_nonblank_string(implementer):
        errors.append("implementer must be null or a GitHub login")
    if (state.get("issues") or state.get("prs")) and not _is_nonblank_string(implementer):
        errors.append("implementer is required before issues or prs are created")
    errors.extend(validate_plan_confirmation(state, plan_confirmers))
    errors.extend(validate_run(state))
    return errors


def validate_run(state: dict[str, Any]) -> list[str]:
    """측정용 선택 필드(`started_at`, `finished_at`, `outcome`, `run`)를 검증한다.

    없어도 통과한다. 있으면 형식이 맞아야 `metrics`가 같은 정의로 집계할 수 있다.
    """
    errors: list[str] = []
    _optional_time(state, "started_at", "", errors)
    _optional_time(state, "finished_at", "", errors)
    outcome = state.get("outcome")
    if outcome is not None and outcome not in RUN_OUTCOMES:
        errors.append(f"outcome must be one of {', '.join(RUN_OUTCOMES)}")
    run = state.get("run")
    if run is None:
        return errors
    if not isinstance(run, dict):
        return errors + ["run must be an object"]
    for key in RUN_COUNTERS:
        value = run.get(key, 0)
        if not isinstance(value, int) or isinstance(value, bool) or value < 0:
            errors.append(f"run.{key} must be a non-negative integer")
    return errors


def run_metrics(state: dict[str, Any], harness_version: str | None = None) -> dict[str, Any]:
    """상태 파일 하나를 실행 기록 한 줄로 요약한다.

    요청 원문, 질문과 답, 문서 링크는 담지 않고 숫자와 분류만 담는다. 정의의 정본은
    `.agents/skills/knot-workflow-metrics/references/definitions.md`다.
    """
    steps = [step for step in state.get("steps", []) if isinstance(step, dict)]
    seen: dict[tuple[str, str], int] = {}
    stage_minutes: dict[str, float] = {}
    starts: list[datetime] = []
    ends: list[datetime] = []
    user_inputs = 0
    blocked = 0
    for step in steps:
        key = (str(step.get("agent")), str(step.get("message")))
        seen[key] = seen.get(key, 0) + 1
        result = step.get("result") if isinstance(step.get("result"), dict) else {}
        if result.get("status") == "needs_user_input":
            user_inputs += 1
        if result.get("status") == "blocked":
            blocked += 1
        if _is_iso_time(step.get("started_at")):
            starts.append(_parse_time(step["started_at"]))
        if _is_iso_time(step.get("finished_at")):
            ends.append(_parse_time(step["finished_at"]))
        if _is_iso_time(step.get("started_at")) and _is_iso_time(step.get("finished_at")):
            minutes = (
                _parse_time(step["finished_at"]) - _parse_time(step["started_at"])
            ).total_seconds() / 60
            agent = str(step.get("agent"))
            stage_minutes[agent] = round(stage_minutes.get(agent, 0.0) + minutes, 1)
    # 같은 서브 에이전트를 같은 메시지로 다시 부른 횟수. 기능 제안 뒤 컨펌을 받고 다시 부르는
    # 「업데이트해라」는 메시지가 달라 여기에 들어가지 않는다.
    repeated_calls = sum(count - 1 for count in seen.values() if count > 1)
    if _is_iso_time(state.get("started_at")):
        starts.append(_parse_time(state["started_at"]))
    if _is_iso_time(state.get("finished_at")):
        ends.append(_parse_time(state["finished_at"]))
    wall_minutes = None
    if starts and ends:
        wall_minutes = round((max(ends) - min(starts)).total_seconds() / 60, 1)
    run = state.get("run") if isinstance(state.get("run"), dict) else {}
    contract_retries = int(run.get("contract_retries", 0) or 0)
    test_fix_attempts = int(run.get("test_fix_attempts", 0) or 0)
    changed: dict[str, int] = {}
    for item in collect_changed(state):
        kind = str(item.get("kind"))
        changed[kind] = changed.get(kind, 0) + 1
    outcome = state.get("outcome")
    confirmation = state.get("plan_confirmation") if isinstance(state.get("plan_confirmation"), dict) else {}
    return {
        "v": RUN_RECORD_VERSION,
        "harness": harness_version,
        "area": state.get("area"),
        "done_condition": state.get("done_condition"),
        "plan_change": confirmation.get("required"),
        "outcome": outcome,
        "started_at": min(starts).isoformat() if starts else None,
        "finished_at": max(ends).isoformat() if ends else None,
        "wall_minutes": wall_minutes,
        "stage_minutes": stage_minutes,
        "steps": len(steps),
        "user_inputs": user_inputs,
        "blocked_steps": blocked,
        "repeated_calls": repeated_calls,
        "contract_retries": contract_retries,
        "test_fix_attempts": test_fix_attempts,
        "first_pass": (
            None
            if outcome is None
            else outcome == "done" and repeated_calls == 0 and contract_retries == 0 and test_fix_attempts == 0
        ),
        "changed": changed,
        "issues": len(state.get("issues", []) or []),
        "prs": len(state.get("prs", []) or []),
    }


def render_run_record(record: dict[str, Any]) -> str:
    """PR 본문 끝에 붙이는 보이지 않는 실행 기록. `workflow_metrics.py prs`가 다시 읽는다."""
    payload = json.dumps(record, ensure_ascii=False, separators=(",", ":"))
    return f"{RUN_RECORD_PREFIX}{payload} -->\n"


def _harness_version() -> str | None:
    root = Path(__file__).resolve().parents[1]
    completed = subprocess.run(
        ["git", "-C", str(root), "log", "-1", "--format=%h", "--", "harness", ".agents", ".claude"],
        capture_output=True,
        text=True,
    )
    version = completed.stdout.strip()
    return version or None


def validate_plan_confirmation(
    state: dict[str, Any], plan_confirmers: list[str] | None = None
) -> list[str]:
    """기능 추가, 수정, 삭제는 1차 컨펌 전에 노션, Figma, 이슈, PR을 바꾸지 않는다.

    확정 전 제안은 노션 「기능 요구사항 검토」 DB의 제안 페이지(`proposal_url`)에만 있다.
    1차 컨펌의 근거는 제안 페이지의 확정 기록(`상태`, `컨펌한 사람`, `컨펌 날짜`)뿐이다.
    `plan_confirmers`를 주면 `confirmed_by`에 기획 컨펌 담당이 있는지도 본다.
    """
    confirmation = state.get("plan_confirmation")
    if confirmation is None:
        return []
    if not isinstance(confirmation, dict):
        return ["plan_confirmation must be an object"]
    errors: list[str] = []
    required = confirmation.get("required")
    status = confirmation.get("status")
    if not isinstance(required, bool):
        errors.append("plan_confirmation.required must be a boolean")
    if status not in PLAN_CONFIRMATION_STATUSES:
        errors.append(
            f"plan_confirmation.status must be one of {', '.join(PLAN_CONFIRMATION_STATUSES)}"
        )
    if required is True and status == "not_needed":
        errors.append("plan_confirmation.status cannot be not_needed when required is true")
    if required is False and status in ("pending", "confirmed", "rejected"):
        errors.append("plan_confirmation.status must be not_needed when required is false")
    if required is True and not _is_url(confirmation.get("proposal_url")):
        errors.append("plan_confirmation.proposal_url must be the 기능 요구사항 검토 page URL")
    if required is True:
        # 제안 페이지를 만든 뒤 다시 읽어 확인한 제안자와 검토자(GitHub 계정). 검토자 칸이 알림이다.
        if not _is_nonblank_string(confirmation.get("proposer")):
            errors.append("plan_confirmation.proposer is required: 제안 페이지 제안자를 채우고 확인한다")
        reviewers = confirmation.get("reviewers")
        if not isinstance(reviewers, list) or not reviewers:
            errors.append("plan_confirmation.reviewers is required: 제안 페이지 검토자를 채우고 확인한다")
        else:
            _string_list(reviewers, "plan_confirmation.reviewers", errors)
            if plan_confirmers is not None and not set(reviewers) & set(plan_confirmers):
                errors.append(
                    "plan_confirmation.reviewers must include a plan confirmer: "
                    f"{', '.join(plan_confirmers)}"
                )
    if status == "confirmed":
        confirmed_by = confirmation.get("confirmed_by")
        if not isinstance(confirmed_by, list) or not confirmed_by:
            errors.append("plan_confirmation.confirmed_by must be a non-empty list when confirmed")
        else:
            _string_list(confirmed_by, "plan_confirmation.confirmed_by", errors)
            if plan_confirmers is not None and not set(confirmed_by) & set(plan_confirmers):
                errors.append(
                    "plan_confirmation.confirmed_by must include a plan confirmer: "
                    f"{', '.join(plan_confirmers)}"
                )
        if not _is_nonblank_string(confirmation.get("confirmed_at")):
            errors.append("plan_confirmation.confirmed_at is required when confirmed (제안 페이지 컨펌 날짜)")
        if not _is_nonblank_string(confirmation.get("evidence")):
            errors.append("plan_confirmation.evidence is required when confirmed")
    if status in UNCONFIRMED_STATUSES:
        if collect_changed(state):
            errors.append(f"plan_confirmation is {status}: 1차 컨펌 전에는 노션과 Figma를 바꾸지 않는다")
        if state.get("issues") or state.get("prs"):
            errors.append(f"plan_confirmation is {status}: 1차 컨펌 전에는 이슈와 PR을 만들지 않는다")
        for index, step in enumerate(state.get("steps", [])):
            if isinstance(step, dict) and step.get("message") not in (None, PROPOSE_MESSAGE):
                errors.append(
                    f"steps[{index}] runs before 1차 컨펌: {status} 동안에는 「{PROPOSE_MESSAGE}」만 실행한다"
                )
    return errors


def collect_changed(state: dict[str, Any]) -> list[dict[str, Any]]:
    """상태 파일의 모든 단계 결과에서 changed 항목을 순서대로 모은다."""
    changed: list[dict[str, Any]] = []
    for step in state.get("steps", []):
        result = step.get("result") if isinstance(step, dict) else None
        if isinstance(result, dict):
            changed.extend(item for item in result.get("changed", []) if isinstance(item, dict))
    return changed


def render_notion_changes(changed: list[dict[str, Any]], for_issue: bool = False) -> str:
    """changed 목록을 「노션 변경 사항」 Markdown으로 만든다.

    PR 본문에서는 첫 번째 `##` 섹션으로, 이슈 본문에서는 세 섹션 규칙 때문에
    `##` 없이 굵은 글씨 제목으로 쓴다. 내용은 베끼지 않고 링크만 단다.
    PR 본문의 링크 목록은 길어서 본문을 가리므로 `<details>` 토글로 접고, 요약 줄에
    종류별 건수만 보여 준다. 이슈 본문은 그대로 펼쳐 둔다.
    """
    errors = validate_changed(changed)
    if errors:
        raise ValueError("; ".join(errors))
    title = f"**{NOTION_CHANGES_TITLE}**" if for_issue else f"## {NOTION_CHANGES_TITLE}"
    if not changed:
        return f"{title}\n\n- 없음\n"
    lines = [
        f"- {KIND_LABELS[item['kind']]}: [{item['summary'].strip()}]({item['url'].strip()})"
        for item in changed
    ]
    if for_issue:
        return f"{title}\n\n" + "\n".join(lines) + "\n"
    return f"{title}\n\n" + _wrap_in_toggle(changed, lines)


def _wrap_in_toggle(changed: list[dict[str, Any]], lines: list[str]) -> str:
    """PR 본문의 링크 목록을 접은 토글로 감싼다. 요약 줄에는 종류별 건수를 쓴다.

    GitHub는 `<details>` 안의 Markdown 목록을 앞뒤 빈 줄이 있어야 목록으로 그린다.
    """
    counts: dict[str, int] = {}
    for item in changed:
        label = KIND_LABELS[item["kind"]]
        counts[label] = counts.get(label, 0) + 1
    summary = ", ".join(f"{label} {count}건" for label, count in counts.items())
    return (
        "<details>\n"
        f"<summary>{summary} (눌러서 펼치기)</summary>\n\n"
        + "\n".join(lines)
        + "\n\n</details>\n"
    )


def _plan_confirmers() -> list[str]:
    from team_roles import load_team

    return list(load_team().get("plan_confirmers", []))


def _load(path: str) -> Any:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _report(errors: list[str], pretty: bool) -> int:
    payload = {"status": "pass" if not errors else "fail", "errors": errors}
    print(json.dumps(payload, ensure_ascii=False, indent=2 if pretty else None))
    return 0 if not errors else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Validate knot-feature results and state, and render 노션 변경 사항."
    )
    sub = parser.add_subparsers(dest="command", required=True)
    result_parser = sub.add_parser("result", help="서브 에이전트 반환값 JSON 검증")
    result_parser.add_argument("file")
    result_parser.add_argument("--pretty", action="store_true")
    state_parser = sub.add_parser("state", help="상태 파일 JSON 검증")
    state_parser.add_argument("file")
    state_parser.add_argument("--pretty", action="store_true")
    render_parser = sub.add_parser("render", help="상태 파일 또는 반환값의 changed를 Markdown으로")
    render_parser.add_argument("file")
    render_parser.add_argument("--issue", action="store_true", help="이슈 본문용(## 없이)")
    render_parser.add_argument(
        "--run-record", action="store_true", help="PR 본문 끝에 보이지 않는 실행 기록을 붙인다"
    )
    metrics_parser = sub.add_parser("metrics", help="상태 파일을 실행 기록 한 줄로 요약")
    metrics_parser.add_argument("file")
    metrics_parser.add_argument("--append", help="실행 기록을 덧붙일 JSONL 파일(저장소 밖)")
    args = parser.parse_args(argv)

    data = _load(args.file)
    if args.command == "result":
        return _report(validate_result(data), args.pretty)
    if args.command == "state":
        return _report(validate_state(data, _plan_confirmers()), args.pretty)
    if args.command == "metrics":
        errors = validate_run(data) if isinstance(data, dict) else ["state must be an object"]
        if errors:
            return _report(errors, True)
        record = run_metrics(data, _harness_version())
        line = json.dumps(record, ensure_ascii=False, separators=(",", ":"))
        if args.append:
            log = Path(args.append).expanduser()
            log.parent.mkdir(parents=True, exist_ok=True)
            with log.open("a", encoding="utf-8") as handle:
                handle.write(line + "\n")
        print(line)
        return 0
    changed = collect_changed(data) if isinstance(data, dict) and "steps" in data else (
        data.get("changed", []) if isinstance(data, dict) else data
    )
    try:
        sys.stdout.write(render_notion_changes(changed, for_issue=args.issue))
        if args.run_record and not args.issue and isinstance(data, dict) and "steps" in data:
            sys.stdout.write("\n" + render_run_record(run_metrics(data, _harness_version())))
    except ValueError as error:
        print(json.dumps({"status": "fail", "errors": str(error).split("; ")}, ensure_ascii=False))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
