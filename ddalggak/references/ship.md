# Ship 상세 절차
Use when: `ship` needs to publish already-existing validated changes as a draft PR with metadata following SKILL.md’s response language policy and manual-merge boundaries.
Required by: `ship`; combined `start` → `ship` runs after implementation evidence exists.
Side effects: github-write
Do not use when: there is no meaningful diff against the intended base or validation/scope evidence is missing.


> Source of truth for shared Claude Code and Hermes Agent ddalggak details. The always-loaded SKILL.md keeps only router/invariant anchors and points here for low-frequency detail.

## Ship

`ship`은 이미 존재하는 변경만 commit/push/draft PR로 게시한다. issue body/comments 재확인, scope 확인, validation, local adversarial review, intended files만 stage, What/Why commit, draft PR body의 What/Why/Validation/Risk/Issues를 포함한다. merge/auto-merge 금지.

## OMO handoff

Reuse the validated worktree and branch; hand off repo/target, base/head, scope/diff, validation evidence and next gate. Without separate user authorization to publish, leave `state=validated`, `next_gate.owner=human`; do not push, create/update a PR, integrate branches, merge/auto-merge, or delete the worktree. Analysis, a PR link, or OMO completion defaults grant no publication authority. Use the existing `ship` path only when publication is authorized.

Before creating a PR, inspect the linked PR/issue and look for an existing open PR even without an issue:

```bash
gh pr list --repo "$TARGET_REPO" --state open --head "$HEAD_REF" --json number,baseRefName,headRefName,headRefOid,headRepositoryOwner
```

Here the variables are the verified target repo and current head branch (synthetic values only in QA). For a single candidate, use `gh pr view <number> --repo <repo> --json url,number,baseRefName,baseRefOid,headRefName,headRefOid,headRepositoryOwner,state,isDraft,statusCheckRollup,files` to recheck repo/target, base, head ref/OID, head owner and OPEN state against the handoff; reuse that PR only on an exact match. Multiple candidates, an owner/base/target mismatch or conflicting evidence block creation and readiness; do not fall back to a new PR. No scoped meaningful diff, or the same change already merged, means no new PR. Never stack on an unpublished dependency: start the next dependent wave only after the predecessor's manual merge and inclusion in the refreshed default branch are verified.

## Draft → ready transition

`ship` may create a draft PR only with publication authority. Mark it ready for review / ready for manual merge only when all current-head gates hold:

1. Read back the PR URL, repo, base, head branch/OID, owner and file list from GitHub.
2. Required local validation, applicable native QA and `git diff --check` passed after the latest push/rebase.
3. The lead performed or rechecked an authentic independent current-head review: canonical `APPROVE`, blocker count 0, and linked evidence in `artifacts.review_brief`, bound to repo/PR/base/head. Self-report or a correctly shaped record alone is insufficient.
4. Current-head checks are terminal success/skipped, or a documented no-CI exception applies.
5. Record the verified brief and readiness evidence in `lane-state`. A zero-finding OPEN PR makes no review write: leave `review.comment_url` empty. Neither a public self-review nor a comment URL is required.

Keep `review.latest_conclusion` on the GitHub formal axis and `review.final_verdict` on the existing sensor axis. With no formal conclusion, use `latest_conclusion=none` and an empty `conclusion_head_sha`; canonical `APPROVE` in the brief is not a formal approval. On resume in another run, reassess current results/evidence and prior provenance against live repo/PR/base/head. If authenticity cannot be established, obtain a fresh independent review. Stored records are readiness evidence only: never deserialize saved JSON into v3 objects to publish; publication still requires the existing same-process receipt and separate authority.

Missing native QA, stale/mismatched or missing/untrusted review evidence, or pending/failing CI keeps `review_pending`/`blocked` and draft status. After every gate passes, an authorized `ship`/conductor may run `gh pr ready <pr>` and must read back `isDraft=false` before `ready_for_manual_merge`. Without ready authority, wait for the human. This grants no merge/auto-merge authority. Source-only and native QA exercise ready/push/merge only as synthetic events, never real GitHub writes.

## Stale base before publishing

Before commit/push/PR update, verify the intended live base. A stale or ambiguous base blocks publishing until an authorized refresh is validated; this handoff grants no branch rewrite or force-push authority. After any authorized rebase, rerun validation and current-head independent review before draft→ready.
