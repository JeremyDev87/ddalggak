import { pathToFileURL } from "node:url";
import strictAssert from "node:assert/strict";
import { chmodSync } from "node:fs";
import { extractDocSection } from "../bin/lib/dispatch/show-doc.mjs";
import { extractMarkdownSection } from "./lib/markdown-links.mjs";
import { withTempRepo } from "./test-lib/repo-fixture.mjs";
import { runNodeScript } from "./test-lib/process.mjs";

import {
  assert,
  assertDispatchSlashHelpers,
  assertExit,
  assertIncludes,
  assertShowDocIncludes,
  assertStdout,
  loadCommandContracts,
  makeTempHome,
  parseJsonStdout,
  readFileSync,
  readdirSync,
  rmSync,
  runCli,
  runStatusWithSessionState,
  skillDirFor,
  symlinkSync,
  validSessionState,
  writeDoctorFixture,
  writeExistingInstall,
  writeFileSync,
  existsSync,
  listNames,
  llmsIndex,
  os,
  path,
  pkg,
  rootDir,
  readInstalledManifest,
  readme,
  sha256File,
  DOCTOR_FIXTURE_ROOTS,
} from "./test-lib/cli-fixtures.mjs";

export const cases = [
  {
    name: "show-doc extracts only the H2 from an explicit selected document and fails closed",
    run() {
      const temp = makeTempHome();
      const selectedDocumentPath = path.join(temp, "command-review.md");
      const headings = { review: "Cross-Review Loop" };
      const capture = (command = "review") => {
        let stdout = "";
        let stderr = "";
        const status = extractDocSection(command, headings, {
          selectedDocumentPath,
          stdout: { write(text) { stdout += text; } },
          stderr: { write(text) { stderr += text; } },
        });
        return { status, stdout, stderr };
      };
      try {
        writeFileSync(selectedDocumentPath, "# Command: review\nmetadata sentinel\n## CROSS-REVIEW LOOP\nSELECTED_REVIEW\n### Nested\nnested body\n## Other\nSIBLING_SENTINEL\n");
        const selected = capture();
        assertExit(selected, 0);
        assertStdout(selected, "## CROSS-REVIEW LOOP\nSELECTED_REVIEW\n### Nested\nnested body\n");
        strictAssert.equal(selected.stderr, "");
        writeFileSync(selectedDocumentPath, "## Cross-Review Loop\nEOF_SENTINEL");
        assertStdout(capture(), "## Cross-Review Loop\nEOF_SENTINEL\n");
        writeFileSync(selectedDocumentPath, "## Other\nNO_SELECTED_H2\n");
        const missingHeading = capture();
        assertExit(missingHeading, 1);
        assertStdout(missingHeading, "");
        assertIncludes(missingHeading.stderr, selectedDocumentPath, "missing H2 diagnostic");
        assertIncludes(missingHeading.stderr, headings.review, "missing H2 diagnostic");
        rmSync(selectedDocumentPath);
        const missingFile = capture();
        assertExit(missingFile, 1);
        assertStdout(missingFile, "");
        assertIncludes(missingFile.stderr, selectedDocumentPath, "missing file diagnostic");
        for (const command of ["unsupported", "../review", "toString"]) {
          const unsupported = capture(command);
          assertExit(unsupported, 1);
          assertStdout(unsupported, "");
          assertIncludes(unsupported.stderr, command, "unsupported diagnostic");
          strictAssert(!unsupported.stderr.includes(selectedDocumentPath), "reject unsupported commands before I/O");
        }
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
      strictAssert(!existsSync(temp));
    },
  },
  {
    name: "show-doc은 제목을 공유하는 GJC를 포함해 모든 명령 파일을 개별 선택한다",
    run() {
      let disposable;
      withTempRepo({ rootDir, prefix: "ddalggak-selected-cli-", run(repo) {
        disposable = repo;
        assertExit(runNodeScript("scripts/project-runtime-assets.mjs", ["--write"], { cwd: repo }), 0);
        const cli = (command) => runNodeScript("bin/ddalggak.js", [command, "--show-doc", "--no-update"], { cwd: repo });
        const contracts = loadCommandContracts(repo);
        for (const doc of contracts) {
          // The expected path is independent of the production filename helper.
          const file = path.join(repo, "ddalggak", "references", `command-${doc.command}.md`);
          const text = readFileSync(file, "utf8");
          writeFileSync(file, `${text}\nSELECTED_COMMAND_${doc.command}\n`);
        }
        for (const doc of contracts) {
          const file = path.join(repo, "ddalggak", "references", `command-${doc.command}.md`);
          const text = readFileSync(file, "utf8");
          const result = cli(doc.command);
          assertExit(result, 0);
          assertStdout(result, extractMarkdownSection(text, doc.show_doc_heading));
          assertIncludes(result.stdout, `SELECTED_COMMAND_${doc.command}\n`, "command-key sentinel");
          strictAssert.equal(result.stderr, "");
          if (doc.command === "review" || doc.command.startsWith("gjc-")) {
            rmSync(file);
            const missingFile = cli(doc.command);
            assertExit(missingFile, 1);
            assertStdout(missingFile, "");
            assertIncludes(missingFile.stderr, file, "selected file diagnostic");
            writeFileSync(file, text.replace(`## ${doc.show_doc_heading}`, "## UNSELECTED_H2"));
            const missingHeading = cli(doc.command);
            assertExit(missingHeading, 1);
            assertStdout(missingHeading, "");
            assertIncludes(missingHeading.stderr, file, "selected H2 diagnostic");
            assertIncludes(missingHeading.stderr, doc.show_doc_heading, "selected H2 diagnostic");
            writeFileSync(file, text);
          }
        }
        rmSync(path.join(repo, "ddalggak", "SKILL.md"));
        const withoutSkill = cli("review");
        assertExit(withoutSkill, 0);
        assertIncludes(withoutSkill.stdout, "SELECTED_COMMAND_review\n", "selected document without SKILL");
        const unsupported = cli("unsupported");
        assertExit(unsupported, 2);
        assertStdout(unsupported, "");
        assertIncludes(unsupported.stderr, "Unknown command: unsupported", "unsupported command");
      } });
      strictAssert(!existsSync(disposable), "selected CLI fixture must be removed");
    },
  },
{
    name: "dispatch slash helpers quote ambiguous arguments without changing prefixes",
    run() {
      assertDispatchSlashHelpers();
    },
  },
{
    name: "prompt --print emits slash command",
    run() {
      const result = runCli(["prompt", "--print"]);
      assertExit(result, 0);
      assertStdout(result, "/ddalggak prompt\n");
    },
  },
{
    name: "goal-shaping subcommands --print emit slash commands",
    run() {
      for (const [subcommand, arg, expected] of [
        ["tune", "Clarify goal", '/ddalggak tune "Clarify goal"\n'],
        ["forge", "Make criteria", '/ddalggak forge "Make criteria"\n'],
        ["spark", "Write runtime goal", '/ddalggak spark "Write runtime goal"\n'],
      ]) {
        const result = runCli([subcommand, "--print", arg]);
        assertExit(result, 0);
        assertStdout(result, expected);
      }
    },
  },
{
    name: "제거된 ULW 명령은 help와 --print 모두 알 수 없는 명령으로 거부한다",
    run() {
      for (const subcommand of ["ulw-loop", "ulw-plan", "ulw-research"]) {
        for (const flag of ["help", "--print"]) {
          const result = runCli([subcommand, flag]);
          assertExit(result, 2);
          assertStdout(result, "");
          strictAssert.equal(result.stderr, `Unknown command: ${subcommand}\n`);
        }
      }
    },
  },
  {
    name: "공통 conductor 상태 템플릿은 단계 진행 기록을 유지한다",
    run() {
      const conductor = readFileSync(
        path.join(rootDir, "ddalggak", "templates", "conductor-state.md"),
        "utf8",
      );
      for (const marker of [
        '"phase_ledger": {',
        '"current_phase_id": "phase-1"',
        '"next_phase_id": "phase-2"',
        "do not infer progress from chat history",
      ]) {
        assertIncludes(conductor, marker, `conductor 템플릿 표식 ${marker}`);
      }
    },
  },
{
    name: "gjc subcommands --print emit ddalggak-native slash commands",
    run() {
      for (const subcommand of ["gjc-plan", "gjc-execute", "gjc-team"]) {
        const result = runCli([subcommand, "--print", "demo task"]);
        assertExit(result, 0);
        assertStdout(result, `/ddalggak ${subcommand} "demo task"\n`);
      }
    },
  },
{
    name: "unsupported research alias remains unsupported",
    run() {
      const unsupportedAlias = ["ultra", "research"].join("");
      const result = runCli([unsupportedAlias, "--print", "demo"]);
      assertExit(result, 2);
      assertIncludes(result.stderr, `Unknown command: ${unsupportedAlias}`, "stderr");
    },
  },
{
    name: "등록되지 않은 명령은 출력·문서·실행 경로에서 모두 거부한다",
    run() {
      const temp = makeTempHome();
      const sentinel = path.join(temp, "dispatched");
      try {
        for (const runtime of ["claude", "codex", "hermes"]) {
          const executable = path.join(temp, runtime);
          writeFileSync(executable, '#!/bin/sh\nprintf invoked > "$DDALGGAK_DISPATCH_SENTINEL"\nexit 77\n');
          chmodSync(executable, 0o755);
        }
        const command = "unsupported-command";
        for (const flags of [[], ["--print"], ["--show-doc"], ["--runtime", "claude"], ["--runtime", "codex"], ["--runtime", "hermes"]]) {
          const result = runCli([command, ...flags, "demo"], {
            env: { PATH: `${temp}${path.delimiter}${process.env.PATH}`, DDALGGAK_NO_UPDATE: "1", DDALGGAK_DISPATCH_SENTINEL: sentinel },
          });
          assertExit(result, 2);
          assertStdout(result, "");
          strictAssert.equal(result.stderr, `Unknown command: ${command}\n`);
          strictAssert(!existsSync(sentinel), "등록되지 않은 명령은 런타임 실행을 시도하지 않는다");
        }
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    },
  },
{
    name: "폐기된 profile 명령은 거부하고 기존 Claude 설정 바이트를 보존한다",
    run() {
      const claudeHome = makeTempHome();
      const claudeMd = path.join(claudeHome, "CLAUDE.md");
      const settings = path.join(claudeHome, "settings.json");
      const beforeClaudeMd = Buffer.from("# 기존 Claude 설정\r\n\r\n이 내용을 보존한다.\r\n");
      const beforeSettings = Buffer.from('{ "기존설정": true }\n');
      try {
        writeFileSync(claudeMd, beforeClaudeMd);
        writeFileSync(settings, beforeSettings);
        for (const args of [
          ["profile", "hermes", "--dry-run"],
          ["profile", "hermes", "--print-claude-md-patch"],
          ["profile", "--help"],
        ]) {
          const result = runCli(args, {
            env: { CLAUDE_HOME: claudeHome, DDALGGAK_NO_UPDATE: "1" },
          });
          assertExit(result, 2);
          assertStdout(result, "");
          strictAssert.equal(result.stderr, "Unknown command: profile\n");
          strictAssert.deepEqual(readFileSync(claudeMd), beforeClaudeMd, "CLAUDE.md 바이트를 보존한다");
          strictAssert.deepEqual(readFileSync(settings), beforeSettings, "settings.json 바이트를 보존한다");
          strictAssert.deepEqual(readdirSync(claudeHome).sort(), ["CLAUDE.md", "settings.json"], "새 파일을 만들지 않는다");
        }
      } finally {
        rmSync(claudeHome, { recursive: true, force: true });
      }
      strictAssert(!existsSync(claudeHome), "격리 Claude 홈을 정리한다");
    },
  },
{
    name: "dispatch --print quotes ambiguous args safely",
    run() {
      const result = runCli([
        "plan",
        "--print",
        "simple",
        "two words",
        'quote"here',
        "path\\with\\slashes",
        "line\nbreak",
        "$HOME",
        "`cmd`",
      ]);
      assertExit(result, 0);
      assertStdout(
        result,
        '/ddalggak plan simple "two words" "quote\\"here" "path\\\\with\\\\slashes" "line\\nbreak" "$HOME" "`cmd`"\n',
      );
    },
  },
{
    name: "dispatch -- stops local flag parsing",
    run() {
      const result = runCli([
        "plan",
        "--print",
        "--",
        "--show-doc",
        "two words",
      ]);
      assertExit(result, 0);
      assertStdout(result, '/ddalggak plan --show-doc "two words"\n');
    },
  },
{
    name: "dispatch --show-doc extracts requested section",
    run() {
      const result = runCli(["review", "--show-doc"]);
      assertExit(result, 0);
      assertIncludes(result.stdout, "## Cross-Review Loop", "stdout");
      assertIncludes(
        result.stdout,
        "Full procedure: `references/cross-review-loop.md`",
        "stdout",
      );
      assertIncludes(result.stdout, "Execution contract index:", "stdout");
    },
  },
{
    name: "모든 명령은 간결한 show-doc 계약을 제공한다",
    run() {
      const expectedDisclosures = {
        start: {
          heading: "## Start Workflow",
          fullProcedure: "references/start-workflow.md",
          assets: [
            "templates/worker-brief.md",
          ],
          maxLines: 20,
        },
        review: {
          heading: "## Cross-Review Loop",
          fullProcedure: "references/cross-review-loop.md",
          assets: [
            "templates/review-brief.md",
          ],
          maxLines: 20,
        },
        status: {
          heading: "## Status",
          fullProcedure: "references/status.md",
          assets: [],
          maxLines: 12,
        },
        plan: {
          heading: "## Issue-Ready Plan",
          fullProcedure: "references/issue-ready-plan.md",
          assets: [],
          maxLines: 20,
        },
        issue: {
          heading: "## Plan to Issues",
          fullProcedure: "references/plan-to-issues.md",
          assets: [
            "templates/issue-body.md",
            "templates/epic-body.md",
          ],
          maxLines: 12,
        },
        clean: {
          heading: "## Merge Cleanup",
          fullProcedure: "references/merge-cleanup.md",
          assets: [],
          maxLines: 12,
        },
        ship: {
          heading: "## Ship",
          fullProcedure: "references/ship.md",
          assets: [],
          maxLines: 12,
        },
        retro: {
          heading: "## Retrospective",
          fullProcedure: "references/retrospective.md",
          assets: [],
          maxLines: 12,
        },
        prompt: {
          heading: "## Prompt Optimizer",
          fullProcedure: "references/prompt-optimizer.md",
          assets: [
            "Prompt Safety / Brief Compiler",
            "Prompt Audit",
            "prompt grill-me",
            "Unsafe Prompt Gate",
            "READY_FOR_BRIEF",
            "NEEDS_CLARIFICATION",
            "BLOCKED_UNSAFE",
            "DISCOVERY_ONLY",
            "PROMPT_DONE",
            "source_edit_allowed: false",
          ],
          maxLines: 12,
        },
        tune: {
          heading: "## Tune Goal Brief",
          fullProcedure: "references/tune-goal.md",
          assets: ["source-grounded goal brief", "no source edits"],
          maxLines: 10,
        },
        forge: {
          heading: "## Forge Acceptance Criteria",
          fullProcedure: "references/forge-goal.md",
          assets: ["expected-result", "no source edits"],
          maxLines: 10,
        },
        spark: {
          heading: "## Spark Runtime Goal",
          fullProcedure: "references/spark-goal.md",
          assets: ["copyable runtime goal sentence", "no source edits"],
          maxLines: 10,
        },
        check: {
          heading: "## Local Diff Check",
          fullProcedure: "references/local-diff-check.md",
          assets: [],
          maxLines: 12,
        },
        "gjc-plan": {
          heading: "## Gajae-Code Delegation",
          fullProcedure: "references/gajae-code.md",
          assets: ["gjc_delegate_plan", "allow_mutation: false", "GJC_PLAN_DONE"],
          maxLines: 12,
        },
        "gjc-execute": {
          heading: "## Gajae-Code Delegation",
          fullProcedure: "references/gajae-code.md",
          assets: ["gjc_delegate_execute", "explicit user approval", "GJC_EXECUTE_DONE"],
          maxLines: 12,
        },
        "gjc-team": {
          heading: "## Gajae-Code Delegation",
          fullProcedure: "references/gajae-code.md",
          assets: ["gjc_delegate_team", "external GJC visible-session helpers", "GJC_TEAM_DONE"],
          maxLines: 12,
        },
      };

      for (const [subcommand, contract] of Object.entries(expectedDisclosures)) {
        const result = runCli([subcommand, "--show-doc"]);
        assertExit(result, 0);
        assertShowDocIncludes(subcommand, result.stdout, contract.heading);
        assertShowDocIncludes(
          subcommand,
          result.stdout,
          `Full procedure: \`${contract.fullProcedure}\``,
        );
        for (const asset of contract.assets) {
          assertShowDocIncludes(subcommand, result.stdout, asset);
        }
        const lineCount = result.stdout.trim().split("\n").length;
        assert(
          lineCount >= 3,
          `expected ${subcommand} --show-doc to expose a non-empty section`,
        );
        assert(
          lineCount <= contract.maxLines,
          `expected ${subcommand} --show-doc to stay compact (${lineCount}/${contract.maxLines} lines)`,
        );
      }
    },
  }
];

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  let passed = 0;
  const failures = [];
  for (const testCase of cases) {
    try {
      await testCase.run();
      passed += 1;
      console.log(`[PASS] test-runtime-dispatch: ${testCase.name}`);
    } catch (error) {
      failures.push(testCase.name);
      console.error(`[FAIL] test-runtime-dispatch: ${testCase.name}`);
      console.error(error && error.stack ? error.stack : String(error));
    }
  }
  console.log(`\nSummary: ${passed}/${cases.length} runtime dispatch cases passed.`);
  if (failures.length > 0) process.exitCode = 1;
}
