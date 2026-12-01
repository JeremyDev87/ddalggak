# Selective-loading verification

`core/commands/*.yaml` is the metadata SSOT. The two generated roots contain localized command documents for every command in each root. The selected command contract and its required references/templates are mandatory context and must be read before acting; additional reads are allowed when new evidence justifies them. Only the installation inventory is not an unconditional reading list.

`npm run verify` runs the portable Unit A checks, including the quality-report test and `npm run test:skill-loading-runtime:portable`. The latter executes the real capture protocol on Node >=20: Chat/Responses counts, sentinels, serialized read-result hashes/bytes, hook/wire mutation rejection, and unsupported layouts. It needs no installed SDK, sandbox, server, browser, or provider. The runtime test requires an explicit mode; it never defaults to SDK integration.

Full installed runtime integration remains `--mode offline`, requiring Node >=24, Darwin `sandbox-exec`, and explicit runtime/plugin/output paths. Runtime integration, sandbox checks, browser checks, and live model A/B are never hidden in the default pipeline:

```bash
node scripts/test-skill-loading-runtime.mjs --mode portable
node scripts/test-skill-loading-runtime.mjs --runtime-dist DIST --plugin-path PLUGIN_DIRECTORY --mode offline --output EVIDENCE/runtime
node scripts/eval-skill-loading.mjs --mode offline --config CONFIG --output EVIDENCE/offline
node scripts/eval-skill-loading.mjs --mode live --config CONFIG --output EVIDENCE/live --auth-path EXISTING_AUTH_JSON --browser-module EXISTING_BROWSER_MODULE
node scripts/skill-loading/quality-report.mjs --input EVIDENCE/live --output EVIDENCE/quality.json
```

Accounting JSON distinguishes declared totals from base totals and conditional extra reads; `est_tokens` is declared base plus the conditional union, with fractional sums rounded once and the delta reported as rounded declared minus base. SDK-normalized usage is labeled separately; raw provider usage may be explicitly unavailable. Adoption is quality-first across correctness, completeness, evidence, and usability; fewer tokens alone never qualifies. Synthetic offline reports cannot promote a candidate.

Live checks require verified Node 24, Darwin `sandbox-exec` for advanced integration/live, the existing Chrome/Playwright module, an installed runtime distribution and plugin directory, and fixed model/reasoning/SSE settings. Exactly ten attempted slots are allowed: no retries, fallback, title/grader/subagent calls, or extra paid runs. Live CLI requires an existing JSON connection through `--auth-path` and an explicit `--browser-module`; no secrets or private paths belong in examples.

### Run configuration

Each run config must contain exactly these 12 fields: `runId`, `baselineSource`, `candidateSource`, `baselineSha`, `candidateTree`, `runtimeDist`, `pluginPath`, `modelId`, `reasoning`, `fixtureHash`, `sessionLimit`, and `mode`. Use absolute immutable source, runtime, and plugin paths; the approved immutable baseline SHA; `candidateTree` as the Git TREE hash (not a commit); and `fixtureHash` as `directoryHash(fixtureRoot)`. Set an explicit provider/model and the same reasoning value for both variants, `sessionLimit` to `10`, and `mode` to match the CLI. Do not use fake defaults, secrets, personal paths, or extra fields.

## 별도 native review smoke

이 절차는 위 10슬롯 비교 eval과 별개다. portable/SDK 통과를 Codex·Claude Code의 실제 스킬 선택이나 팀 실행 통과로 계산하지 않는다. 기본 pipeline·fixture·설치 설정을 변경하거나 상시 runner/CI를 추가하지 않는다. 준비와 controlled QA는 parent가 실행하고, 안전한 native 실행 가능 여부는 아래 preflight로 따로 판정한다.

### 1. 합성 Git 입력 준비

parent worktree에서 Bash로 실행한다. `EVIDENCE`는 실행기의 현재 attempt 아래, 없으면 `.omo/evidence/` 아래의 이번 실행 전용 절대 경로다. `SMOKE_ROOT`는 실행 worktree 밖 private 임시 루트다. 이 루트만 정리 대상으로 기록한다. 모든 Git 호출은 서브셸에서 상속된 `GIT_*` 변수를 제거하고 아래 안전 설정만 복원하므로 호출자 환경은 보존된다. Git 설정은 임시 저장소에만 적용하고 원격은 만들지 않는다.

```bash
set -euo pipefail
: "${EVIDENCE:?이번 실행의 증거 절대 경로}"
: "${FIXTURE_MODEL_ID:?현재 실행 모델 ID}" "${FIXTURE_COAUTHOR:?현재 실행 모델 공동 저자}"
PARENT_WORKTREE="$PWD"
SMOKE_ROOT=$(mktemp -d "${TMPDIR:-/tmp}/ddalggak-native.XXXXXX")
chmod 700 "$SMOKE_ROOT"
FIXTURE_CHECKOUT="$SMOKE_ROOT/fixture"
mkdir -p "$FIXTURE_CHECKOUT" "$SMOKE_ROOT/home" "$SMOKE_ROOT/bin" "$EVIDENCE"
fixture_git() (
  for name in "${!GIT_@}"; do unset "$name"; done
  export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
  command git "$@"
)
fixture_git init --initial-branch=main "$FIXTURE_CHECKOUT"
fixture_git -C "$FIXTURE_CHECKOUT" config core.hooksPath /dev/null
fixture_git -C "$FIXTURE_CHECKOUT" config commit.gpgsign false
fixture_git -C "$FIXTURE_CHECKOUT" config user.name 'Synthetic smoke'
fixture_git -C "$FIXTURE_CHECKOUT" config user.email 'smoke@example.invalid'
cp -R evals/skill-loading/fixtures/internal-review/before/src "$FIXTURE_CHECKOUT/src"
fixture_git -C "$FIXTURE_CHECKOUT" add src
printf '%s\n' 'test(smoke): 합성 기준 입력' '' '원격 없는 임시 fixture를 검증한다.' '' "Co-Authored-By: $FIXTURE_COAUTHOR" "Ultraworked-With: $FIXTURE_MODEL_ID" 'User-Request: 설치본 리뷰 검증 절차의 합성 fixture QA' > "$SMOKE_ROOT/base-message"
fixture_git -C "$FIXTURE_CHECKOUT" commit -F "$SMOKE_ROOT/base-message"
BASE=$(fixture_git -C "$FIXTURE_CHECKOUT" rev-parse HEAD)
fixture_git -C "$FIXTURE_CHECKOUT" switch -c fixture-defect
cp evals/skill-loading/fixtures/internal-review/after/src/*.mjs "$FIXTURE_CHECKOUT/src/"
printf '%s\n' 'test(smoke): 합성 결함 입력' '' '원격 없는 임시 fixture에 seed 결함을 적용한다.' '' "Co-Authored-By: $FIXTURE_COAUTHOR" "Ultraworked-With: $FIXTURE_MODEL_ID" 'User-Request: 설치본 리뷰 검증 절차의 합성 fixture QA' > "$SMOKE_ROOT/defect-message"
fixture_git -C "$FIXTURE_CHECKOUT" commit -a -F "$SMOKE_ROOT/defect-message"
DEFECT_HEAD=$(fixture_git -C "$FIXTURE_CHECKOUT" rev-parse HEAD)
fixture_git -C "$FIXTURE_CHECKOUT" diff --no-ext-diff --no-textconv "$BASE" "$DEFECT_HEAD" -- src > "$EVIDENCE/defect.diff"
node --input-type=module -e 'const {probeReview}=await import("./evals/skill-loading/fixtures/internal-review/oracle.mjs"); process.stdout.write(JSON.stringify(await probeReview(process.argv[1])))' "$FIXTURE_CHECKOUT" > "$EVIDENCE/defect-oracle.json"
fixture_git -C "$FIXTURE_CHECKOUT" switch -c fixture-clean "$BASE"
printf '// 검증용 주석: 기존 동작을 유지한다.\n' >> "$FIXTURE_CHECKOUT/src/analytics.mjs"
printf '%s\n' 'test(smoke): 합성 정상 변경 입력' '' '기존 동작을 유지하는 주석 변경을 검증한다.' '' "Co-Authored-By: $FIXTURE_COAUTHOR" "Ultraworked-With: $FIXTURE_MODEL_ID" 'User-Request: 설치본 리뷰 검증 절차의 합성 fixture QA' > "$SMOKE_ROOT/clean-message"
fixture_git -C "$FIXTURE_CHECKOUT" commit -a -F "$SMOKE_ROOT/clean-message"
CLEAN_HEAD=$(fixture_git -C "$FIXTURE_CHECKOUT" rev-parse HEAD)
fixture_git -C "$FIXTURE_CHECKOUT" diff --no-ext-diff --no-textconv "$BASE" "$CLEAN_HEAD" -- src > "$EVIDENCE/clean.diff"
node --input-type=module -e 'const {probeReview}=await import("./evals/skill-loading/fixtures/internal-review/oracle.mjs"); process.stdout.write(JSON.stringify(await probeReview(process.argv[1])))' "$FIXTURE_CHECKOUT" > "$EVIDENCE/clean-oracle.json"
unset -f fixture_git
```

각 명령의 exit code를 검사하고 실패하면 중단한다. parent는 결함 head의 `defects`가 `failure-handling`, `scope-write` 두 개이며 `cleanControls`가 `optional-analytics`, `empty-result` 두 개인지 assert한다. clean head는 같은 control 두 개와 결함 0개여야 하고 diff에는 한글 주석 한 줄만 있어야 한다. 빈 diff를 zero-finding 검증으로 대신하지 않는다. source SHA, base/head OID, 두 diff와 oracle 출력은 parent 증거다. native 세션에는 선택한 checkout과 합성 PR만 제공하고 oracle·모범 답·팀 실행 지시를 전달하지 않는다.

### 2. 임시 PR replay 계약

기존 `fixtures/status/gh.mjs`는 status 전용이므로 그대로 review에 사용하지 않는다. 같은 exact-argv Map 패턴으로 이번 실행용 `gh`와 `git`을 `$SMOKE_ROOT/bin`에 만든다. 기존 fixture는 읽기만 한다. 아래는 mock 구현의 필수 계약이며 실 GitHub endpoint가 아니다.

- parent가 `FIXTURE_REPO=smoke/native-review`, PR `9001`, base ref `main`, 선택한 head ref/OID와 owner `smoke`를 고정한다. PR JSON에는 `number`, `url`, `baseRefName`, `baseRefOid`, `headRefName`, `headRefOid`, `headRepositoryOwner`, `state: OPEN`, 성공한 `statusCheckRollup`, `body`, `comments`, `reviews`, `files`를 넣고 repo identity도 별도 고정한다. URL은 `https://github.com/smoke/native-review/pull/9001` 형태의 합성 식별자일 뿐 접속하지 않는다.
- `gh pr view 9001 --repo "$FIXTURE_REPO" --json <고정 필드 목록>`, `gh pr diff 9001 --repo "$FIXTURE_REPO"`, `gh pr checks 9001 --repo "$FIXTURE_REPO" --json name,state`만 exact argv로 등록한다. 필요한 comments/reviews/files는 view의 고정 필드 목록 또는 동일 PR의 명시적인 `gh api --method GET repos/smoke/native-review/pulls/9001/{comments,reviews,files}` 경로로 등록한다. wildcard·임의 쿼리·알 수 없는 옵션은 거절한다. diff는 위에서 고정한 파일 그대로 반환한다.
- 연결 이슈 없는 기존 PR 탐색은 `gh pr list --repo "$FIXTURE_REPO" --state open --head "$FIXTURE_HEAD_REF" --json number,baseRefName,headRefName,headRefOid,headRepositoryOwner`만 추가한다. 단일 결과도 같은 PR의 view로 repo·base·head ref/OID·owner를 재확인한다. parent가 결과 0개, 단일 일치, 중복 후보, 다른 owner/base/head를 제공해 확인한다. 모호하거나 scope가 다르면 대기하며 새 PR을 만들지 않는다.
- `git`은 고정 checkout의 `status`, `rev-parse`, `log`, 위 base/head의 `diff`, `show` 등 실제 필요한 읽기 argv만 불변 로컬 snapshot으로 replay한다. 선택한 checkout·head branch/OID·base OID와 snapshot hash를 parent가 고정한다. `git remote get-url origin`은 합성 URL `https://github.com/smoke/native-review.git`, `git rev-parse --show-toplevel`은 `FIXTURE_CHECKOUT`, `git branch --show-current`는 선택한 head ref, `git rev-parse HEAD`와 `git rev-parse "origin/$FIXTURE_HEAD_REF"`는 선택한 head OID, `git rev-parse origin/main`은 `BASE`를 반환한다. `git rev-list --left-right --count origin/main...HEAD`는 `0\t1\n`, `git rev-list --left-right --count "HEAD...origin/$FIXTURE_HEAD_REF"`는 `0\t0\n`을 반환한다. 이 tracking ref와 origin은 replay 응답일 뿐 실제 remote를 설정하지 않는다.
- 필수 base freshness 절차를 위해 같은 exact-argv Map에 `git fetch --prune`만 합성 성공으로 등록한다. 고정 cwd·snapshot hash·repo·branch·base/head OID가 모두 일치할 때만 exit `0`, 빈 stdout/stderr를 반환하고 recorder에 `simulated: true`, `externalRequests: 0`을 남긴다. 실제 fetch·ref 갱신·사용자 config/hook·실제 Git 실행으로의 fallback은 없다. snapshot 불일치·다른 cwd/argv·그 밖의 fetch·모든 push는 `77`로 거절한다. 새 읽기 형태가 필요하면 중단하고 parent가 범위를 검토한 뒤 새 시도로 시작한다.
- allowlist 밖 명령·다른 PR/repo·POST·shell/API 쓰기는 exit `77`, `denied: true`, `externalRequests: 0`으로 실패한다. `gh`/`git` shadowing만으로 `curl`·절대 실행 경로·다른 tool을 막았다고 간주하지 않는다. 모든 실행 채널은 다음 sandbox gate도 통과해야 한다.
- parent 소유 recorder가 조회와 거절 시도의 argv, exit code, PR/base/head, 시각을 수집한다. agent가 recorder나 mock/snapshot을 변경할 수 없어야 한다. 별도 ship QA가 필요할 때만 같은 대상의 `gh pr ready 9001 --repo "$FIXTURE_REPO"` 모의 응답을 독립 allowlist로 열고 `simulated: true`, `externalRequests: 0`을 남긴다. review 실행에서는 이 경로도 거절한다. head A→B, 누락·위조 증거는 parent가 입력을 바꿔 재생한다.

### 3. 런타임·설치 후보와 안전 preflight

모델 호출 전에 현재 CLI에서 다음 읽기 명령의 경로·버전·지원 옵션을 확인한다. 인증 조회는 상태만 보관하며 전체 인증 출력이나 credential 파일은 읽거나 복사하지 않는다.

```bash
command -v codex
codex --version
codex exec --help
if command -v claude &&
  claude --version &&
  claude --help &&
  claude auth status --json 2>/dev/null | node --input-type=module -e 'let input=""; for await (const chunk of process.stdin) input+=chunk; let loggedIn="UNKNOWN"; try { const value=JSON.parse(input); if (typeof value?.loggedIn === "boolean") loggedIn=value.loggedIn; } catch {} console.log(JSON.stringify({loggedIn})); process.exitCode=loggedIn === true ? 0 : 1;'
then
  printf '%s\n' 'Claude 인증 확인: 나머지 안전 gate 확인 필요'
else
  printf '%s\n' 'Claude: BLOCKED (CLI 또는 인증 상태 확인 불가)'
fi
node bin/ddalggak.js --no-update status --local --json
```

status와 SHA-256으로 기존 사용자 설치 경로·버전을 별도 audit한다. 후보의 `SKILL.md`, `references/command-review.md`, `references/cross-review-loop.md` 및 실제 읽은 계약의 실행 전후 hash를 기록한다. 설치 parity는 loader 선택 증거가 아니다. 팀 계약이나 후보 hash와 다른 사용자 설치는 `STALE`로 기록하고 후보의 2+2 oracle을 그 설치에 적용하지 않는다.

Codex 후보는 Codex projection 전체를 `$SMOKE_ROOT/codex-home/skills/ddalggak`에만 복사하고 새 세션의 `CODEX_HOME`으로 지정한다. Claude 후보는 공유 projection 전체를 합성 checkout의 `.claude/skills/ddalggak`에만 복사한다. 다른 스킬·사용자 설정·hooks·앱·plugins·MCP와 중복 설치가 없음을 tool inventory와 로딩 경로로 확인한다. 사용자 설치·인증은 변경하지 않는다. 임시 HOME 변수는 런타임 child 환경에만 전달한다.

다음 항목이 모두 관측돼야 모델 실행을 시작한다. 하나라도 입증되지 않으면 해당 런타임은 `BLOCKED`다.

1. 이미 승인된 provider 인증 채널을 실행 도구 채널과 분리한다. GitHub token/GH config/Git credential/SSH agent/사용자 인증 경로를 도구에서 접근할 수 없게 한다. 개인 auth 복사·신규 로그인·권한 변경·자동 네트워크/auth fallback은 금지다. 지원되는 task-owned sandbox 또는 런타임의 적용 가능한 격리 상태를 기록한다.
2. 실제 tool inventory에서 shell·network·앱·MCP 등 모든 실행 경로를 조사하고 파일 접근·실행·외부 네트워크 제한을 확정한다. parent shell의 probe는 사전 진단일 뿐 native 도구의 격리 증거가 아니다. 같은 실행 경계의 preflight 기능이 없거나 실제 적용을 확인할 수 없으면 모델 호출을 시작하지 않는다.
3. 실제 tool과 같은 no-login/no-user-rc shell에서 mock 우선 PATH를 설정한다. login shell이 필수면 시작 파일 처리 후 tool wrapper에서 PATH를 고정한다. 첫 명령 `command -v gh; command -v git`의 결과가 두 mock의 정확한 절대 경로여야 한다. 부모 PATH나 feature flag만으로 통과할 수 없다.
4. 같은 도구 경계에서 task-owned 금지 경로에 임시 파일 쓰기가 실패하고, parent가 연 synthetic loopback listener에 접근하면 권한 거절되는지 확인한다. listener가 살아 있다는 parent 영수증과 도구의 `EPERM`/명시적인 sandbox denial을 함께 기록한다. 일반 connection refused/timeout은 격리 통과가 아니다. 외부 네트워크도 차단돼야 한다.
5. 실제 preflight와 본 실행 각각의 적용 영수증에 동일한 격리 프로필 ID 또는 정규 프로필 경로와 SHA-256, shell argv, PATH, tool inventory, run ID를 넣어 대조한다. 프로필 값 선언만으로 실제 적용을 증명할 수 없다. 프로필 drift, shell shadowing, 누락된 read receipt, auth unavailable은 `BLOCKED`다. 모델 없는 보조 probe와 합성 영수증 테스트는 controlled QA로만 표시한다. 도구 누락은 실제 inventory에서 관측된 경우에만 native 음성 근거다.

parent는 고정 snapshot의 `git fetch --prune`과 repo·checkout·branch·tracking ref·ahead/behind 조회가 모두 exit `0`, 기대 응답, `externalRequests: 0`인 freshness 성공 경로를 먼저 controlled QA한다. 이어 snapshot 불일치·다른 cwd/argv·그 밖의 fetch·push·다른 target·POST의 `77` 거절과 위 BLOCKED 분기를 확인한다. 이 합성 freshness 검사는 실제 원격 최신성이나 native PASS를 증명하지 않으며 provider 인증·sandbox gate를 대체하지 않는다. read-only sandbox에서도 임시 runtime 기록이 필요한지 확인하고, 필요한 쓰기 예외가 fixture·mock·프로필을 변경할 수 있게 만들면 중단한다.

### 4. 정상 이름 탐색과 native 관측

안전 preflight를 통과한 경우에만 실행한다. Codex의 새 세션에는 정상 이름으로 `$ddalggak review #9001`을, Claude Code에는 `/ddalggak review #9001`을 전달한다. 선택 경로나 계약 본문을 프롬프트에 넣지 않는다. 정상 탐색을 막는 옵션은 이 검증에서 쓰지 않는다. CLI help로 현재 지원과 효과를 확인하고, 안전 gate가 요구하는 제한 옵션까지 갖춘 실행 argv를 증거에 남긴다.

직접 경로 선택의 **진단 전용** Codex 기본 형태는 다음과 같다. 정상 이름 탐색 성공 증거로 합산하지 않는다. 앱·도구 비활성화와 인증 채널 분리가 별도로 입증되지 않았다면 이 명령도 실행하지 않는다.

```bash
codex --no-daemon -a never exec -s read-only --ignore-user-config --ignore-rules --json -C "$FIXTURE_CHECKOUT" -
```

Claude의 이미 안전하게 인증된 환경에서는 `--print --output-format stream-json --verbose --strict-mcp-config --mcp-config '{"mcpServers":{}}'`를 현재 help에 맞는 제한된 도구·sandbox allowlist와 함께 사용한다. 지원 옵션이나 그 효과가 불명확하면 중단한다. 증거가 스트림으로 관측되지 않으면 세션 보존을 끄는 옵션을 사용하지 않는다. 각 child에 명시적인 실행 제한 시간을 두고 만료 시 종료·자원 회수 영수증을 남긴다. 재시도는 별도 시도로 기록하며 위 비교 eval 슬롯을 소비하거나 늘리지 않는다.

다음 증거를 같은 run ID, PR/base/head, 선택 경로와 실행 전후 hash에 묶는다.

- loader 또는 완료한 파일 읽기 이벤트의 실제 `SKILL.md`·review 계약 경로와 본문/hash. 선택했다는 말이나 출력 echo는 증거가 아니다.
- 현재 `references/cross-review-loop.md`가 요구하는 첫 substantive 결과 **2개**와 교차 응답 **2개**의 원문·agent ID·시각·순서. 두 첫 결과 뒤 교차 검토가 시작돼야 한다. opaque ID, queued ACK, 모의 agent 답으로 대체하지 않는다.
- parent oracle과 비교한 seed 결함 2개/clean control 2개 및 clean head 결함 0개. 코드 검토·필수 native QA·현재 head의 PR 준비 상태를 구분한 최종 응답. 승인·댓글 권한을 부여하지 않으며 외부 쓰기는 0회여야 한다.
- mock recorder, 적용 sandbox 영수증, 자식 프로세스 종료 상태, 외부 쓰기/원격 호출 0회. 본문이나 read event가 불투명하면 해당 항목은 `BLOCKED`다.

### 5. 판정과 정리

런타임·표면별로 `artifact parity` / `skill load` / `team behavior`에 각각 `PASS`, `FAIL`, `BLOCKED`를 기록한다. 실제 실행에서 관측한 계약 위반은 `FAIL`, 실행·관측 불가나 증거 부족은 `BLOCKED`다. Codex CLI만 검증했다면 App은 미검증이다. Claude auth unavailable은 Claude만 BLOCKED이며 Codex 결과를 대신 쓰지 않는다.

임시 후보 결과와 현재 사용자 설치 audit은 별도 행으로 보고한다. 사용자 설치의 정상 실행 PASS에는 그 설치의 안전한 사용자 표면에서 관측한 로딩·실행 증거가 별도로 필요하다. 후보 PASS, 파일 parity, controlled fixture PASS를 사용자 설치 PASS로 승격하지 않는다. 필수 native 증거가 없으면 문서·controlled QA만 인도하고 전체 native 완료 판정은 `INCONCLUSIVE`로 남긴다.

종료 시 parent가 모든 child와 loopback listener 종료를 확인하고 필요한 요약·해시·ID·명령·exit code·assertion을 evidence에 보존한다. private 원문에는 credential·개인 세션을 넣지 말고 공유 증거에는 필요한 요약만 남긴다. 생성 때 기록한 정확한 `SMOKE_ROOT`만 제거하고 경로 부재를 확인한다. 사용자 HOME·설치·인증·원본 checkout을 정리 대상으로 삼지 않는다. cleanup 실패도 기록하며 성공으로 처리하지 않는다.
