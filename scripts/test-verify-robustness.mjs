#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { escapeRegExp } from "./lib/escape-regexp.mjs";
import { parseSimpleYaml, SIMPLE_YAML_SUPPORTED_FORMS } from "./lib/parse-simple-yaml.mjs";
import { runNodeScript } from "./test-lib/process.mjs";
import { copyRepoWithoutGitAndNodeModules, withTempRepo } from "./test-lib/repo-fixture.mjs";
import { hasValidDescription } from "./verify-codex-skill/frontmatter.mjs";

const rootDir = process.cwd();
const fixtureDir = path.join(rootDir, "tests", "fixtures", "verify-robustness");
function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertJsonEqual(actual, expected, message) {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  assert(actualJson === expectedJson, `${message}: expected ${expectedJson}, got ${actualJson}`);
}

function assertMatch(name, pattern, text, expected) {
  const match = text.match(pattern);
  assert(match?.[1] === expected, `${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(match?.[1])}`);
}

function runProjectionVerifier(cwd) {
  return runNodeScript("scripts/verify-projections.mjs", [], { cwd });
}

function runCodexSkillVerifier(cwd) {
  return runNodeScript("scripts/verify-codex-skill.mjs", [], { cwd });
}

function runProjectRuntimeAssets(cwd, args = []) {
  return runNodeScript("scripts/project-runtime-assets.mjs", args, { cwd });
}

function runRuntimeAssetGenerator(cwd) {
  return runProjectRuntimeAssets(cwd, ["--check"]);
}

function runTokenBudgetReport(cwd, extraArgs = []) {
  return runNodeScript("scripts/project-runtime-assets.mjs", ["--report", ...extraArgs], { cwd });
}

function copyRepo() {
  return copyRepoWithoutGitAndNodeModules({ rootDir, prefix: "ddalggak-verify-robustness-" });
}

const specialInputs = JSON.parse(readFileSync(path.join(fixtureDir, "special-regexp-inputs.json"), "utf8"));

{
  const scenarios = [
    { name: "일반 설명 앞 콜론 구분 공백 누락", line: "description:example\n" },
    { name: "인용된 설명 앞 콜론 구분 공백 누락", line: 'description:"example"\n' },
    { name: "인용된 설명 안 원시 NUL 문자", value: '"valid\0text"' },
    { name: "정리 전 설명 앞 원시 제어문자", value: '\v"valid text"' },
    { name: "인용된 설명 안 원시 C1 제어문자", value: '"valid\u0080text"' },
    { name: "이스케이프된 제어문자와 탭 구분은 허용", line: 'description:\t"valid\\0text"\n', valid: true },
    { name: "닫히지 않은 시퀀스", value: "[review_fixture_unclosed_sequence" },
    { name: "설명 키 누락", line: "" },
    { name: "빈 설명 뒤의 다음 필드를 값으로 읽지 않음", value: "" },
    { name: "CRLF 빈 설명 뒤의 다음 필드를 값으로 읽지 않음", value: "", crlf: true },
    { name: "주석만 있는 설명", value: "# 비어 있음" },
    { name: "큰따옴표 안 공백", value: '"  "' },
    { name: "작은따옴표 빈 문자열", value: "''" },
    { name: "불리언 참", value: "true" },
    { name: "불리언 거짓", value: "false" },
    { name: "널 리터럴", value: "null" },
    { name: "널 물결표", value: "~" },
    { name: "정수", value: "42" },
    { name: "음수 소수", value: "-1.5" },
    { name: "지수 숫자", value: "1e3" },
    { name: "십육진수", value: "0x2a" },
    { name: "무한대", value: ".inf" },
    { name: "숫자가 아닌 수 리터럴", value: ".nan" },
    { name: "인라인 시퀀스", value: "[one, two]" },
    { name: "인라인 매핑", value: "{key: value}" },
    { name: "별칭", value: "*shared" },
    { name: "앵커", value: "&shared text" },
    { name: "태그", value: "!tag text" },
    { name: "리터럴 블록", value: "|" },
    { name: "접힌 블록", value: ">" },
    { name: "닫히지 않은 큰따옴표", value: '"끝나지 않음' },
    { name: "닫히지 않은 작은따옴표", value: "'끝나지 않음" },
    { name: "큰따옴표 뒤 불필요한 문자", value: '"정상" extra' },
    { name: "작은따옴표 뒤 불필요한 문자", value: "'정상' extra" },
    { name: "잘못된 이스케이프", value: '"잘못된 \\q"' },
    { name: "유니코드 범위를 넘는 이스케이프", value: '"\\U00110000"' },
    { name: "이스케이프된 공백만 있는 설명", value: '"\\t\\u0020"' },
    { name: "중복 설명 키", line: "description: first\ndescription: second\n" },
    { name: "일반 문자열과 값 안 해시", value: "한국어 설명#안내", valid: true },
    { name: "일반 문자열 안 아포스트로피", value: "Owner's workflow", valid: true },
    { name: "진법별 숫자가 아닌 일반 문자열", value: "0o9", valid: true },
    { name: "CRLF 정상 설명", value: "정상 설명 # 주석", crlf: true, valid: true },
    { name: "작은따옴표 이스케이프와 인라인 주석", value: "'Owner''s # 안내' # 주석", valid: true },
    { name: "큰따옴표 이스케이프와 인라인 주석", value: '"Run \\"review\\" # 안내" # 주석', valid: true },
    { name: "큰따옴표 유니코드 이스케이프", value: '"\\x41\\u0042\\U00000043"', valid: true },
    { name: "이진수가 아닌 일반 문자열", value: "0b2", valid: true },
    { name: "큰따옴표로 인용된 불리언은 문자열", value: '"true"', valid: true },
    { name: "일반 설명 다음 줄의 들여쓴 이어쓰기", line: "description: 처음\n  이어지는 설명\n" },
    { name: "빈 줄 뒤의 들여쓴 이어쓰기", line: "description: 처음\n\n  이어지는 설명\n" },
    { name: "작은따옴표 설명 뒤의 잘못된 이어쓰기", line: "description: '처음'\n  이어지는 설명\n" },
    { name: "큰따옴표 설명과 주석 뒤의 잘못된 이어쓰기", line: 'description: "처음"\n# 주석\n  이어지는 설명\n', crlf: true },
    { name: "빈 줄과 주석 뒤의 다음 최상위 필드 및 하위 값", line: 'description: 처음\n\n  # 주석\n"metadata":\n  description: 다른 필드\n', valid: true },
    { name: "작은따옴표로 인용한 중복 설명 키", line: "description: 처음\n'description': 두 번째\n" },
    { name: "큰따옴표로 인용한 중복 설명 키", line: '"description": 처음\ndescription: 두 번째\n' },
    { name: "이스케이프로 같은 이름이 된 중복 설명 키", line: 'description: 처음\n"\\u0064escr\\x69ption": ""\n' },
    { name: "작은따옴표로 인용한 단일 설명 키", line: "'description': 처음\n", valid: true },
    { name: "큰따옴표로 인용한 단일 설명 키", line: '"description": 처음\n', valid: true },
  ];
  for (const scenario of scenarios) {
    const description = scenario.line ?? `description: ${scenario.value}\n`;
    const header = `name: ddalggak\n${description}argument-hint: 요청`;
    const frontmatter = scenario.crlf ? header.replaceAll("\n", "\r\n") : header;
    const expected = scenario.valid ?? false;
    const actual = hasValidDescription(frontmatter);
    assert(actual === expected, `${scenario.name}: 설명 유효성 기대값 ${expected}, 실제 ${actual}`);
  }
  console.log(`[test:verify-robustness] 설명 형식 ${scenarios.length}건 통과`);
}

withTempRepo({
  rootDir,
  prefix: "ddalggak-verify-description-",
  run(tempDir) {
    const skillPaths = ["ddalggak/SKILL.md", ".codex/skills/ddalggak/SKILL.md"];
    const originals = skillPaths.map((file) => readFileSync(path.join(tempDir, file), "utf8"));
    const diagnostic = "frontmatter description은 비어 있지 않은 한 줄 문자열이어야 합니다.";
    const sentinel = "review_fixture_invalid_description";
    const scenarios = [
      {
        name: "두 스킬의 인용된 설명과 주석 허용",
        descriptions: ["description: 'Owner''s # 안내' # 주석", 'description: "true" # 주석'],
      },
      {
        name: "Claude 설명의 잘못된 이어쓰기 거부",
        descriptions: [`description: "정상"\n  # 주석\n  ${sentinel}`],
        invalidRoot: 0,
      },
      {
        name: "Codex 설명의 이스케이프된 중복 키 거부",
        descriptions: [null, `description: 정상\n"\\u0064escription": ${sentinel}`],
        invalidRoot: 1,
      },
    ];
    for (const { name, descriptions, invalidRoot } of scenarios) {
      skillPaths.forEach((file, index) => {
        const replacement = descriptions[index];
        const text = replacement ? originals[index].replace(/^description:.*$/m, () => replacement) : originals[index];
        writeFileSync(path.join(tempDir, file), text, "utf8");
      });
      const result = runCodexSkillVerifier(tempDir);
      const output = `${result.stdout}\n${result.stderr}`;
      const expectedExit = invalidRoot === undefined ? 0 : 1;
      assert(result.status === expectedExit, `${name}: 종료 ${expectedExit}이어야 함, 실제 종료 ${result.status}\n${output}`);
      const outputLines = output.split(/\r?\n/);
      skillPaths.forEach((file, index) => {
        assert(outputLines.includes(`- ${file} ${diagnostic}`) === (index === invalidRoot), `${name}: ${file} 설명 진단 불일치\n${output}`);
      });
      assert(!output.includes("    at "), `${name}: 원시 스택을 출력하면 안 됨`);
      assert(!output.includes(sentinel), `${name}: 잘못된 원문을 출력하면 안 됨`);
      console.log(`[test:verify-robustness] ${name}: 종료 ${result.status}`);
    }
  },
});

{
  const expectedIds = [
    "top-level-scalar",
    "empty-top-level-list",
    "two-space-list",
    "two-space-nested-mapping",
  ];
  assertJsonEqual(
    SIMPLE_YAML_SUPPORTED_FORMS.map((entry) => entry.id),
    expectedIds,
    "simple YAML supported-form matrix ids",
  );
  for (const entry of SIMPLE_YAML_SUPPORTED_FORMS) {
    assert(entry.description.length > 0, `${entry.id}: description is required`);
    assertJsonEqual(parseSimpleYaml(entry.sample, entry.id), entry.expected, `${entry.id}: sample parse`);
  }
}

{
  const frontmatter = `${specialInputs.frontmatterKey}: ddalggak\nnameXwithYspecial: wrong\n`;
  assertMatch(
    "frontmatter key regex escapes metacharacters",
    new RegExp(`^${escapeRegExp(specialInputs.frontmatterKey)}:\\s*(.+?)\\s*$`, "m"),
    frontmatter,
    "ddalggak",
  );

  const arrays = `const ${specialInputs.constName} = ["literal"];\nconst requiredXitems = ["wrong"];`;
  assertMatch(
    "const name regex escapes metacharacters",
    new RegExp(String.raw`const ${escapeRegExp(specialInputs.constName)} = \[([\s\S]*?)\];`),
    arrays,
    '"literal"',
  );

  const block = [
    `<!-- ddalggak:generated:start ${specialInputs.generatedBlockName} -->`,
    "body",
    `<!-- ddalggak:generated:end ${specialInputs.generatedBlockName} -->`,
  ].join("\n");
  assertMatch(
    "generated block name regex escapes metacharacters",
    new RegExp(
      `<!-- ddalggak:generated:start ${escapeRegExp(specialInputs.generatedBlockName)} -->\\n([\\s\\S]*?)\\n<!-- ddalggak:generated:end ${escapeRegExp(specialInputs.generatedBlockName)} -->`,
    ),
    block,
    "body",
  );

  const form = `id: ${specialInputs.fieldId}\nid: sourceXofYtruth`;
  assert(
    new RegExp(`\\bid:\\s*${escapeRegExp(specialInputs.fieldId)}\\b`).test(form),
    "field id regex escapes metacharacters",
  );

  const fixtureText = `{"value":"prefix ${specialInputs.rawPayloadPattern} suffix"}`;
  assert(
    new RegExp(`:\\s*"[^"]*${escapeRegExp(specialInputs.rawPayloadPattern)}[^"]*"`).test(fixtureText),
    "readiness pattern regex escapes metacharacters",
  );
}

{
  const tempDir = copyRepo();
  const result = runRuntimeAssetGenerator(tempDir);
  assert(
    result.status === 0,
    `generator --check on clean copy: expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`,
  );
}

{
  const tempDir = copyRepo();
  const result = runProjectRuntimeAssets(tempDir, ["--write"]);
  assert(
    result.status === 0,
    `generator --write for reference grouping regression: expected exit 0, got ${result.status}\n${result.stdout}\n${result.stderr}`,
  );
  const review = readFileSync(path.join(tempDir, "ddalggak/references/command-review.md"), "utf8");
  const metadata = JSON.parse(review.match(/^```json\n([\s\S]*?)\n```$/m)[1]);
  assert(metadata.required_references.includes("cross-review-loop.md"), "review workflow stays required");
  assert(
    !metadata.required_references.includes("security-posture-gate.md"),
    "security posture gate must not be rendered as a base workflow reference",
  );
  assert(
    metadata.required_references.includes("review-quality-contract.md")
      && metadata.conditional_references.includes("package-workflow-release-or-security-posture=security-posture-gate.md"),
    "review quality must be a base gate while security posture stays conditional",
  );
}

{
  const tempDir = copyRepo();
  const statusPath = path.join(tempDir, "core", "commands", "status.yaml");
  const status = readFileSync(statusPath, "utf8");
  const drifted = status.replace('command_order: "030"', 'command_order: "010"');
  assert(drifted !== status, "fixture setup: expected to duplicate status command_order");
  writeFileSync(statusPath, drifted, "utf8");

  const result = runProjectionVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 1, `duplicate command_order must fail, got exit ${result.status}\n${output}`);
  assert(
    output.includes("duplicate command_order 010"),
    `expected command_order duplicate diagnostic\n${output}`,
  );
}

{
  const tempDir = copyRepo();
  const manifestPath = path.join(tempDir, "core", "verification", "manifests", "disclosure-assets.mjs");
  const manifest = readFileSync(manifestPath, "utf8");
  const drifted = manifest.replace(
    '  start: {\n    templates: ["worker-brief.md"],',
    '  start: {\n    references: ["start-workflow.md"],\n    templates: ["worker-brief.md"],',
  );
  assert(drifted !== manifest, "fixture setup: expected to add manual start references");
  writeFileSync(manifestPath, drifted, "utf8");

  const result = runCodexSkillVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 1, `manual disclosure references must fail, got exit ${result.status}\n${output}`);
  assert(
    output.includes(
      "requiredDisclosureAssetsBySubcommand.start.references must not be manually curated; derive reference assets from subcommandExecutionContracts.start.requiredReferences",
    ),
    `expected manual reference disclosure diagnostic\n${output}`,
  );
}

{
  const tempDir = copyRepo();
  const startPath = path.join(tempDir, "core", "commands", "start.yaml");
  const start = readFileSync(startPath, "utf8");
  const drifted = start.replace(
    "stop_condition: \"Stop on stale base, missing issue body/comments, duplicate PR, or required files outside the issue-owned scope.\"",
    "stop_condition: \"Stop on stale base only.\"",
  );
  assert(drifted !== start, "fixture setup: expected to drift start stop_condition");
  writeFileSync(startPath, drifted, "utf8");

  const result = runCodexSkillVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 1, `yaml/manifest stop_condition drift must fail, got exit ${result.status}\n${output}`);
  assert(
    output.includes(".codex/skills/ddalggak/references/command-start.md: command metadata drift"),
    `expected yaml/skill stop condition drift diagnostic\n${output}`,
  );
}

{
  const tempDir = copyRepo();
  const issuePath = path.join(tempDir, "core", "commands", "issue.yaml");
  const issue = readFileSync(issuePath, "utf8");
  const drifted = issue.replace("github_write_allowed: true", "github_write_allowed: false");
  assert(drifted !== issue, "fixture setup: expected to drift issue github_write_allowed");
  writeFileSync(issuePath, drifted, "utf8");

  const result = runCodexSkillVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 1, `yaml github_write_allowed drift must fail, got exit ${result.status}\n${output}`);
  assert(
    output.includes("subcommandExecutionContracts.issue.githubWriteAllowed must derive from modePermissionProfiles['github-write']=true"),
    `expected yaml github_write_allowed drift diagnostic\n${output}`,
  );
}

{
  const tempDir = copyRepo();
  const result = runProjectRuntimeAssets(tempDir, ["--bogus"]);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status !== 0, `unknown option must fail closed, got exit ${result.status}\n${output}`);
  assert(output.includes("unknown option: --bogus"), `unknown option diagnostic missing\n${output}`);
  assert(output.includes("Usage: node scripts/project-runtime-assets.mjs"), `usage output missing\n${output}`);
}

{
  const tempDir = copyRepo();
  const result = runProjectRuntimeAssets(tempDir, ["--write", "--check"]);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status !== 0, `ambiguous --write --check must fail closed, got exit ${result.status}\n${output}`);
  assert(output.includes("--write and --check cannot be used together"), `ambiguous option diagnostic missing\n${output}`);
  assert(output.includes("Usage: node scripts/project-runtime-assets.mjs"), `usage output missing\n${output}`);
}

for (const [fixtureName, expectedMessage] of [
  ["broken-duplicate-key.yaml", "duplicate key: command"],
  ["broken-list-indentation.yaml", "list indentation must be exactly two spaces"],
  ["broken-nested-structure.yaml", "unsupported indentation or nested mapping"],
  ["broken-inline-structure.yaml", "unsupported inline structure for key: required_references"],
]) {
  const tempDir = copyRepo();
  const fixtureText = readFileSync(path.join(fixtureDir, fixtureName), "utf8");
  writeFileSync(path.join(tempDir, "core", "commands", "start.yaml"), fixtureText, "utf8");
  const result = runProjectionVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 1, `${fixtureName}: expected exit 1, got ${result.status}\n${output}`);
  assert(output.includes(expectedMessage), `${fixtureName}: expected output to include ${JSON.stringify(expectedMessage)}\n${output}`);

  const generatorResult = runRuntimeAssetGenerator(tempDir);
  const generatorOutput = `${generatorResult.stdout}\n${generatorResult.stderr}`;
  assert(
    generatorResult.status !== 0,
    `${fixtureName}: expected generator --check to fail closed, got exit ${generatorResult.status}\n${generatorOutput}`,
  );
  assert(
    generatorOutput.includes(expectedMessage),
    `${fixtureName}: expected generator output to include ${JSON.stringify(expectedMessage)}\n${generatorOutput}`,
  );
  assert(
    !generatorOutput.includes("    at "),
    `${fixtureName}: generator must fail with a diagnostic, not a raw stack trace\n${generatorOutput}`,
  );
}

{
  const tempDir = copyRepo();
  const result = runTokenBudgetReport(tempDir, ["--admission"]);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 0, `token budget admission on clean copy: expected exit 0, got ${result.status}\n${output}`);
  assert(output.includes("(root: ddalggak/"), `token budget report must measure the claude root\n${output}`);
  assert(
    output.includes("(root: .codex/skills/ddalggak/"),
    `token budget report must measure the codex root\n${output}`,
  );
  assert(
    output.includes("over-budget 0, missing-budget 0"),
    `token budget admission on clean copy: expected zero findings\n${output}`,
  );
  assert(output.includes("[token-budget] admission gate: pass"), `expected admission pass line\n${output}`);
}

{
  const tempDir = copyRepo();
  const tokenBudgetsPath = path.join(tempDir, "core", "token-budgets.yaml");
  const tokenBudgets = readFileSync(tokenBudgetsPath, "utf8");
  const lowered = tokenBudgets.replace(/^( {4}review:) \d+$/gm, "$1 1");
  assert(lowered !== tokenBudgets, "fixture setup: expected to lower at least one review budget");
  writeFileSync(tokenBudgetsPath, lowered, "utf8");

  const advisory = runTokenBudgetReport(tempDir);
  const advisoryOutput = `${advisory.stdout}\n${advisory.stderr}`;
  assert(
    advisory.status === 0,
    `over-budget advisory report must stay exit 0, got ${advisory.status}\n${advisoryOutput}`,
  );
  assert(advisoryOutput.includes("exceeds budget 1"), `expected over-budget warning in advisory output\n${advisoryOutput}`);

  const admission = runTokenBudgetReport(tempDir, ["--admission"]);
  const admissionOutput = `${admission.stdout}\n${admission.stderr}`;
  assert(
    admission.status === 1,
    `over-budget admission gate must fail, got exit ${admission.status}\n${admissionOutput}`,
  );
  assert(admissionOutput.includes("exceeds budget 1"), `expected over-budget warning in admission output\n${admissionOutput}`);
  assert(
    admissionOutput.includes("[token-budget] admission gate: fail (over-budget 2"),
    `expected admission fail line counting both roots\n${admissionOutput}`,
  );
}

{
  const tempDir = copyRepo();
  const tokenBudgetsPath = path.join(tempDir, "core", "token-budgets.yaml");
  const tokenBudgets = readFileSync(tokenBudgetsPath, "utf8");
  const removed = tokenBudgets.replace(/^ {4}start: \d+\n/m, "");
  assert(removed !== tokenBudgets, "fixture setup: expected to remove one start budget line");
  writeFileSync(tokenBudgetsPath, removed, "utf8");

  const admission = runTokenBudgetReport(tempDir, ["--admission"]);
  const admissionOutput = `${admission.stdout}\n${admission.stderr}`;
  assert(
    admission.status === 1,
    `missing-budget admission gate must fail closed, got exit ${admission.status}\n${admissionOutput}`,
  );
  assert(
    admissionOutput.includes("no budget declared"),
    `expected missing-budget warning in admission output\n${admissionOutput}`,
  );
  assert(
    admissionOutput.includes("missing-budget 1"),
    `expected missing-budget count in summary\n${admissionOutput}`,
  );
}

{
  const tempDir = copyRepo();
  const runtimePath = path.join(tempDir, "core", "runtimes", "claude.yaml");
  const runtime = readFileSync(runtimePath, "utf8");
  const drifted = runtime.replace(
    "projection_roots:\n  - ddalggak\ninstall_targets:\n  - .claude/skills/ddalggak",
    "projection_roots:\n  - ddalggak\n  - .claude/skills/ddalggak\ninstall_targets:\n  - .claude/skills/ddalggak",
  );
  assert(drifted !== runtime, "fixture setup: expected to inject install target into projection_roots");
  writeFileSync(runtimePath, drifted, "utf8");

  const result = runProjectionVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 1, `runtime projection-root drift must fail, got exit ${result.status}\n${output}`);
  assert(
    output.includes("core/runtimes/claude.yaml projection_roots[1] (.claude/skills/ddalggak) must match the claude root declared in core/projections.yaml (ddalggak)"),
    `expected runtime projection-root drift diagnostic\n${output}`,
  );
}

for (const scenario of [
  { name: "Hermes consumer만 복원", consumer: true, descriptor: false },
  { name: "주석 있는 Hermes consumer 복원", consumer: true, descriptor: false, comment: " # restored runtime" },
  { name: "Hermes descriptor만 복원", consumer: false, descriptor: true },
  { name: "Hermes consumer와 descriptor를 함께 복원", consumer: true, descriptor: true },
]) {
  const tempDir = copyRepo();
  if (scenario.consumer) {
    const projectionsPath = path.join(tempDir, "core", "projections.yaml");
    const projections = readFileSync(projectionsPath, "utf8");
    writeFileSync(projectionsPath, projections.replace(
      "projection_roots:\n",
      `projection_roots:\n  hermes:${scenario.comment ?? ""}\n    root: ddalggak\n    runtime: hermes\n`,
    ), "utf8");
  }
  if (scenario.descriptor) {
    const claudePath = path.join(tempDir, "core", "runtimes", "claude.yaml");
    const hermesPath = path.join(tempDir, "core", "runtimes", "hermes.yaml");
    writeFileSync(hermesPath, readFileSync(claudePath, "utf8").replace("runtime: claude", "runtime: hermes"), "utf8");
  }

  const result = runProjectionVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 1, `${scenario.name} 시 실패해야 함, 실제 종료 ${result.status}\n${output}`);
  if (scenario.consumer) {
    assert(output.includes("must declare exactly the claude and codex runtime consumers"), `${scenario.name}: 지원하지 않는 consumer 진단 누락\n${output}`);
  }
  if (scenario.descriptor) {
    assert(output.includes("must contain exactly claude.yaml and codex.yaml runtime descriptors"), `${scenario.name}: 지원하지 않는 descriptor 진단 누락\n${output}`);
  }
}

for (const comment of ["", " # 중복 매핑"]) {
  const tempDir = copyRepo();
  const projectionsPath = path.join(tempDir, "core", "projections.yaml");
  const projections = readFileSync(projectionsPath, "utf8");
  const duplicated = `${projections}\nprojection_roots:${comment}\n  claude:\n    root: ddalggak\n    runtime: claude\n`;
  writeFileSync(projectionsPath, duplicated, "utf8");

  const result = runProjectionVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 1, `중복 top-level projection_roots${comment}는 실패해야 함, 실제 종료 ${result.status}\n${output}`);
  assert(
    output.includes("exactly one top-level projection_roots mapping"),
    `중복 top-level projection_roots${comment} 진단 누락\n${output}`,
  );
}

{
  const tempDir = copyRepo();
  const projectionsPath = path.join(tempDir, "core", "projections.yaml");
  const projections = readFileSync(projectionsPath, "utf8");
  const commented = projections
    .replace("projection_roots:\n", "projection_roots: # 지원 런타임\n")
    .replace("  claude:\n", "  claude: # Claude\n")
    .replace("  codex:\n", "  codex: # Codex\n")
    .replace("    root: ddalggak\n", "    root: ddalggak # Claude 루트\n")
    .replace("    root: .codex/skills/ddalggak\n", "    root: .codex/skills/ddalggak # Codex 루트\n");
  assert(commented !== projections, "정상 런타임 fixture에 주석을 추가해야 함");
  writeFileSync(projectionsPath, commented, "utf8");

  const result = runProjectionVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 0, `정상 Claude/Codex 선언의 주석은 허용해야 함, 실제 종료 ${result.status}\n${output}`);
  assert(output.includes("2 execution runtimes, 2 physical projection roots"), `정상 런타임과 물리 루트가 각각 2개여야 함\n${output}`);
}

{
  const tempDir = copyRepo();
  const referencePath = path.join(
    tempDir,
    ".codex",
    "skills",
    "ddalggak",
    "references",
    "simplicity-deletability-gate.md",
  );
  const reference = readFileSync(referencePath, "utf8");
  writeFileSync(referencePath, `${reference}\n<!-- parity drift fixture: codex-only -->\n`, "utf8");

  const codexResult = runCodexSkillVerifier(tempDir);
  const codexOutput = `${codexResult.stdout}\n${codexResult.stderr}`;
  assert(
    codexResult.status === 1,
    `verify-codex-skill must still fail via the projection-aware verifier, got exit ${codexResult.status}\n${codexOutput}`,
  );
  assert(
    codexOutput.includes("projection-aware verifier failed with exit 1"),
    `expected verify-codex-skill to delegate parity failure to verify-projections\n${codexOutput}`,
  );
  assert(
    !codexOutput.includes("Simplicity / Deletability Gate references must match between .codex and ddalggak directories."),
    `direct duplicate Simplicity parity diagnostic must not return\n${codexOutput}`,
  );

  const projectionResult = runProjectionVerifier(tempDir);
  const projectionOutput = `${projectionResult.stdout}\n${projectionResult.stderr}`;
  assert(
    projectionResult.status === 1,
    `must-match parity drift must fail in verify-projections, got exit ${projectionResult.status}\n${projectionOutput}`,
  );
  assert(
    projectionOutput.includes(
      "parity ledger (must-match): references/simplicity-deletability-gate.md differs between ddalggak/ and .codex/skills/ddalggak/",
    ),
    `expected parity-ledger diagnostic\n${projectionOutput}`,
  );
}

{
  const tempDir = copyRepo();
  for (const rootPath of [path.join("ddalggak"), path.join(".codex", "skills", "ddalggak")]) {
    const referencePath = path.join(tempDir, rootPath, "references", "frontend-design-gate.md");
    const reference = readFileSync(referencePath, "utf8");
    const drifted = reference.replace(
      "Required by: Quality Lens Router gate family `frontend-design`.\n",
      "",
    );
    assert(drifted !== reference, `fixture setup: expected to remove frontend-design admission header in ${rootPath}`);
    writeFileSync(referencePath, drifted, "utf8");
  }

  const result = runCodexSkillVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 1, `unrequired reference admission header drift must fail, got exit ${result.status}\n${output}`);
  assert(
    output.includes("ddalggak/references/frontend-design-gate.md missing required reference admission header fields"),
    `expected source-root admission header diagnostic\n${output}`,
  );
  assert(output.includes("Required by:"), `expected missing admission field in diagnostic\n${output}`);
}

{
  const tempDir = copyRepo();
  const referencePath = path.join(tempDir, "ddalggak", "references", "frontend-design-gate.md");
  const reference = readFileSync(referencePath, "utf8");
  const drifted = reference.replace("## review", "## Frontend Design Review Gate");
  assert(drifted !== reference, "fixture setup: expected to drift a canonical gate stage heading");
  writeFileSync(referencePath, drifted, "utf8");

  const result = runCodexSkillVerifier(tempDir);
  const output = `${result.stdout}\n${result.stderr}`;
  assert(result.status === 1, `gate stage-heading drift must fail, got exit ${result.status}\n${output}`);
  assert(
    output.includes("ddalggak/references/frontend-design-gate.md must use canonical stage headings"),
    `expected gate stage-heading diagnostic\n${output}`,
  );
  assert(output.includes("## review"), `expected missing canonical stage in diagnostic\n${output}`);
}

console.log("[test:verify-robustness] passed");
