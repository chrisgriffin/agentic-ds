# Spec: Build the template's tokens with @chrisgriffinio/token-forge

## Overview

agentic-ds builds its tokens with its own scripts under `tokens/scripts/`, so every system made from the template gets a frozen copy and no way to take a fix. It moves to [`@chrisgriffinio/token-forge`](https://github.com/chrisgriffin/token-forge) 0.2.0 with one `tokens.config.mjs`, and those scripts are removed. The components and the Storybook pages take their type from text styles, since raw font sizes no longer ship. Nothing on screen changes.

## User scenarios

- Someone runs `npm run build:tokens`, `npm run ds add token`, `npm run ds doctor` or Storybook and gets what they got before, built by the package.
- Someone makes a system with the create command. It has the package as a dependency, so a fix to the build is a version bump.
- A page follows the machine's light or dark setting, or its `data-theme`, and stops moving under reduced motion, as before.
- Someone writes a component stylesheet. They set one text style with `font`, not four properties.

## Requirements

- One `tokens.config.mjs` holds the prefix, the themes, reduced motion and the contrast pairs.
- The CSS and the token values that components, Storybook, the tests and the MCP server read come from the package.
- `get_theme_tokens` keeps its answer's shape: a name, a category, a type and a value per theme.
- `npm run ds add token` keeps its refusals and its file placement. For a token that does not ship on its own, such as a font size, it says a text style uses it.
- `npm run ds doctor` keeps every check the package does not make itself.
- Text styles are named for a role and a font size: `typography.body.md`.

## Success criteria

- [ ] **Runnable:** `test -f tokens.config.mjs && npm run build:tokens && ! test -e terrazzo.config.mjs && ! test -e tokens/scripts/build-css.mjs` exits 0. It exits 1 on `develop`: the work adds `tokens.config.mjs`.
- [ ] The CSS and the token values that components, Storybook, the tests and the MCP server read all come from the package. The old pipeline scripts, every reference to them and the dependencies only they used are gone.
- [ ] The built CSS matches the `develop` commit the work branches from, apart from declaration order, sizes in rem instead of px, the font sizes that no longer ship on their own, and the text style declarations that replace them. Every other line of the diff is a defect. Computed values, font values included, match in Storybook in both themes.
- [ ] A page still follows the machine's light or dark setting, `color-scheme` is still set with the theme, and every duration is still zero under reduced motion ([#153](https://github.com/chrisgriffin/agentic-ds/issues/153)).
- [ ] A project made with the create command installs the package from npm, builds its tokens and passes its own gate.
