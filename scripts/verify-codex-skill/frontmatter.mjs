export const domain = "frontmatter";
export const checks = ["YAML frontmatter name check", "hot-path anchor presence"];

const DOUBLE_QUOTED = /^"((?:[^"\\]|\\(?:[0abtnvfre "/\\N_LP]|x[\da-fA-F]{2}|u[\da-fA-F]{4}|U[\da-fA-F]{8}))*)"/;
const DOUBLE_QUOTED_ESCAPES = {
  0: "\0", a: "\x07", b: "\b", t: "\t", n: "\n", v: "\v", f: "\f", r: "\r",
  e: "\x1b", N: "\u0085", _: "\u00a0", L: "\u2028", P: "\u2029",
};

function decodeDoubleQuoted(content) {
  let validCodePoints = true;
  const decoded = content.replace(/\\(x[\da-fA-F]{2}|u[\da-fA-F]{4}|U[\da-fA-F]{8}|.)/g, (_, escape) => {
    if (!/^[xuU]/.test(escape)) return DOUBLE_QUOTED_ESCAPES[escape] ?? escape;
    const codePoint = Number.parseInt(escape.slice(1), 16);
    if (codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
      validCodePoints = false;
      return "";
    }
    return String.fromCodePoint(codePoint);
  });
  return validCodePoints ? decoded : null;
}

function readDescriptionValue(line) {
  if (line.startsWith('"')) {
    const key = line.match(DOUBLE_QUOTED);
    if (!key || decodeDoubleQuoted(key[1]) !== "description") return null;
    return line.slice(key[0].length).match(/^[\t ]*:([^\r\n]*)$/)?.[1] ?? null;
  }
  return line.match(/^(?:description|'description')[\t ]*:([^\r\n]*)$/)?.[1] ?? null;
}

function hasValidDescriptionValue(rawValue) {
  if (!/^[\t ]/.test(rawValue) || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x84\x86-\x9f]/.test(rawValue)) return false;
  const value = rawValue.trim();
  if (value.startsWith("'")) {
    const quoted = value.match(/^'((?:[^']|'')*)'(?:[\t ]+#.*)?$/);
    return Boolean(quoted?.[1].replaceAll("''", "'").trim());
  }
  if (value.startsWith('"')) {
    const quoted = value.match(DOUBLE_QUOTED);
    if (!quoted || !/^(?:[\t ]+#.*)?$/.test(value.slice(quoted[0].length))) return false;
    return Boolean(decodeDoubleQuoted(quoted[1])?.trim());
  }
  const plain = value.replace(/(?:^|[\t ]+)#.*$/, "").trim();
  if (!plain || /^[!&*|>\[\]{},%@`]/.test(plain) || /^[?:-](?:[\t ]|$)/.test(plain) || /:(?:[\t ]|$)/.test(plain)) return false;
  if (/^(?:true|false|null|~|[+-]?\.inf|\.nan)$/i.test(plain)) return false;
  return !/^[+-]?(?:0x[\da-f][\da-f_]*|0o[0-7][0-7_]*|0b[01][01_]*|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:e[+-]?\d+)?)$/i.test(plain);
}

export function hasValidDescription(frontmatter) {
  let foundDescription = false;
  let afterDescription = false;
  for (const line of frontmatter.split(/\r?\n/)) {
    if (/^[\t ]*(?:#|$)/.test(line)) continue;
    if (/^[\t ]/.test(line)) {
      if (afterDescription) return false;
      continue;
    }

    const value = readDescriptionValue(line);
    afterDescription = value !== null;
    if (!afterDescription) continue;
    if (foundDescription || !hasValidDescriptionValue(value)) return false;
    foundDescription = true;
  }
  return foundDescription;
}

export function runFrontmatterChecks({
  skillPath,
  claudeSkillPath,
  requiredSkillHotPathAnchors,
  requiredClaudeSkillHotPathAnchors,
  verifySkillFile,
  assertForbiddenHotPathTemplateSentinels,
  readText,
}) {
  verifySkillFile(skillPath, {
    label: ".codex/skills/ddalggak/SKILL.md",
    hotPathAnchors: requiredSkillHotPathAnchors,
  });

  verifySkillFile(claudeSkillPath, {
    label: "ddalggak/SKILL.md",
    hotPathAnchors: requiredClaudeSkillHotPathAnchors,
  });

  assertForbiddenHotPathTemplateSentinels({
    label: ".codex/skills/ddalggak/SKILL.md",
    text: readText(skillPath),
  });
  assertForbiddenHotPathTemplateSentinels({
    label: "ddalggak/SKILL.md",
    text: readText(claudeSkillPath),
  });
}
