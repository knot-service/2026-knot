---
name: knot-workflow-metrics
description: knot의 AI 워크플로우(knot-feature 하네스와 Issue 하네스)를 측정해 하네스를 바꾸기 전과 뒤를 같은 정의로 비교한다. "AI 워크플로우 측정해 줘", "하네스 전후 비교해 줘", "PR 리드 타임 다시 뽑아 줘", "내 세션 기록으로 작업 시간 재 줘", "하네스 실행 기록 모아 줘" 요청에 사용한다. 제품 지표(사용자 행동, 서비스 성능)와 개별 PR 리뷰에는 사용하지 않는다.
---

# Knot Workflow Metrics

하네스를 고칠 때마다 「빨라졌다」를 느낌이 아니라 같은 정의로 다시 잰 숫자로 말하게 하는 스킬이다.
원자료는 세 가지이고, 측정기는 `harness/workflow_metrics.py` 하나다. 지표 정의와 해석 규칙의 정본은
`references/definitions.md`다.

| 원자료 | 무엇을 재나 | 명령 |
| --- | --- | --- |
| git 이력과 PR | PR 리드 타임, 하네스 표식 비율, PR 크기, 작성자별, 주별 추세 | `workflow_metrics.py prs` |
| Claude Code 세션 기록 | 사람이 보낸 메시지 수, 활성 작업 시간, 도구 호출 수, 토큰 | `workflow_metrics.py sessions` |
| knot-feature 실행 기록 | 단계별 시간, 사용자 질문 수, 같은 단계 재호출, 규약 재시도, 테스트 수정 횟수, 한 번에 통과한 비율 | `feature_pipeline.py metrics`, `workflow_metrics.py runs` |

## 진행

1. `references/definitions.md`를 읽고 이번 측정의 기준 시점(하네스를 바꾼 PR의 머지 시각), 도입 전과
   도입 후 구간, 제외할 작성자를 정한다. 요청으로 알 수 없으면 직전 측정과 같은 값을 쓰고 그 값을 보고에 적는다.
2. PR 리드 타임을 잰다. GitHub API를 쓸 수 있으면 `--source gh`로 PR 생성 시각까지 받고, 없으면
   `--source git`으로 첫 커밋부터 머지까지만 잰다. git 원자료는 `refs/pull/*/head`까지 가져와야 한다.

   ```bash
   git fetch origin '+refs/pull/*/head:refs/pull/*/head'
   python3 harness/workflow_metrics.py prs --source git --base origin/develop \
     --since <도입 전 시작> --cutoff <기준 시점> --until <도입 후 끝> \
     --exclude <제외할 계정> --alias <git 작성자 이름>=<GitHub 계정> \
     --records <저장소 밖 경로>/prs.json --format md
   ```

3. 세션 기록이 있는 사람은 자기 컴퓨터에서 직접 잰다. 원문은 출력하지 않고 숫자만 나온다.

   ```bash
   python3 harness/workflow_metrics.py sessions ~/.claude/projects/<knot 프로젝트 폴더> --branch-prefix fe/ --branch-prefix be/
   ```

4. knot-feature 실행 기록을 모은다. 실행 기록은 PR 본문 끝의 보이지 않는 주석과 각자 컴퓨터의
   `~/.knot/feature-runs.jsonl`에 남는다. PR 쪽은 2번에서 저장한 `prs.json`으로 바로 집계한다.

   ```bash
   python3 harness/workflow_metrics.py runs <저장소 밖 경로>/prs.json
   python3 harness/workflow_metrics.py runs ~/.knot/feature-runs.jsonl
   ```

5. 결과를 보고한다. 보고 형식은 아래 「보고」를 따른다.

## 보고

- 숫자마다 원자료, 구간, 표본 수(n), 제외 규칙을 같은 줄이나 바로 아래에 적는다.
- 중앙값을 기본으로 쓰고 p90을 함께 적는다. 평균은 며칠 열린 PR 몇 개에 끌려가므로 보조로만 쓴다.
- 도입 전 주별 추세, 같은 시기의 다른 변화(배포 정책, 팀 구성), 표본이 작은 작성자를 「주의할 점」으로
  함께 적는다. 숫자 하나를 하네스 효과 전부로 말하지 않는다.
- 재지 않은 값을 추정해 채우지 않는다. 원자료가 없으면 「미측정」과 이유를 적는다.

## 금지

- 세션 기록의 대화 원문, 요청 문장, 개인 경로를 결과나 저장소에 옮기지 않는다. 측정기는 숫자만 낸다.
- 원자료 파일(`prs.json`, 세션 요약, 실행 기록)은 저장소에 커밋하지 않는다.
- 측정을 위해 PR, 이슈, 노션을 고치지 않는다. 읽기만 한다.
