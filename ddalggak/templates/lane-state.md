# Lane State Template

`stale head/review`, PR 인계, phase/wave 재개를 검증하는 기록 양식이다.

## 사용 원칙

- durable runtime engine, scheduler, database를 만들기 위한 계약이 아니다.
- compact·handoff·phase 전환 때 필요한 범위만 로컬에 기록한다. 게시 권한은 별도다.
- secret, `.env.local`, token, service key, private workflow output은 기록하지 않는다.
- `references/ship.md`를 따른다. 미게시 인계는 `validated`, `next_gate.owner=human`. `pushed`는 실제 push, PR 생성 gate는 게시 권한이 필요하다.
- stale head, 근거 누락/불일치, 필수 native QA 미실행, CI pending/fail은 `review_pending`/`blocked`와 draft를 유지한다.
- ready는 ship gate와 `gh pr ready` 후 `is_draft=false` readback이 필요하다.
- 무댓글은 `comment_url`이 빈 값이다. GitHub formal `latest_conclusion`과 sensor `final_verdict`를 구분한다.

## 상태 전이

권장 상태 값:

1. `planned` — issue scope, allowed files, validation path가 정리됨.
2. `implementing` — branch/worktree가 만들어졌고 코드·문서 변경 중.
3. `validated` — 로컬 검증 완료, 미게시 인계 가능.
4. `pushed` — commit이 remote branch에 push됨.
5. `pr_opened` — PR URL이 확인됨.
6. `review_pending` — current head에 대한 독립 리뷰 또는 CI/check terminal success가 아직 없음.
7. `fix_pending` — current head 리뷰/CI에서 blocker가 발견되어 수정 필요.
8. `ready_for_manual_merge` — ship의 모든 current-head gate와 `is_draft=false` readback 충족.
9. `blocked` — credentials, scope, conflict, validation gap 등으로 자동 진행 불가.
10. `merged` — 사람이 merge했고 target branch evidence가 확인됨.

## Event Record

```yaml
schema: ddalggak-lane-state/v1
recorded_at: "<ISO-8601>"
repo: "<owner/repo>"
base_branch: "master"
phase: "<phase-name-or-number>"
lane_id: "<lane-id>"
state: "planned|implementing|validated|pushed|pr_opened|review_pending|fix_pending|ready_for_manual_merge|blocked|merged"

issue:
  number: <issue-number>
  url: "https://github.com/<owner>/<repo>/issues/<number>"
  title: "<issue-title>"

branch:
  name: "feature/issue-<number>-<slug>"
  worktree: "<absolute-worktree-path>"
  base_sha: "<origin/base sha used to start/rebase>"
  head_sha: "<current branch head sha or empty before commit>"

artifacts:
  plan: "<path-or-url-or-not-applicable>"
  lane_state: "<path-or-url-or-not-applicable>"
  evidence_dir: "<path-or-url-or-not-applicable>"
  review_brief: "<verified current-head brief path/URL or not-applicable>"
  compact_handoff: "<path-or-url-or-not-applicable>"
  pending_user_input: "<path-or-url-or-not-applicable>"

pull_request:
  url: "<PR URL or empty>"
  number: <pr-number-or-null>
  is_draft: true
  base_ref: "master"
  head_ref: "feature/issue-<number>-<slug>"

scope:
  allowed_files:
    - "<path>"
  forbidden_files:
    - "<path-or-domain>"
  non_goals:
    - "<explicit non-goal>"

validation:
  commands:
    - command: "<exact command>"
      result: "not_run|passed|failed|skipped"
      evidence: "<short log path or summary>"
  blocking_gaps:
    - "<gap or empty>"

review:
  required_for_head_sha: "<head sha that must be reviewed>"
  latest_conclusion: "none|pending|approve|changes_requested"
  final_verdict: "none|approve|change request|comment|blocked"
  conclusion_head_sha: "<head sha named by latest conclusion or empty>"
  comment_url: "<review/comment URL; 무댓글 리뷰는 빈 값>"
  stale_reason: "<empty or why stale>"

ready_transition:
  owner: "conductor|human"
  command: "gh pr ready <pr-number> or human action"
  allowed_when: "ship authority; current-head validation/native QA; terminal checks or no-CI evidence; verified independent APPROVE@head; blocker_count=0"
  is_draft_readback: true
  merge_authority: "manual-only; no merge/auto-merge"

next_gate:
  owner: "conductor|worker|reviewer|human"
  action: "<create_pr|wait_for_checks|run_review|fix_blockers|request_human_decision|merge_manual_only>"
  command: "<exact command if applicable; empty for human/manual gates>"
  exit_condition: "<observable exit: PR readback|checks terminal|verified APPROVE@head|human answer|manual merge verified>"
```

`artifacts.pending_user_input` is the durable queue for questions that block progress. If it is non-empty, `next_gate.owner` must be `human` or the plan must explain how the answer will be obtained without guessing.

## Manual Replay Checklist

### Stale head/review 확인

- [ ] `branch.head_sha`와 GitHub PR current head SHA가 같은가?
- [ ] 검증한 `artifacts.review_brief`의 repo/PR/base/head·provenance를 live 근거와 재평가했는가?
- [ ] 공식 결론이 있으면 `review.conclusion_head_sha`도 current head와 같은가? 없으면 `latest_conclusion=none`, 빈 SHA로 두었는가?
- [ ] stale/불명 근거면 fresh independent review를 요구하고 draft와 대기를 유지했는가?

### PR 미생성 확인

- [ ] 미게시 로컬 인계를 `validated`와 human gate로 남겼는가?
- [ ] 실제 push와 별도 게시 권한을 확인했는가?
- [ ] issue가 없어도 ship의 branch 조회로 기존 PR과 repo/target/base/head ref·OID/owner를 재확인했는가?
- [ ] 모호/불일치, no-diff, 이미 merged인 변경에서 새 PR을 막았는가?

### Phase/wave 전환 확인

- [ ] 이전 phase의 PR들이 실제로 merged이고 target branch에 반영됐는가?
- [ ] 다음 phase를 최신 검증된 기본 브랜치에서 시작했는가? 미게시 의존 branch를 stack하지 않았는가?
- [ ] 이전 phase의 stale worktree/branch head를 새 작업의 base로 재사용하지 않았는가?

### Scope/allowed-files 확인

- [ ] 실제 diff가 `scope.allowed_files` 안에 들어가는가?
- [ ] `forbidden_files` 또는 secret/local-only 파일이 diff에 포함되지 않았는가?
- [ ] 범위 밖 변경이 있으면 `blocked` 또는 `fix_pending`으로 기록했는가?

### Artifact manifest 확인

- [ ] plan, lane_state, evidence_dir, review_brief, compact_handoff의 경로 또는 URL이 기록됐는가?
- [ ] 사용자 답변이 필요한 경우 `pending_user_input` 경로/URL과 질문 ID가 기록됐는가?
- [ ] `not-applicable` 항목은 이유가 있어 재개자가 같은 결론에 도달할 수 있는가?
- [ ] QA의 ready/push/merge는 모의 이벤트만 실행했는가?

## Compact Handoff Summary

compact 때 아래 축약형을 남긴다.

```text
LANE_STATE: issue=#<number> state=<state> branch=<branch> pr=<url-or-none> base=<base_sha> head=<head_sha> review=<conclusion>@<sha-or-none> next=<owner>:<action>
```
