# Spec: clear Knip's findings and turn on the knip check

Issue: chrisgriffin/agentic-ds#100

## Success criteria

1. Everything Knip reports that is truly unused is deleted.
2. Each real entry point Knip cannot see is declared in this repo's `knip.json`, the only config file this adds.
3. The repo's call of the shared Node CI passes `knip: true`.
4. **Runnable:** `npx --yes knip@6.46.1` exits `0` (it exits `1` on `develop`).
5. The repo's own verify gate is green.
