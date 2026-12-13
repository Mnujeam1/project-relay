# Contributing

Reproduce an issue with a fictional handoff or a temporary test repository. Do not share real project receipts, internal source code, credentials, or agent conversations in public issues.

Run both checks before opening a pull request:

    node --test test/*.test.mjs
    node bin/benchmark.mjs

For new handoff cases, document the expected verdict and why. Keep the decision rules separate from the case inputs and results. Changes that weaken independent verification or silently turn missing evidence into a pass should include a rationale and a regression test.
