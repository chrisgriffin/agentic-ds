---
name: agentic-ds-add-component
description: Add a component to this design system the way its gate expects — add it with the command, write its contract first, build the code and stylesheet to that contract with semantic tokens only, and finish with drift and the gate green. Use when asked to add, create or build a new component, or a composed part of an existing one.
---

# agentic-ds-add-component

The contract is the source of truth: the code conforms to it, never the other way around (`CLAUDE.md`, "Non-negotiable invariants"). So the contract is written first, and every later step is checked against it.

## 1. Read before writing

1. `CLAUDE.md`: the invariants and the component directory shape.
2. `components/badge/`, the one to copy: all seven files.
3. Any other component in `components/` nearest to the one asked for: one with enum props, a slot or a design-only axis, or a parent with a composed part and that part's own contract.

## 2. Add it

A new component: `npm run ds add component <kebab-name>`. It writes the seven files into `components/<name>/` and a draft contract from the props census, and refuses a name that exists.

A composed part (a header, a footer, an item) has no command: it adds its own `.tsx`, `.module.css` and `.contract.json` to the parent's directory, named `<parent>-<part>` (a `header` of `<parent>` is `<parent>-header.tsx`), and the parent's `index.ts` exports it. An inner element whose look a prop or a state changes has to be one: the gate finds a variant's class, and a state's rule, on a contract's root element only. A field's `input` is such a part.

## 3. Write the contract

Finish `<name>.contract.json` before the code. Every field it can hold is in `node_modules/design-delta/docs/contract-authoring-guide.md`:

- `props`: every prop with its type; an enum lists its `values` and `default`. An axis that exists only in the design (a hover state drawn as a variant) is marked `"code": "none"` and never becomes a prop. Name a state's value for its pseudo-class (`hover`, `active`, `focus`, `focus-visible`, `disabled`, `checked`: the ones a contract can bind), so the gate can find its rule.
- `anatomy`: each element, its `element` and the `codeClass` its stylesheet uses.
- `styles`: every visual property bound to a semantic token by its dot id (`color.fg.default`, `inset.sm`), the base, one entry per variant and one per state (`"when": { "state": "hover" }`): a token the stylesheet binds anywhere else fails the gate. Every id must exist in `tokens/json/semantics/`, or in `tokens/json/components/` for this component's own component token. A value the system does not have yet is a new token: use the `agentic-ds-add-token` skill first, never a literal.

## 4. Build to the contract

- `<name>.tsx`: the props the contract declares, no more; the root element and class its anatomy names. Extend `ComponentPropsWithRef<"…">` for that element and pass `className` and the rest, the `ref` among them, through, as Badge does.
- A component that renders a heading takes its level as a prop with a default, since only the page knows it: `titleAs: Title = "h3"`, rendered as `<Title>`.
- No inline `style` but a token, or a `--*` property holding a value only the code knows: ESLint refuses the rest.
- `<name>.module.css`: every color, size, space, font, radius and motion value is a `var(--<prefix>-…)` semantic token, where the prefix is `prefix` in `tokens.config.mjs` and the name is the token's id with dots as hyphens. One class per enum value, as `.accent` is Badge's; a boolean prop's class is named for the prop (`.invalid`). Set type with one text style, `font: var(--<prefix>-typography-body-md)`, bound as `font` in the contract; a font size has no property of its own. `font` carries no letter spacing: a text style that has some needs `letter-spacing: var(--<prefix>-typography-body-md-letter-spacing)` too. Write any other shorthand of several values as its longhands (`padding-block` and `padding-inline`, `border-width` and `border-color`): the gate compares one token at a time. A focusable element has a `&:focus-visible` rule with an outline in a color token, and one that can touch the edge of a container that clips also draws an inset `box-shadow` there, since that outline is cut off. An `input` or `textarea` sets its placeholder's color in a `&::placeholder` rule on its own class, since the browser's gray is too faint in dark; for one whose type shows no placeholder, name the type in the contract instead (`"attributes": { "type": "checkbox" }`). Dim text with a color token, never with `opacity`, which the gate refuses. Write only top-level `.class` rules and their nested `&:state` and `&::placeholder` blocks: `tokens/scripts/contrast.test.mjs` reads text pairs from that shape and throws on any other selector.
- `<name>.stories.tsx`: a story per variant worth seeing.
- `<name>.test.tsx`: keep the `variantCases` test it starts with, which gives axe one case per combination of the contract's code-side enums with no list kept by hand. Add a keyboard test with `userEvent` when the component is interactive: tab to it, press the keys it answers, assert what each does.
- `<name>.figma.tsx`: map each prop to its Figma property. The node URL stays a placeholder until the system has a Figma file.
- `index.ts`: export the component and its props type.

## 5. Run the gate

1. `npm run drift:verify`: the contract against the code and stylesheet. Fix the code to the contract; change the contract only when the design itself changed.
2. `npm run ds check`, until it passes: every step of the gate, naming each one that failed. Fix the cause: never widen Stylelint's ignore list, loosen a test or switch off an axe rule. A contrast failure is fixed in a token (the `agentic-ds-change-theme` skill), never by lowering the bar.
3. Add the component's row to the Components table in `README.md`.
4. Tell the owner to open `npm run storybook` and read the component in both themes: the gate checks text pairs, not everything a page shows.

Managed by `npm run update:skills`, which overwrites this file. Delete this line to keep your own edits: the update then leaves the file alone.
