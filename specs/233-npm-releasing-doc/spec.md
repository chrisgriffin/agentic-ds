# Spec: How create-agentic-ds is published once npm stops taking stored tokens

## Overview

`docs/releasing.md` says to publish `create-agentic-ds` with a stored npm token and to replace the token each time it expires. npm [plans to stop accepting direct publishes from such tokens in January 2027](https://docs.npmjs.com/about-access-tokens#direct-publishing-is-being-deprecated), so those steps stop working. The shared release workflow now tries the run's own GitHub identity first ([chrisgriffin/workflows#200](https://github.com/chrisgriffin/workflows/issues/200)), and this repo's stub already allows it.

## Success criteria

- [x] `docs/releasing.md` says how the first version gets published before and after npm's change, what to set on npmjs.com after it, and how to tell that a release used it.
- [x] The release stub's comment says the token is the fallback.
- [x] A system created from the template still carries none of this.
- [x] **Runnable:** `grep -qi "trusted publisher" docs/releasing.md` exits 0. It exits 1 on `develop` today.
