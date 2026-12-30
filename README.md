# agentic-ds

A design system template an agent can build in and keep honest.

It holds design tokens in the [DTCG](https://www.designtokens.org/tr/2025.10/format/) format, built into CSS custom properties by [token-forge](https://github.com/chrisgriffin/token-forge); React components with CSS Modules, each with a contract, a story and a test; Storybook; and the [design-delta](https://github.com/chrisgriffin/design-delta) gate, which fails CI when code and contracts disagree, or when a component has no contract at all.

<!-- init -->

The [project page](https://chrisgriffin.io/projects/agentic-ds) explains the decisions behind this template.

> This repo is built in layers, each a merged build: the tokens, the components with contracts, the Storybook, the agent layer, and the release flow. One command turns it into a named system of your own: see [Starting your own](#starting-your-own).

<!-- /init -->

## Starting your own

```bash
npm create agentic-ds
```

Run it in the folder that will be the system, usually a fresh clone of the repo you made for it, or point it at another with `--dir <path>`. The folder names the system unless `--name` does. It asks for a custom property prefix and your GitHub username (or takes them as `--prefix` and `--owner`, with `--author <name>`, `--description <text>` and `--figma-file <key>` when you want them), copies the template's default branch in and runs the init script there. The folder must be empty, or in a git repository with nothing uncommitted or ignored under it, so git can give back every file it replaces (a GitHub repo's first README and LICENSE, say); it names each one before its next steps. A repository keeps its history and branch; a folder that is not in one gets a new repository on `main`, the branch its build check and Pages deploy run on. Without `--author` it says which name it writes into `LICENSE`: git's `user.name`, else `--owner`. It needs Node 22.15 or later, git and no account or token.

`npm create agentic-ds` runs the latest release of the create command, which npm holds as `create-agentic-ds`; with npm, flags go after a `--`, as in `npm create agentic-ds -- --prefix my --owner my-username`. `npx github:chrisgriffin/agentic-ds` runs the default branch's copy instead, and takes the flags as they are; npm 12 needs `npx --allow-git=root github:chrisgriffin/agentic-ds`, since it fetches nothing from git unless told to. Either way the template it copies in is the default branch's.

In a copy you made by hand, run the init script yourself:

```bash
node scripts/init.mjs --name my-system --prefix my --owner my-username [--author <name>] [--description <text>] [--figma-file <key>]
```

One run rewrites the name, the `--ads-*` prefix and the owner everywhere they appear, writes `--author` into `LICENSE` and `--description` into `package.json` and the intro above, writes the Figma file key into the Code Connect stubs when given one (its next steps then print the `design` block and the commands that [compare with the file](#comparing-with-figma)), installs with `npm ci` from the template's lock file (renamed, never re-resolved, so whichever npm you run it with, CI's `npm ci` accepts it; if you already installed in the copy, it first restores the committed lock, and stops when there is none), or, in a folder an npm workspace includes, with `npm install`, which adds the system to the lock file at the workspace's root and leaves every version already there as it is (a package the system needs newer goes in the system's own folder; when that is React, move the workspace to the newer one, or an app there and the system each load their own), docks the engine, runs `npm run verify`, builds the Storybook and then removes itself, its CI check, the create command and its npm publish, the template's `specs/`, the release entries in `CHANGELOG.md` (only its preamble stays, and the version starts at `0.0.0`) and this section; the system's `package.json` carries your name and `private: true`. Pass `--fleet` to keep `claude-mention.yml`, which needs a private operator behind it, and `CLAUDE.md`'s pointer to the fleet's shared build rules; without it both are removed. Nothing is committed: read the diff, then commit.

Then open Claude Code in the new folder and run `/setup-system`. It asks what the system is for, how other projects get it, its fonts and brand color, and which of the template's examples and decision records to keep; then it rewrites the docs that still describe the template, sets the brand tokens, runs `npm run verify` and the Storybook build, and deletes itself. It commits nothing either. An agent already in a session elsewhere reads the skill's file, as the create command's next steps say, and takes any answers its brief already gives. Putting the new system on GitHub is the owner's to do: `docs/releasing.md` lists the steps.

To watch the create command run from a checkout of the template, run `npm run demo`: it sets up a fresh `demo-ds` folder in your temp folder with the prompts live, so Enter takes each default, then prints the folder and a count of what `git status` shows there. The template it copies is the last commit (it warns when you have uncommitted changes); the create command itself runs from your files. Flags after `--` go to the create command: `npm run demo -- --no-init` stops after the copy, and `--dir` sets up, and reports on, a folder of your own instead. `--clean` is the demo's own flag, never passed on, and it is taken alone: when you are done, `npm run demo:clean` (the same as `npm run demo -- --clean`) removes the `demo-ds` folder and runs nothing else; it never removes a folder `--dir` named. The `--` is required: `npm run demo --clean` is a flag to npm, which runs a full demo and rebuilds the folder.

## Tokens

- `tokens/json/primitives/` holds literal values (a neutral ramp, one brand ramp, a spacing scale, two font families, a type scale, radii, durations). Each is named for its value (`spacing.16`, `radius.8`). A component never uses a primitive.
- `tokens/json/semantics/` aliases primitives by role (`color.bg.default`, `inset.md`). Colors carry a `light` and a `dark` mode. This is the tier a component uses.
- `tokens/json/components/` is optional, and ships empty. A component token belongs to one component: one file per component (`badge.json`), ids that start with its name (`badge.bg`), each `$value` exactly one alias of a semantic token (`"{color.surface.primary.default}"`). The build stops on a literal, an alias of a primitive or of another component token, a `$extensions.mode` of its own, an id that does not start with its file's name, or a file named for a primitive or semantic group (`color.json`).
- Each tier can hold folders of its own, read to any depth. The build stops on a token that two files define, and names both, and on a token nested under another.
- `npm run build:tokens` runs [token-forge](https://github.com/chrisgriffin/token-forge), which writes `tokens/css/tokens.css`: every semantic token but the font sizes as `--ads-<id>`, with every primitive's value written in. `tokens.config.mjs` holds the build's options: the prefix, the themes, reduced motion, and the color pairs that must reach 4.5:1 in both themes or the build stops. Storybook, `ds add token` and the MCP server work while a pair fails, so you can fix it with them.
- Sizes are px in the token files and rem in the CSS, so they follow the reader's font size.
- A text style (`typography.body.md`) sets a font family, size, weight and line height together: `font: var(--ads-typography-body-md)`. It is named for a role and the font size it uses. A font size ships only inside one, and each part is a property too (`--ads-typography-body-md-font-size`). Each holds its final value, so a project that overrides `--ads-font-family-body` changes no text style: it overrides the part (`--ads-typography-body-md-font-family`). `font` carries no letter spacing, so a text style whose `letterSpacing` is not zero needs a line of its own: `letter-spacing: var(--ads-typography-body-md-letter-spacing)`.
- A page follows the machine's light or dark setting. `data-theme="light"` or `data-theme="dark"`, on the root or on any element below it, overrides that: set `light` on the root for a page that is only ever light. `color-scheme` is set with each, so scrollbars and form controls match.
- Every duration token is `0ms` for a person who asked their machine for reduced motion, so a transition built from tokens needs nothing more.
- A component token ships as `--ads-<id>: var(--ads-<semantic>)`, declared again in each block that changes its semantic token, so it follows the theme too.
- The package's `buildManifest()` gives the same tokens as final values, for the Tokens page and the MCP server. Storybook builds both itself, as it starts and on each edit to a token file.

Token files are plain JSON with one-line diffs, so any DTCG editor works on them as-is.

When to add a component token: when one component needs a name of its own that a theme or a brand will change apart from the semantic layer (a badge whose background will move off the brand color). Otherwise the component binds the semantic token directly. With one, its stylesheet uses `var(--ads-badge-bg)` and its contract binds `badge.bg`. A component token exists only for its component, so one that no component stylesheet uses fails `npm run verify` (`tokens/scripts/tokens.test.mjs`): use it, or delete it. `npm run drift:verify` fails on it too, under the engine's `tokens/component-token-unreferenced`; ADR-004 says why the repo keeps its own check beside it.

The primitive and semantic tiers are wider than the components need on purpose: a copy starts with whole ramps and a whole semantic layer, so the next component needs no new token. An unused one is never drift that fails the gate, and `design-delta.json` says so in its `tokens/token-unreferenced` and `tokens/token-unemitted` rules:

- Both run at `warn`, so `npm run drift:audit` lists each semantic token no component uses as a warning, and `npm run drift:verify`, which fails on errors only, stays green. The engine reports an unused token under `tokens/token-unemitted` when `tokens/css` is built but does not declare its var, as for a font size no text style uses or a token added since the last `npm run build:tokens`, and under `tokens/token-unreferenced` otherwise. There is no exemption list to keep: a token a component starts using drops off the list, a semantic token you add and use nowhere joins it, and removing a component leaves the semantic tokens only it used as warnings, in the layer. A text style is listed only while `tokens/css` is not built: once it is, the style's own `font` shorthand reads its parts, which the engine counts as a use. Its own component tokens are different: once their component is gone nothing uses them, so they fail the gate, in `tokens/scripts/tokens.test.mjs` and under `tokens/component-token-unreferenced`, until you delete them from `tokens/json/components/`; a semantic token one of them aliases becomes a warning only once that component token is deleted.
- `tokens/token-unreferenced` ignores `tokens/json/primitives/*`, for itself and for `tokens/token-unemitted`. A primitive only ships through a semantic alias, so one nothing aliases is a spare palette step: reporting them would add a warning for every step of every ramp.

## Components

Each component is a directory under `components/`, of the same seven files: `name.tsx`, `name.module.css`, `name.stories.tsx`, `name.test.tsx`, `name.figma.tsx` (Code Connect, a placeholder file key until one exists), `name.contract.json` and `index.ts`.

| Component | What it shows |
| --- | --- |
| `badge` | The minimal component, the one to copy. |
| `button` | Enum props with defaults, an icon slot, and a design-only `state` axis: tokens bound per state. |
| `card` | Composition: `Card` and `Card.Header`, a contract each. `titleAs` sets the title's level. |

A **contract** (`*.contract.json`) is the source of truth for a component: its props, its element structure and the tokens its styles bind. `npm run drift:verify` runs [design-delta](https://github.com/chrisgriffin/design-delta) over `design-delta.json` and fails when the code or a stylesheet disagrees with a contract, or when a component has no contract: `design-delta.json` raises to `error` each rule for a prop, a token or a literal the contract does not name, and for a component or a state the engine could not compare, and `test-utils/contract-coverage.test.ts` holds them there. That test also fails on a token a component stylesheet binds that no contract is compared with, and `tokens/scripts/focus-ring.test.mjs` on a focusable element with no focus ring. Styles use only `--ads-*` custom properties; Stylelint refuses a literal where a token belongs, in any property, and ESLint does the same for an inline `style`.

### Comparing with Figma

`design-delta.json` has no `design` block, so the gate compares contracts with code only. Leave it that way until there is a Figma file: the gate fails when a design tool is named and no snapshot of its file has been saved. To add one, put this in `design-delta.json`, with the file's key in `files`:

```json
"design": {
  "provider": "figma",
  "files": ["FIGMA_FILE_KEY"]
},
```

Then run `/design-delta-refresh` in Claude Code with a Figma connection. The engine never calls Figma itself: each `gather` prints a plan, the skill runs it and saves the responses, and the `ingest` after it writes the snapshot.

```bash
npx design-delta gather
npx design-delta ingest .design-delta/snapshots/raw/FIGMA_FILE_KEY.json
npx design-delta gather --tokens
npx design-delta ingest .design-delta/snapshots/raw/FIGMA_FILE_KEY-variables.json .design-delta/snapshots/raw/FIGMA_FILE_KEY-text-styles.json --tokens
```

Commit the block and the snapshots together, once `npm run verify` passes. Git ignores the raw responses.

## Storybook

`npm run storybook` serves the component stories plus two system pages, and `npm run build-storybook` writes `storybook-static/`, published to [GitHub Pages](https://chrisgriffin.github.io/agentic-ds/) on every push to `main`.

- **Tokens** renders every semantic token from the build manifest, the colors in both themes side by side, and the primitive palette. Edit a file in `tokens/json/` while Storybook runs, and this page and every component follow; a file the build refuses is named in the terminal.
- **Design Drift** renders `design-delta audit --json`, run when Storybook starts: the same verdict `npm run verify` gates on.

The toolbar's theme toggle sets `data-theme` on the preview's root, which overrides the machine's setting. Docs come from `@storybook/addon-docs`. `@storybook/addon-a11y` shows an accessibility panel beside each story; it reports to whoever is looking and fails nothing. What fails is the gate: every component's test runs axe-core over its variants in jsdom, so a violation turns `npm run verify` red. jsdom cannot measure colour contrast, so `tokens/scripts/contrast.test.mjs` does instead: every text pair a component stylesheet sets must reach 4.5:1 in both themes, or the gate fails naming it.

## Using a system in a project

A system made from this template installs as a package. A project adds it from its git address, or from the file `npm pack` writes:

```bash
npm install --allow-git=root git+https://github.com/<owner>/<system>.git
```

npm 12 needs `--allow-git=root`, which allows a git address the project names itself. Put `allow-git=root` in the project's `.npmrc` to keep it.

```tsx
import "<system>/styles.css"
import { Button } from "<system>"
```

`styles.css` holds the tokens and every component's styles, once for the whole app. `<system>/tokens.css` is the tokens alone, for a project's own styles. The project brings React 19 and loads the fonts the tokens name.

`npm run build:package` writes the package to `dist/`: every folder in `components/`, its types, and the two stylesheets. npm runs it before a pack or an install from git, so there is nothing built to commit and no list of components to keep. `package.json` stays `private`, which stops a publish to a registry and nothing else; remove it when you mean to publish.

## Development

```bash
npm ci
npm run ds check   # the gate, as build / ci runs it: every step of npm run verify, then Knip for unused files, exports and dependencies
npm run ds doctor   # why a checkout does not work: Node, the install, the built tokens, the fonts, Knip's version
npm run build-storybook   # the Storybook; this checkout's is built by storybook / ci on a PR, deploy-pages.yml on main
```

How the repo fits together, in prose: [docs/architecture.md](docs/architecture.md); how a change becomes a release: [docs/releasing.md](docs/releasing.md).

The design-delta engine comes from the public npm registry on a caret range (`^0.33.0`), so installing the engine needs no git access or credentials and `npm ci` gets exactly the engine the lockfile records. Move to a new minor on purpose, with the npm 10 that CI's Node 22 runs: `npx npm@10 install design-delta@^<version>`, then `npx design-delta dock` and `npm run prettier:format` to refresh the files the engine generates, then `npm run verify`, and read any change in its findings before committing ([ADR-003](docs/adr/ADR-003-engine-from-the-registry.md)). Another npm can resolve `package-lock.json` differently and drop an entry npm 10 needs, and CI's `npm ci` then refuses the lock (#44).

Prettier, ESLint and TypeScript come from the shared [`@chrisgriffinio/config`](https://www.npmjs.com/package/@chrisgriffinio/config), from npm; Stylelint holds every `.css` file to the token tier (a color, size or font that is not a `--ads-*` custom property fails).

## Agent layer

`.claude/settings.json` wires two hooks: `post-edit-check.sh` after every edit (Prettier, ESLint, and Stylelint on CSS), and `design-delta-verify.mjs`, which `design-delta dock` generates and which runs the gate after every edit so an agent sees drift before it finishes. `scripts/run-hook.mjs` starts it with the installed engine; with none installed it says the edit was not checked and to run `npm install`. Only drift missing from `.design-delta/hook-baseline.json` blocks an edit. That file is committed as `[]`, since a clean checkout has no drift, so every finding blocks from the first edit in a fresh clone; were it missing, the hook would record drift already in the tree and let it through. With it there, the hook's own `--before-edit` entry has nothing to record, so it is not wired. `npm run verify` still fails on all of it. `.claude/skills/design-delta/` is the dock's router stub, and each `design-delta-*` folder beside it a stub for one of the installed engine's own skills, except `design-delta-verify/`, which carries its own instructions. The dock also writes the section of `AGENTS.md` between its two markers, the same pointers for agents that are not Claude; your own notes go outside them. `.claude/skills/agentic-ds-add-component/`, `agentic-ds-add-token/` and `agentic-ds-change-theme/` are the system's own procedures for the changes an agent makes most: contract first, primitive before semantic, both themes at 4.5:1. `npm run update:skills` brings them up to date from the repository the system was created from, and leaves alone any one whose managed line its owner deleted. Each is named for the system: init renames them with it. Those skills call the system's own commands, which a person can run as well:

```bash
npm run ds add component date-picker         # a folder in the shape of components/badge, and a draft contract
npm run ds add token spacing.80 80px         # a raw value: a primitive
npm run ds add token inset.2xl spacing.80    # a primitive's id: a semantic token
npm run ds check                             # every step of the gate, and which ones failed
npm run ds doctor                            # what is wrong with this checkout, and how to fix it
```

`add token` picks the tier and the file from the value, asks for both themes of a color, and changes nothing when the build would refuse the result. `CLAUDE.md` is the rulebook an agent reads first.

`.mcp.json` connects an agent to the system's own MCP server, `npm run mcp`, read-only: `get_component_usage` gives a component's or a composed part's folder, exports and stories, `get_theme_tokens` each semantic token's value in light and dark, and `get_rules` the invariants from `CLAUDE.md`. It also passes through every tool `design-delta mcp` serves (contracts, tokens, coverage, drift), so an agent connects to one server.

## License

MIT.
