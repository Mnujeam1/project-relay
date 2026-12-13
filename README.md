# Project Relay | Verify coding-agent handoffs

**"Done" is a claim. A clean revision and its checks are evidence.**

A local-first gate for switching between Codex, Claude Code, or another coding assistant on the same Git project. No agent APIs, cloud account, package install, session transcripts, or tokens are needed.

[Open the public demo](https://project-relay.mnujeam.chatgpt.site) · [Contributing](CONTRIBUTING.md)

This is an early public prototype. We have tested the implementation and synthetic cases; we do not yet claim external adoption.

## Try it

Requires Node.js 22+ and Git. The visual preview does not run checks; it verifies the consistency of supplied records.

    python3 -m http.server 8080 --bind 127.0.0.1 --directory web

Open http://127.0.0.1:8080. Or use the CLI:

    node bin/relay.mjs snapshot --repo /path/to/project
    node bin/relay.mjs run --repo /path/to/project --record /outside/handoff.json --policy /outside/trusted-policy.json

Store the handoff and policy outside the target repository so they do not make the worktree dirty. Start from the templates directory. Set the full candidate SHA in the agent record. The **project owner**, not the agent, picks the checks in the separate policy.

- **snapshot:** Reads Git HEAD, branch and clean/dirty state; no testing, Git writes, or local paths reported.
- **verify:** Compares an uploaded combined JSON file with the separately supplied policy, without running anything. External CI reports are not fetched or authenticated.
- **run:** Runs only literal executable/argument arrays from the owner’s trusted policy, records exit outcomes and detects observed revision/worktree changes. Run only in a trusted checkout: project tests are still executable code. It does not promote, push, merge, deploy, fix dependencies, or run commands supplied in the agent handoff. Temporary changes reverted before a snapshot are not detected.

To hand off, give the next assistant the verdict, exact SHA and named blockers. Review the optional agent template before adding it to your project's existing instructions. Project Relay does not edit AGENTS.md or CLAUDE.md.

## Benchmark

    node --test test/*.test.mjs
    node bin/benchmark.mjs

All 20 cases are fictional. The baseline accepts an agent's “done” claim without checking; it is not a measured run of Codex or Claude. The evaluator measures verdict, issue matching and false completion clearance. Real deployment still needs evaluation with independently labeled, authorized project history. Exit codes: 0 verified, 2 blocked, 3 unverified or in progress, 64 usage, 1 operational error. A verified report is not independent proof of code quality, merge, release, or untested behavior.

Related work: [AgentCarry](https://github.com/Jettlin927/agentcarry) migrates context across tools, and [Cross Agent Handoff](https://github.com/kristianrolando/cross-agent-handoff) preserves context and file freshness. Project Relay is narrower: test a single completion claim against a user-controlled check policy for the exact Git revision.

[MIT](LICENSE).
