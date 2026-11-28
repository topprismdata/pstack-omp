---
name: pstack-engineering
description: "Apply a deterministic investigation and verification loop to any code change: route through the repo's feature map, capture runtime evidence instead of guessing, freeze recurring mistakes into automated checks, and deliver a three-part evidence report. Use for bug hunts, experiment analysis, solver or training-pipeline work, data pipeline refactors, and code review."
---

# pstack evidence loop

A deterministic replacement for "read the code, change it, hope it works". Four
steps, in order. Skipping a step is a defect, not a shortcut.

## 1. Route, do not scan

Before touching anything:

- Look for a feature map at the repo root: `FEATURE_MAP.md`, `docs/FEATURE_MAP.md`,
  or an architecture index. If it exists, use it to find the entry point, the
  upstream caller, and the verification command. Do not wander the tree.
- If it does not exist and the repo is big enough to need one, write it: module
  entry paths, the data or solver contract, and the standard acceptance command
  per module. Keep it under 50 lines. It is an index, not documentation.
  Start from [`references/feature-map-template.md`](skill://pstack-engineering/references/feature-map-template.md).
- Read the target file **and** its callers before editing. A change whose blast
  radius you did not look at is a guess.

## 2. Capture runtime evidence first

Do not reason about what the code probably does. Run it and look.

- **Data and training pipelines.** Print the actual shapes, dtypes, value
  distributions, row counts, and a checksum of the inputs before and after each
  stage. A pipeline is broken when the contract between two stages changes, and
  the contract is visible in the data, not in the source.
- **Optimizers and solvers.** Print the full status code (`OPTIMAL`,
  `FEASIBLE`, `INFEASIBLE`, `MODEL_INVALID`), the objective value, the gap, and
  the conflicting-constraint diagnosis. A process exit code of 0 does not mean
  the solver succeeded.
- **Silent degradation.** When a guard, a memory check, or a device selector
  can lower a setting instead of failing, its output must say so. Check that
  the run log states the value actually used, and that the artifact records it
  too. A run that quietly changed its own protocol is not a passing run.
- **Numeric results.** One run is a data point, not a result. Compare against a
  baseline captured at the same code state, and state the run count.

If a number appears in the report, it came from a run. If it did not, it is an
estimate and must be labeled as one.

## 3. Freeze the mistake you just made

A fix that only fixes this instance is a bug waiting to repeat. In the same
change:

- Make the wrong shape unrepresentable, or the wrong import impossible, at the
  boundary that allowed it — a type, a schema assertion, a lint rule, a
  directory rule, a CI check.
- Prefer a check that fails on the exact mistake you made, and prove it fails:
  show the check red on the old input and green on the new one.
- If the mistake was a wrong number in a document, regenerate that number from
  the artifact instead of editing it by hand, and let the gate check it.

Order of strength: architecture first, then types, then a lint or schema check,
then a test, then documentation. Documentation last, always.

## 4. Deliver the evidence report

The final message of any non-trivial change carries three parts. Missing one is
an incomplete delivery.

1. **Root cause and reproduction.** The trigger condition, the file and line,
   and the exact command that reproduces it.
2. **Before/after runtime comparison.** Actual command output on both sides:
   status codes, metrics, counts, timings. Include the failing output and the
   passing output.
3. **Uncovered boundaries.** What this verification did *not* cover: data
   scales, platforms, hardware, seeds, edge cases. State the residual risk.

A claim without a command and its output is a hypothesis. Say "hypothesis" if
that is what it is.
