---
name: pstack-omp-adapter
description: "Maps the Cursor names used inside pstack skills onto oh-my-pi (omp) tools, skills, agents, and model roles. Read once per session before following any pstack skill, and whenever a pstack skill names a tool, a slash command, a skill path, or a model slug you cannot resolve."
---

# pstack in oh-my-pi (omp)

pstack was written for Cursor. This file is the translation table. Everything else
in `skill://pstack-*` still holds; only the names change.

## Skills

A pstack skill is a directory with a `SKILL.md`, so its address is a URI, not a
relative path:

| pstack (Cursor) | omp |
| --- | --- |
| `../<name>/SKILL.md` | `skill://<name>` |
| read a leaf principle skill | `skill://principle-<kebab-name>` (e.g. "the prove-it-works principle" → `skill://principle-prove-it-works`) |
| read a skill's bundled file | `skill://<name>/<relative-path>` (e.g. `skill://poteto-mode/playbooks/bug-fix.md`) |
| `/poteto-mode` (Cursor slash command) | `/skill:poteto-mode` in the composer; `skill://poteto-mode` when an agent reads it |
| user picks a skill from the menu | type `/skill:<name>` |
| "your skill catalog hides this skill" | true: skills marked `disable-model-invocation` are hidden from the catalog but still readable via `skill://<name>` |

Most pstack skills are hidden from the catalog on purpose. To read one, use its
`skill://` URI. Do not conclude a pstack skill is missing because the catalog
does not list it.

## Tools

| pstack (Cursor) | omp |
| --- | --- |
| `Read` | `read` |
| `Write` | `write` |
| `Edit` | `edit` (hashline patch anchored on a `[path#TAG]` tag from a prior `read`) |
| `Grep` | `grep` |
| `Glob` | `glob` |
| `Bash` | `bash` |
| `Task` (subagent) | `task` with `agent:` (see the Agents table) |
| `AskQuestion` | `ask` (the tool renders a form; in print mode it is absent — ask in plain text) |
| todolist tool | `todo` (a plan list) |
| `WebFetch` | `web_search`, then `read` the URL |
| computer / browser | `eval` → `browser` prelude, or `bash` + `curl` |
| `update_state` routine (Cursor Automations) | not available; keep the state in the session, or write it to a file |

## Agents

| pstack (Cursor) | omp |
| --- | --- |
| `subagent_type: generalPurpose` (or "spawn `generalPurpose`") | `task` with `agent: "task"` — that is the general-purpose delegate |
| spawn a generalist delegate | `task` with `agent: "task"` |
| a read-only explorer | `task` with `agent: "scout"` |
| a reviewer that reports findings | `task` with `agent: "reviewer"` |
| a security reviewer | `task` with `agent: "security-reviewer"` |
| `poteto-agent` | `task` with `agent: "poteto-agent"` (bundled by this package) |
| `comment-sicko` | `task` with `agent: "comment-sicko"` (bundled by this package) |
| `environment: "cloud"` | not available; omp subagents run in-process, optionally on a linked git worktree |
| `run_in_background: true` | omp subagents already run in the background; there is no field to set |
| `model:` slug in a kickoff | put the model in the agent's own frontmatter (`model: "@slow"`), or route by role. A per-call `model:` on a task item is **rejected** unless the operator set `task.perCallModel: on` |

## Models

Cursor model slugs (`claude-opus-5-5-xhigh-fast`) do not exist in omp. Use omp
role aliases instead, and let `setup-pstack` resolve them:

| pstack intent | omp role |
| --- | --- |
| main executor | `@default` |
| cheap helper | `@smol` |
| deep reasoning | `@slow` |
| independent second opinion | `@advisor` |
| per-role mapping | `modelRoles:` in `~/.omp/agent/config.yml` |

### How a role's model is actually chosen

omp resolves a subagent's model from the **agent definition**, not from the
calling skill:

1. `task.agentModelOverrides[<agent>]` in `config.yml`
2. the agent file's frontmatter `model:` (a role alias like `@slow` expands
   through `modelRoles`)
3. the parent session's model

So a pstack role line such as `swarm workers: <model>` in
`~/.omp/agent/rules/pstack-models.md` is a *record of intent*, not a routing
mechanism. To honor it, the role needs an agent file whose frontmatter names
that model — `~/.omp/agent/agents/<role>.md` with `model: "@<role>"`, and
`modelRoles.<role>` in `config.yml`. `setup-pstack` writes both.

A `model:` on a task item is a different thing: it is a per-call override, and
omp **rejects** it unless the operator set `task.perCallModel: on`. The pstack
skills that say "spawn with model X" mean the routing above, not a per-call
override.

### Panels and lists

Cursor lets one role be a list of models, one subagent per entry, and lets a
judge pool pick a model from another vendor. omp has no per-call model, so a
panel becomes one agent file per seat, each with its own role alias:

```
~/.omp/agent/agents/arena-runner-a.md   model: "@arena-runner-a"
~/.omp/agent/agents/arena-runner-b.md   model: "@arena-runner-b"
~/.omp/agent/agents/arena-judge.md      model: "@arena-judge"
```

The cross-vendor rule ("the judge is never from the parent's vendor") has no
omp equivalent. Pick the seats yourself, and say which constraint you gave up.


## Paths

| pstack (Cursor) | omp |
| --- | --- |
| `.cursor/skills/<name>/` | `.omp/skills/<name>/` (project) or `~/.omp/agent/skills/<name>/` (user) |
| `~/.cursor/rules/<rule>.mdc` | `~/.omp/agent/rules/<rule>.md` |
| `.cursor/worktrees/<repo>/<x>` | `omp worktree` (managed git worktree) |

## Cursor-only features

Skip them with one line, then continue. Do not stop, ask, or retry.

- Cursor Automations (routines, `update_state`, `SendToUser`) — no omp equivalent.
- Bugbot — no omp equivalent; a PR review is an ordinary `task` with `agent: "reviewer"`.
- Cursor cloud agents — no omp equivalent; omp `task` subagents run locally.
- The Cursor plugin marketplace — this package is the install; there is nothing to add.

## How the pieces fit

- The **evidence gate** (bundled as an extension) refuses to overwrite a file the
  agent never read, and refuses to end a turn that changed code without a
  successful verification command afterwards.
- The **pstack-engineering** skill carries the four-step protocol and the
  three-part delivery format.
- The **rules** in this package carry the two machine-checked constraints.
- The **advisor** reviews turns independently. Its charter is in
  `~/.omp/agent/WATCHDOG.md`.
