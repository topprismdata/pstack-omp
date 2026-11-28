# pstack in oh-my-pi (omp)

Lauren Tan's pstack methodology, ported to omp. Upstream pstack is MIT-licensed
and vendored from https://github.com/cursor/plugins/tree/main/pstack (upstream
LICENSE in `upstream/pstack/LICENSE`; this port's own LICENSE at the repo root).

## What is installed

| Where | What |
| --- | --- |
| `~/.omp/agent/skills/` | 64 skills: 59 pstack + 3 team-kit, rewritten to omp addresses (`skill://<name>`); `setup-pstack` replaces the upstream copy with an omp-native one |
| `~/.omp/agent/skills/pstack-omp-adapter/` | the Cursor → omp mapping table; read it once per session before following any pstack skill |
| `~/.omp/agent/skills/pstack-engineering/` | the four-step protocol and the three-part delivery format |
| `~/.omp/agent/rules/no-unverified-claims.md` | TTSR rule: no result is stated without an observed run |
| `~/.omp/agent/rules/no-silent-exception.md` | TTSR rule: a swallowed exception is a silent failure |
| `~/.omp/agent/rules/enforce-solver-discipline.md` | TTSR rule: the repo's own topology and solvers are the contract; no H3 grid, no heavyweight orchestration framework |
| `~/.omp/agent/extensions/evidence-gate.ts` | refuses to overwrite an unread file; demands a verification command before the turn can end on a code change |
| `~/.omp/agent/agents/poteto-agent.md`, `comment-sicko.md` | the two pstack subagents, as omp task agents |
| `~/.omp/agent/WATCHDOG.md` | the advisor's charter: claims without evidence, root cause without reading, boundaries crossed quietly |
| `~/.omp/agent/config.yml` | `advisor.enabled: true` |

Repo-scoped additions live next to the code they constrain:

- `ort-work/FEATURE_MAP.md` — the feature map for that repo
- `ort-work/.omp/rules/ci-math-single-source.md` — CI math has one home
- `ort-work/.omp/rules/renderer-cli-contract.md` — the renderer's CLI contract

## Rebuilding

```sh
bun run build-omp-package.ts            # installs into ~/.omp/agent
bun run build-omp-package.ts <dir>      # or somewhere else
```

`upstream/` holds the vendored MIT sources; `package-src/` holds the omp-native
files that override or extend them.

## Tests

```sh
bun run test-resolve-path.ts    # path normalization (selectors, separators, drive letters)
bun run test-evidence-gate.ts   # the gate's behavior, with a stubbed ExtensionAPI
```

## Notes on the port

Three upstream assumptions did not survive the move and were rewritten:

1. **Blocking on `agent_end`.** omp treats `agent_end` as notification-only, so a
   block returned there does nothing. The delivery gate uses `session_stop` with
   `{ continue: true, additionalContext }` instead.
2. **Relative skill paths.** `../architect/SKILL.md` does not resolve in omp;
   every cross-skill reference is rewritten to `skill://architect`.
3. **Model slugs.** `claude-opus-5-5-xhigh-fast` is a Cursor slug. omp routes by
   role (`@default`, `@slow`, `@advisor`), so the agent definitions use roles.

`disable-model-invocation: true` was kept on the upstream skills: upstream marks
them slash-invoked only, and omp's equivalent keeps them out of the model's
catalog while leaving them readable through `skill://<name>` and `/skill:<name>`.

## Verified

- This package installs 64 skills. `omp skill list` shows them alongside the
  user's own; 58 are marked hidden, which keeps them out of the model's catalog
  while leaving them readable through `skill://<name>` and `/skill:<name>`.
- `omp ttsr list` shows the three global rules; each triggers on its target
  text and stays quiet on a clean report.
- The repo-scoped rules in `ort-work/.omp/rules/` trigger on a duplicated CI
  table and on a bad renderer invocation, and stay quiet on the correct form.
- The extension loads in every session (`pstack evidence gate loaded` in
  `~/.omp/logs/`), blocks an overwrite of an unread file, and continues a turn
  that changed code without a successful verification command.
- `poteto-agent` and `comment-sicko` spawn through the `task` tool and follow
  their briefs.
- The build fails on any internal link that does not resolve: `skill://`
  targets by exact skill name, relative targets against the file's own
  directory.
