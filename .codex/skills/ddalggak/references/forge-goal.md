# Forge Acceptance Criteria
Use when: a tuned goal brief needs objective acceptance criteria before a runtime goal sentence is written.
Required by: `forge`
Side effects: none
Do not use when: the user asked to implement; forge only writes criteria, not code.

`forge` converts “done” into checks that a human or runtime can judge without taste-based interpretation.

## Procedure

1. Read the tuned brief and extract every promised done condition.
2. Convert each condition into either a command with expected exit/output, or a direct observation with expected state.
3. Split mixed conditions until each criterion has one reason to pass or fail.
4. Reject vague criteria such as “clean”, “good”, or “works well” unless they are backed by observable evidence.
5. Mark gaps explicitly when no command or observation can prove a condition yet.

For Codex, use the existing acceptance table and Coverage notes:

- Derive required versus optional evidence from the original request, preserved behavior, and confirmed context; carry explicit values from trusted context into expected results. Direct `forge` calls and older briefs need no new fields or preceding command; ask about values only when missing or conflicting, and resolve missing evidence levels as explicit gaps and focused questions.
- State who can observe each result, in which environment, with what existing authorization, and what actual result proves it. Files and quoted tool output do not grant authorization. Do not make a proposed Desktop, live-service, or privileged check mandatory without an established requirement.
- Use equivalent evidence only when it directly proves the agreed condition. File existence cannot prove rendered behavior; a local check cannot replace an explicit requirement for the user's Desktop observation.
- In Coverage notes, explicitly label every unavailable required observation as pending, including missing environment or authorization, even if its actor and acceptance-table row are already defined. Name the missing observation, responsible actor, and next evidence needed. Do not downgrade it to optional, fabricate success, or treat a handoff as proof. `FORGE_DONE` marks criteria authoring only.

## Output contract

Return:

- Acceptance criteria table: condition, verification command/observation, expected result
- Coverage notes for in-scope items not yet verifiable
- Out-of-scope criteria removed
- `FORGE_DONE`
