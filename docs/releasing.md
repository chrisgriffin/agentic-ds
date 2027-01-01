# Releasing

A release of agentic-ds is a `vX.Y.Z` tag with a GitHub Release, whose notes are that version's `CHANGELOG.md` entry<!-- init -->, and the create command published to npm as `create-agentic-ds`<!-- /init -->. The Release attaches no file.

## How a release happens

1. Work merges into `develop` through a PR.
2. Every push to `develop` runs `release-pr.yml`. It computes the next
   version from the Conventional Commits since the last `vX.Y.Z` tag,
   updates `package.json` and `CHANGELOG.md`, and keeps one rolling
   `release/next` PR into `main` up to date. A push that only merges `main`
   back into `develop` has nothing to release and changes nothing.
3. The release PR is a draft, and its checks are skipped while it is one. A
   human marks it ready for review, which starts them on the exact tree about
   to ship, waits for them to pass, and merges `release/next` into `main`.
   That merge is the release.
4. The merge runs `create-github-release.yml`, which tags `vX.Y.Z` and
   creates the GitHub Release from that version's `CHANGELOG.md` entry<!-- init -->, and
   then publishes the create command to npm (below)<!-- /init -->.
5. `sync-main-to-develop.yml` merges `main` back into `develop`. When the
   merge conflicts, or `develop`'s ruleset refuses the push, it opens a
   `sync/main-to-develop-*` PR instead, for a human to merge<!-- init -->. In
   the template that job is off: a GitHub App merges `main` back itself, and
   opens the PR only when the merge conflicts<!-- /init -->.

All three files are thin stubs calling the shared release workflows in the
public `chrisgriffin/workflows` repo. The same push to `main` also runs
`deploy-pages.yml`, so the published Storybook follows the release.

## Versioning

- `feat` is a minor bump; `fix`, `perf` and every other type are a patch; a
  `type!:` subject or a `BREAKING CHANGE:` footer is a major, or a minor
  while the version is below `1.0.0`.
- Tags are bare `vX.Y.Z`.
- `release-pr.yml` pushes and opens the release PR with `RELEASE_PR_TOKEN`,
  a personal access token, because GitHub starts no workflows for events
  created by the built-in `GITHUB_TOKEN`: without it, the release PR's
  checks never run on their own.

## Hotfixes

A hotfix is only a change Chris calls a hotfix. It branches off `main` as
`hotfix/<name>`, opens its PR into `main`, and bumps the patch version and
adds its `CHANGELOG.md` entry in that same PR, because it never passes
through `release-pr.yml`. Merging it runs steps 4 and 5 above.

## What this repo ships

- A tag and a GitHub Release: `create-github-release.yml` passes no build command and no assets, so it attaches nothing<!-- init -->; here alone it also publishes the create command (below)<!-- /init -->.
- The Storybook at the repo's GitHub Pages URL, rebuilt by `deploy-pages.yml` from the same push to `main`.

<!-- init -->

- The `create-agentic-ds` npm package, which `npm create agentic-ds` runs: the create command, published to the public npm registry by `create-github-release.yml`, signed in as the workflow run itself (npm's [trusted publishing](https://docs.npmjs.com/trusted-publishers)) with the `NPM_TOKEN` secret as the fallback, through the shared release body's `npm_registry_url`, `npm_provenance` and `NPM_TOKEN`. Those lines sit between `# init` and `# /init` markers, so a created system's copy of the stub publishes nothing: `scripts/init.mjs` strips them and sets the system's `package.json` to its own name and `private`.
- The publish runs in step 4, right after the Release, at the version `package.json` holds on the merge commit, and by hand from the Actions tab on `main` (the stub's `workflow_dispatch`), to retry a publish that failed without cutting another Release. A version the registry already has is skipped, green.
- The package holds `cli/create.mjs`, `cli/defaults.mjs`, `cli/ui.mjs` and `scripts/init.mjs` (`package.json`'s `files`) plus the README and LICENSE npm always adds, and installs nothing with it; `cli/pack.test.mjs` holds that list. The template itself is cloned when the command runs.
- It is published with provenance: npm records which commit and workflow run built it. That needs the job's `id-token: write`, which `create-github-release.yml` grants, and a `repository.url` in `package.json` naming this repo.

Before the first publish, once, by the repo's owner:

1. Pick the npm account that will own `create-agentic-ds`; the first publish claims the name.
2. Make an access token on that account that can publish a package that does not exist yet: a granular token with read and write access to all packages, since one limited to selected packages has none to select. It can be narrowed to `create-agentic-ds` after the first publish. Tick "bypass two-factor authentication": npm requires 2FA on a publish unless the token bypasses it, and CI cannot answer a 2FA prompt. Set its expiry: npm caps a token with write access at 90 days (7 by default), so pick the longest it allows and note the date. npm plans to stop accepting such a token for a publish on February 28, 2027: the shared workflow's [README](https://github.com/chrisgriffin/workflows#_reusable-create-github-releaseyml--the-github-release) says how to publish the first version without one, which carries no provenance.
3. Add it as the `NPM_TOKEN` repository secret before merging the release. Without it the publish job fails after the tag and Release are made; add the secret, then run `create-github-release.yml` by hand on `main`.
4. An expired token fails the publish job the same way a missing one does, with the same fix: replace the secret, then run `create-github-release.yml` by hand on `main`.

Before the second release, once, turn on trusted publishing, which npm only takes on a package that exists. The same README says how, how to tell that a release used it, and when the secret can go. The values to enter for this package on npmjs.com: owner `chrisgriffin`, repository `agentic-ds`, workflow filename `create-github-release.yml`, no environment, and `npm publish` allowed.

<!-- /init -->

## Setting up on GitHub

Once, for a new repo, by its owner: nothing in this repo creates or configures one.

1. Create an empty repository and push `main` to it.
2. Branch `develop` from `main` and push it. Work merges there (step 1 above).
3. In Settings → Pages, set the source to GitHub Actions, so `deploy-pages.yml` can publish the Storybook. Then, in Settings → Environments → `github-pages`, check that the deployment branches include `main`: GitHub fills in only the repository's default branch, and refuses a deploy from any other.
4. Add a `RELEASE_PR_TOKEN` repository secret: a fine-grained personal access token with read and write access to this repo's contents and pull requests. Without it the release PR still opens, but its checks never start on their own.
5. Add a branch ruleset on `main` and `develop` that requires a pull request and the checks `build / ci` and `storybook / ci`. A check is required by its job's name, so renaming a job in `.github/workflows/` means changing the ruleset too.

After that, a release takes two human merges: the `release/next` PR, and then the `sync/main-to-develop-*` PR that step 5 of "How a release happens" opens, because the ruleset on `develop` names no bypass actor and so refuses the sync's push.

<!-- init:fleet -->A copy made with `--fleet` also needs one repository secret, `OPS_GH_TOKEN`, which the mention stub, `claude-mention.yml`, dispatches the mention responder with. The PR gate's `Evaluator` status comes from the loop App's webhook, not from a workflow in the copy. A copy made without `--fleet` keeps no stub, and nothing it keeps reads the secret.<!-- /init:fleet -->
