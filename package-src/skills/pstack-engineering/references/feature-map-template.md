# FEATURE_MAP — <repo>

Index only. Read it, then open the file it names. Do not scan the tree.

Keep this under 50 lines. It is an index, not documentation. If a table grows
past "what a newcomer needs to start", the detail belongs in the file, not here.

## Module entry points

| Path | Owns | Open it when |
| --- | --- | --- |
| `<path/to/entry.py>` | <one line: what this module owns> | <the situation that sends you here> |

## Data and solver contracts

| Contract | Where it lives | Invariant |
| --- | --- | --- |
| <name of the contract> | `<path or artifact>` | <the invariant that must not change> |

## Acceptance commands

| Command | Checks |
| --- | --- |
| `<the repo's gate command>` | <what it proves> |

Run the gate after any change that moves a published number, an arm, a seed, or
a device. Numbers quoted in docs are parsed back and compared to the artifacts —
never hardcode an expected value in the gate.

## Filling this in

- **Module entry points**: the smallest set of files that covers the whole
  repo. One row per pipeline stage or subsystem, not per file. Name the
  artifact each stage writes, so "where do I look for the result" has an answer.
- **Data and solver contracts**: the invariants that break silently. A schema
  version, a label format, a status code that must be `OPTIMAL` and not merely
  exit 0, a hash that ties an artifact to the code state that produced it.
  Every row here should be something a gate can check.
- **Acceptance commands**: the commands that prove the change works, newest
  first. If the repo has one gate that covers most changes, it goes first.
