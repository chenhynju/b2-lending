# Wallet review race regression — 2026-11-30

AI-Assisted Self-Assessment; scoped frontend fix, not a protocol audit.

## Defect and fix

On base commit c9d504d, an outstanding deposit preview can resolve after the user edits the amount. The input handler clears confirmation, but the old response reinstates it. A wallet event during the preview can similarly attach an old computation to the new mutable account/epoch. An outstanding position refresh can render after the wallet context has changed.

The review now snapshots account, epoch and form inputs before awaiting RPC. A monotonic review version invalidates outstanding work on input changes, wallet events and newer reviews. Only the current version may publish a pending action. Position reads capture the originating account and suppress stale renders and success messages.

Existing transaction-time chain/account checks remain in place. No contract or financial formula changed.

## Evidence

Before the fix, the new regression failed with Stale quote must not enable confirmation (false !== true) after the unchanged-wallet control passed.

- node scripts/wallet_review_test.cjs: five cases PASS (normal quote, input edit, account change, stale position response, overlapping out-of-order quotes).
- node scripts/wallet_context_test.cjs: five existing send/receipt context cases PASS.
- python3 scripts/local_smoke.py --browser: PASS; 28 script transactions on ephemeral Anvil and existing Chromium wallet/liquidation acceptance.
- [Source hashes and summary](../../evidence/wallet-review-20261130/summary.json)
- [Regression output](../../evidence/wallet-review-20261130/regression.txt)
- [Integration output](../../evidence/wallet-review-20261130/integration.txt)
- [Browser acceptance](../../evidence/wallet-review-20261130/browser.json)
- [Browser transaction receipts](../../evidence/wallet-review-20261130/browser-wallet-transactions.json)
- [Local settlement receipts](../../evidence/wallet-review-20261130/local-smoke.json)

Delayed RPC races are controlled Node VM tests; the browser run verifies existing real-local-chain flows. Neither proves a browser extension wallet, public hosted release or independent security audit. Contract fuzz/invariant campaigns were not rerun for this frontend-only change. CI is updated to run both regression scripts, but remote CI has not been run for this branch.

## Reproduce

Use the pinned Linux Node/Foundry toolchains and installed Playwright browser from the repository runbook. Run the two Node commands above, then the local browser command with isolated ports 18545/18080 free.

Interview exercise: explain why clearing a confirmation button is insufficient while an old promise is unresolved, and why submission-time wallet checks complement review-time snapshot checks.
