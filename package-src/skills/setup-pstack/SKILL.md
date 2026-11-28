---
name: setup-pstack
description: Configure which models pstack uses per role and at what reasoning budget in oh-my-pi. Writes the omp `modelRoles` mapping in `~/.omp/agent/config.yml` and records the choice in `~/.omp/agent/rules/pstack-models.md`. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack (oh-my-pi)

omp has no per-skill model file. Model roles live in one place: the `modelRoles`
map in `~/.omp/agent/config.yml`. A pstack role is therefore an omp role name
plus the model that role should run on.

Read [the omp adapter](skill://pstack-omp-adapter) once per session first. It
maps the Cursor names used in the upstream pstack skills onto omp.

## Steps

### 1. Detect available models

Enumerate the model slugs omp accepts in this session. The dependable sources are
the `modelRoles` already in `~/.omp/agent/config.yml` and the model list the
user's provider exposes. If you cannot detect any, ask the user to paste the
slugs they have access to. Never write a slug you have not confirmed.

`inherit-parent` and `auto` are always valid: they mean "run on the parent chat
model", so they never fail detection.

### 2. Load current state

Read `~/.omp/agent/config.yml`. The `modelRoles` map is the current state.

If `~/.omp/agent/rules/pstack-models.md` exists, it is the human-readable record
of the last setup run: its `# budget` line and its role lines are what the user
chose. Its values win over omp defaults; the config file is what actually takes
effect, so the two must agree.

If the rule file exists but the config's `modelRoles` does not match it, the
config is out of date — say so and offer to re-apply the rule file. If the rule
file is missing, start from the omp defaults below.

### 3. Budget, map, and confirm

**(a) Ask for a budget.** Offer these three options with these exact labels, and
name the current budget when the rule records one. With no rule, say that
`large` matches the defaults.

- `large — xhigh reasoning`
- `medium — high reasoning`
- `small — medium reasoning`

**(b) Apply it.** Build the working table from the defaults below. On a re-run,
keep any role the user changed. Map each role to an omp model slug plus an
effort suffix when the provider supports one, such as `minimax-code-cn/MiniMax-M3.1-Flash:high`.

Effort ladder: `xhigh` > `high` > `medium` > `low`. `large` keeps the role's
default effort, `medium` lowers it one step, `small` lowers it two steps. A role
already at the bottom of the ladder stays there. No role runs above `xhigh`.

**(c) Show the roles and confirm.** Show every role with its model, marking any
slug that is not in the detected set as needing a choice. Ask whether to accept
as-is or change specific roles. Prefer the `ask` tool; if it is unavailable,
ask in plain text.

### 4. Validate

Every real slug written must be in the detected set and at `xhigh` or below.
`inherit-parent` and `auto` always pass. If a chosen slug is not available, stop
and ask again.

### 5. Write the config, the agent files, and the rule

**Config (this is what takes effect).** Merge into the `modelRoles` map in
`~/.omp/agent/config.yml`, keeping every unrelated key and every role this skill
does not own:

```yaml
modelRoles:
  default: minimax-code-cn/MiniMax-M3.1-Flash
  advisor: zhipu-coding-plan/glm-5.3-flash:auto
  smol: minimax-code-cn/MiniMax-M3.1-Flash
  slow: zhipu-coding-plan/glm-5.3-flash:auto
```

Edit the file in place. Do not rewrite unrelated sections, and do not reorder
keys the file already had.

**Agent files (this is what routes a role).** omp picks a subagent's model from
the agent definition, not from a rule line. So every role you gave a model gets
an agent file in `~/.omp/agent/agents/<role>.md` whose frontmatter names the
model's role alias:

```markdown
---
name: swarm-worker
description: A pstack worker that runs one step of a swarm.
model: "@swarm-workers"
---

Run the assigned step, then report what you built, the commands you ran with
their output, and what you did not verify.
```

Write one file per role that has its own model. A role whose value is
`inherit-parent` or `auto` gets no file: it runs on the parent chat model.
Use the role's own name as the `modelRoles` key, and write that key's concrete
model into `config.yml` above.

**Rule (the human-readable record).** Write
`~/.omp/agent/rules/pstack-models.md` with no frontmatter, then the comment
lines, the `# budget` line, and one line per role. Overwrite the whole file so
re-runs stay idempotent. Shape:

```
# pstack model configuration. One line per role. Delete a line to fall back to the omp default.
# `inherit-parent` or `auto` as a value: the role runs on the parent chat model.
# budget: large (xhigh)
feature, refactoring: minimax-code-cn/MiniMax-M3.1-Flash
bug-fix: minimax-code-cn/MiniMax-M3.1-Flash
judgment and prose: minimax-code-cn/MiniMax-M3.1-Flash
arena runners: zhipu-coding-plan/glm-5.3-flash:auto
swarm workers: minimax-code-cn/MiniMax-M3.1-Flash
```

A role with no line keeps the omp default. To restore a default, delete that
role's line. Never put the role lines in `CLAUDE.md`, `AGENTS.md`, or
`WATCHDOG.md`.

For a panel role (Cursor's "one subagent per model in a list"), write one agent
file per seat — `arena-runner-a`, `arena-runner-b` — and one `modelRoles` entry
per seat. omp has no per-call model, so a seat is an agent, not a list entry.

### 6. Confirm

Tell the user which file was changed, what the budget is, and that the mapping
applies to new sessions. Re-running this skill updates it.

### 7. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof (a
`verify-*` skill, or an existing harness). If not, offer once: "want a
project-local verification skill, so agents can drive the app the way a user
does and prove changes work? I can generate one with
`/create-verification-skill`." On yes, invoke `/create-verification-skill`
(resolves wherever pstack is installed: workspace, user, or plugin). On no,
move on without pushing.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill (a project
skill that runs a model checker, a proof, or another verifier against the code).
If not, offer once: "want a formal verification skill, so agents can prove a key
property of your code holds in every case in scope, not only the cases tests
reach? I can generate one with `/create-formal-verification-skill`." On yes,
invoke `/create-formal-verification-skill`. On no, move on without pushing.
