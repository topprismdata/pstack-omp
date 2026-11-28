# The pstack guide

pstack works best when you stop micromanaging the agent. You describe what you
want and how you'll know it's done. `/poteto-mode` picks the playbook, runs the
other skills as the steps need them, and shows you the evidence. This guide
teaches that habit with realistic prompts.

**In oh-my-pi**, read [the omp adapter](skill://pstack-omp-adapter/SKILL.md) first: it
maps every Cursor name in this guide to an omp tool, skill address, or agent.

Here's what you'll learn:

1. [Set up pstack](skill://pstack-omp-adapter/guide/01-setup.md). Pick your models.
2. [Route work through `/poteto-mode`](skill://pstack-omp-adapter/guide/02-poteto-mode.md). Give it a goal and watch it pick a playbook.
3. [Understand the code](skill://pstack-omp-adapter/guide/03-understand.md). A read-only investigation, then `/how`, `/why`, `/teach`, and `/recall` before you edit anything.
4. [Design the change](skill://pstack-omp-adapter/guide/04-design.md). `/architect`, `/arena`, `/swarm`, `/interrogate`, prototypes, and plans before code locks in a shape.
5. [Build and clean the change](skill://pstack-omp-adapter/guide/05-build-and-clean.md). The build playbooks, `/tdd`, `/unslop`, and `/no-comments`.
6. [Verify and ship](skill://pstack-omp-adapter/guide/06-verify-and-ship.md). Prove behavior on the real app, formally verify what tests rarely reach, vet numbers with `/benchmark-checklist`, then open a focused PR and drive it to merged.
7. [Run work while you sleep](skill://pstack-omp-adapter/guide/07-overnight.md). Long unattended runs with a decision log.
8. [The principles](skill://pstack-omp-adapter/guide/08-principles.md). The 26 rules the skills cite.
9. [Make it yours](skill://pstack-omp-adapter/guide/09-make-it-yours.md). Adapt the workflow to how you work.
10. [Recipes and pitfalls](skill://pstack-omp-adapter/guide/10-recipes-and-pitfalls.md). Worked examples and the traps.

Upstream: https://github.com/cursor/plugins/tree/main/pstack (MIT, Lauren Tan).
