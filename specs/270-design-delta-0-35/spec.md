# Move to design-delta 0.35.0

## Overview

This repo runs [design-delta 0.35.0](https://github.com/chrisgriffin/design-delta/releases/tag/v0.35.0) in place of 0.33.0. Its range, `^0.33.0`, stops at 0.33, so 0.34 and 0.35 never reached it. The new version checks more of each stylesheet, so its findings are compared with the old ones before it lands.

## Success criteria

1. `package.json` declares `design-delta` at `^0.35.0`, `package-lock.json` resolves 0.35.0 from the npm registry, and the files `design-delta dock` writes, formatted with Prettier, match it.
2. The pull request gives the health score and the findings by rule, before and after. No exemption or baseline entry is added, no severity is lowered and no contract is changed.
3. **Runnable:** `npx design-delta --version | grep -qx 0.35.0 && npm run drift:verify` exits 0. It exits 1 on `develop` today, which installs 0.33.0.

## Constraints

- No component, token or doc rule changes. A doc that repeats the version number drops it, so the next move leaves nothing stale.
