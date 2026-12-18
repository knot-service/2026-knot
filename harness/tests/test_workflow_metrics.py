import json
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "harness"))

import feature_pipeline as fp  # noqa: E402
import workflow_metrics as wm  # noqa: E402


def _git(repo, *args, env=None):
    subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True, env=env)


def _commit(repo, message, when, author="Yean", email="yean@example.com"):
    env = dict(
        os.environ,
        GIT_AUTHOR_NAME=author,
        GIT_AUTHOR_EMAIL=email,
        GIT_COMMITTER_NAME=author,
        GIT_COMMITTER_EMAIL=email,
        GIT_AUTHOR_DATE=when,
        GIT_COMMITTER_DATE=when,
    )
    _git(repo, "commit", "--allow-empty", "-q", "-m", message, env=env)


def _merge(repo, branch, message, when, author, email):
    env = dict(
        os.environ,
        GIT_AUTHOR_NAME=author,
        GIT_AUTHOR_EMAIL=email,
        GIT_COMMITTER_NAME="GitHub",
        GIT_COMMITTER_EMAIL="noreply@github.com",
        GIT_AUTHOR_DATE=when,
        GIT_COMMITTER_DATE=when,
    )
    _git(repo, "merge", "--no-ff", "-q", branch, "-m", message, env=env)


class StatisticsTest(unittest.TestCase):
    def test_summarize_ignores_missing_values(self):
        summary = wm.summarize([1.0, None, 3.0, 2.0])

        self.assertEqual(3, summary["n"])
        self.assertEqual(2.0, summary["median"])

    def test_change_is_relative_to_before(self):
        self.assertEqual(-0.5, wm.change(8.0, 4.0))
        self.assertIsNone(wm.change(None, 4.0))
        self.assertIsNone(wm.change(0, 4.0))

    def test_resolve_login_uses_alias_then_noreply_then_team(self):
        logins = {"vlmbuyd", "jyt6640"}

        self.assertEqual("vlmbuyd", wm.resolve_login("Yean", "a@b.c", {"Yean": "vlmbuyd"}, logins))
        self.assertEqual(
            "poketopa", wm.resolve_login("x", "96972872+poketopa@users.noreply.github.com", {}, logins)
        )
        self.assertEqual("jyt6640", wm.resolve_login("흑곰", "jyt6640@example.com", {}, logins))


class GitSourceTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = Path(self.tmp.name)
        _git(self.repo, "init", "-q", "-b", "develop")
        _commit(self.repo, "init", "2026-10-01T00:00:00+00:00")

    def tearDown(self):
        self.tmp.cleanup()

    def _pr(self, number, branch, first, merged, body="", author="Yean", email="yean@example.com"):
        _git(self.repo, "switch", "-q", "-c", branch)
        _commit(self.repo, "work 1", first, author, email)
        _commit(self.repo, "work 2", merged, author, email)
        _git(self.repo, "switch", "-q", "develop")
        message = f"[FE] 기능 {number} (#{number})\n\n{body}"
        _merge(self.repo, branch, message, merged, author, email)

    def test_collects_merge_commits_with_pr_titles(self):
        self._pr(10, "fe/feature/#9", "2026-10-02T00:00:00+00:00", "2026-10-02T08:00:00+00:00")
        record_line = fp.render_run_record({"v": 1, "outcome": "done", "steps": 3})
        self._pr(
            20,
            "fe/feature/#19",
            "2026-10-25T00:00:00+00:00",
            "2026-10-25T02:00:00+00:00",
            body="## 노션 변경 사항\n\n- 없음\n\n" + record_line,
        )

        records = wm.collect_prs_from_git(self.repo, "develop", "refs/pull/", {"Yean": "vlmbuyd"})

        self.assertEqual([10, 20], [record["number"] for record in records])
        self.assertEqual("frontend", records[0]["area"])
        self.assertEqual("vlmbuyd", records[0]["author"])
        self.assertFalse(records[0]["pipeline"])
        self.assertTrue(records[1]["pipeline"])
        self.assertEqual({"v": 1, "outcome": "done", "steps": 3}, records[1]["run_record"])

        report = wm.compare_prs(
            records, None, wm.parse_time("2026-10-22T15:03:00Z"), None, set()
        )
        self.assertEqual(8.0, report["before"]["first_commit_to_merge_hours"]["median"])
        self.assertEqual(2.0, report["after"]["first_commit_to_merge_hours"]["median"])
        self.assertEqual(-0.75, report["change"]["first_commit_to_merge_median"])
        self.assertEqual(1, report["after"]["run_records"])

    def test_excluded_author_is_left_out_of_both_windows(self):
        self._pr(
            30,
            "be/feature/#29",
            "2026-10-02T00:00:00+00:00",
            "2026-10-02T01:00:00+00:00",
            author="흑곰",
            email="jyt6640@example.com",
        )
        records = wm.collect_prs_from_git(self.repo, "develop", "refs/pull/", {"흑곰": "jyt6640"})

        report = wm.compare_prs(
            records, None, wm.parse_time("2026-10-22T15:03:00Z"), None, {"jyt6640"}
        )

        self.assertEqual(0, report["before"]["prs"])

    def test_markdown_report_has_comparison_table(self):
        self._pr(10, "fe/feature/#9", "2026-10-02T00:00:00+00:00", "2026-10-02T08:00:00+00:00")
        records = wm.collect_prs_from_git(self.repo, "develop", "refs/pull/", {})
        report = wm.compare_prs(records, None, wm.parse_time("2026-10-22T15:03:00Z"), None, set())

        markdown = wm.render_pr_markdown(report)

        self.assertIn("| 첫 커밋부터 머지까지 (중앙값) | 8.0시간 | - |", markdown)


class SessionTest(unittest.TestCase):
    def _write(self, lines):
        handle = tempfile.NamedTemporaryFile("w", suffix=".jsonl", delete=False, encoding="utf-8")
        for line in lines:
            handle.write(json.dumps(line, ensure_ascii=False) + "\n")
        handle.close()
        self.addCleanup(os.unlink, handle.name)
        return Path(handle.name)

    def test_counts_human_prompts_active_time_and_deduplicated_tokens(self):
        usage = {"input_tokens": 10, "output_tokens": 5, "cache_read_input_tokens": 100}
        path = self._write(
            [
                {"type": "user", "timestamp": "2026-11-01T00:00:00Z", "gitBranch": "fe/feature/#1",
                 "message": {"role": "user", "content": "복사 버튼 기능 구현해 줘"}},
                {"type": "assistant", "timestamp": "2026-11-01T00:01:00Z", "gitBranch": "fe/feature/#1",
                 "message": {"id": "m1", "content": [{"type": "text", "text": "..."}], "usage": usage}},
                {"type": "assistant", "timestamp": "2026-11-01T00:02:00Z", "gitBranch": "fe/feature/#1",
                 "message": {"id": "m1", "content": [{"type": "tool_use", "name": "Bash"}], "usage": usage}},
                {"type": "user", "timestamp": "2026-11-01T00:03:00Z", "gitBranch": "fe/feature/#1",
                 "message": {"role": "user", "content": [{"type": "tool_result", "content": "ok"}]}},
                {"type": "user", "timestamp": "2026-11-01T00:04:00Z", "isMeta": True,
                 "message": {"role": "user", "content": "<local-command-stdout>x</local-command-stdout>"}},
                {"type": "user", "timestamp": "2026-11-01T02:00:00Z", "gitBranch": "fe/feature/#1",
                 "message": {"role": "user", "content": [{"type": "text", "text": "좋아, PR 올려 줘"}]}},
            ]
        )

        session = wm.analyze_session(path, gap_minutes=15)

        self.assertEqual(2, session["human_messages"])
        self.assertEqual(4.0, session["active_minutes"])
        self.assertEqual(1, session["tool_calls"])
        self.assertEqual(1, session["assistant_turns"])
        self.assertEqual(115, sum(session["tokens"].values()))
        self.assertEqual("fe/feature/#1", session["branch"])
        self.assertNotIn("복사", json.dumps(session, ensure_ascii=False))

    def test_summary_groups_by_branch_and_skips_shared_branches(self):
        sessions = [
            {"session": "a", "branch": "fe/feature/#1", "human_messages": 3, "active_minutes": 10.0, "tool_calls": 4, "tokens": {"output_tokens": 7}},
            {"session": "b", "branch": "fe/feature/#1", "human_messages": 1, "active_minutes": 5.0, "tool_calls": 1, "tokens": {"output_tokens": 3}},
            {"session": "c", "branch": "develop", "human_messages": 9, "active_minutes": 50.0, "tool_calls": 9, "tokens": {}},
        ]

        summary = wm.summarize_sessions(sessions)

        self.assertEqual(1, summary["branches"])
        self.assertEqual(4, summary["per_branch"]["human_messages"]["median"])
        self.assertEqual(10, summary["per_branch"]["tokens"]["median"])


class RunRecordTest(unittest.TestCase):
    def test_reads_run_records_from_jsonl_and_pr_records(self):
        with tempfile.TemporaryDirectory() as tmp:
            log = Path(tmp) / "runs.jsonl"
            log.write_text('{"outcome":"done","first_pass":true,"steps":4}\n', encoding="utf-8")
            prs = Path(tmp) / "prs.json"
            prs.write_text(
                json.dumps([{"run_record": {"outcome": "blocked", "first_pass": False, "steps": 2}}, {"run_record": None}]),
                encoding="utf-8",
            )

            from_log = wm.load_run_records(log)
            from_prs = wm.load_run_records(prs)

        self.assertEqual(1, len(from_log))
        self.assertEqual(1, len(from_prs))
        summary = wm.summarize_runs(from_log + from_prs)
        self.assertEqual({"blocked": 1, "done": 1}, summary["outcomes"])
        self.assertEqual(0.5, summary["first_pass"]["ratio"])


if __name__ == "__main__":
    unittest.main()
