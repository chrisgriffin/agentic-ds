import { readFileSync } from "node:fs"

import base from "@chrisgriffin/config/eslint"
import globals from "globals"

// An inline style is held to the stylesheets' rule (CLAUDE.md, invariant 1):
// each value is a token. A value only the code knows, such as a progress bar's
// percentage, goes in as a `--*` property the stylesheet reads, and a caller's
// own `style` passes through. A token is a name the built CSS declares, the
// list Stylelint checks names against.
const BUILT = new URL("tokens/css/tokens.css", import.meta.url)
let css
try {
  css = readFileSync(BUILT, "utf8")
} catch {
  throw new Error(
    `eslint.config.mjs: ${BUILT.pathname} is missing; run npm run build:tokens`,
  )
}
const NAMES = [...new Set(css.match(/--[\w-]+(?=:)/g))]
const TOKEN = `/^var\\((${NAMES.join("|")})\\)$/`
// In a `--*` property, code may join a unit or `%` to a value it computed.
const SUFFIX =
  "/^(%|px|r?em|ch|ex|[sdl]?v(h|w|min|max)|deg|g?rad|turn|m?s|fr)?[\\s,]*$/i"
// A string in a `--*` value's expression passes only where it cannot reach
// the value: compared, read as a key, or a unit or `%` joined after a value.
const OPERAND = [
  "BinaryExpression[operator=/^([!=]==?|[<>]=?|in|instanceof)$/] > Literal",
  `BinaryExpression[operator='+'][left.type!='Literal'] > Literal[value=${SUFFIX}]`,
  "MemberExpression[computed=true][object.type!='Literal'] > Literal",
].join(", ")
const STYLE = "JSXAttribute[name.name='style'] > JSXExpressionContainer"
const INLINE_STYLE = [
  `${STYLE} > :not(ObjectExpression, TSAsExpression, Identifier[name='style'])`,
  `${STYLE} > TSAsExpression > .expression:not(ObjectExpression, Identifier[name='style'])`,
  ...[STYLE, `${STYLE} > TSAsExpression`].flatMap(parent => {
    const own = `${parent} > ObjectExpression > Property[key.value=/^--/]`
    return [
      `${parent} > ObjectExpression > SpreadElement:not([argument.name='style'])`,
      `${parent} > ObjectExpression > Property:not([key.value=/^--/]):not([value.value=${TOKEN}])`,
      `${own}[value.type='Literal']:not([value.value=${TOKEN}])`,
      `${own}[value.type='UnaryExpression']`,
      `${own}[value.expressions.length=0]`,
      `${own} > .value Literal[raw=/^["']/]:not([value=${TOKEN}]):not(${OPERAND})`,
      `${own} > .value TemplateElement:first-child[value.raw=/[^\\s,]/]`,
      `${own} > .value TemplateElement:not(:first-child):not([value.raw=${SUFFIX}])`,
    ]
  }),
  // So `style` can only be the caller's: never declared, defaulted or
  // reassigned here, nor handed on as an object's `style`.
  "VariableDeclarator[id.name='style']",
  "AssignmentPattern[left.name='style']",
  "AssignmentExpression[left.name='style']",
  "ObjectExpression > Property[key.name='style']:not([value.name='style'])",
  "ObjectExpression > Property[key.value='style']",
].map(selector => ({
  selector,
  message:
    'An inline style value must be a token, "var(--…)". Put the declaration in the component\'s stylesheet, or pass a value only the code knows as a "--*" property the stylesheet reads.',
}))

export default [
  { ignores: ["tokens/css/", "storybook-static/", "dist/", "coverage/"] },
  ...base,
  {
    files: ["components/**", ".storybook/**"],
    languageOptions: {
      globals: {
        ...globals.browser,
        __TOKEN_MANIFEST__: "readonly",
        __DRIFT_AUDIT__: "readonly",
      },
    },
  },
  {
    files: ["components/**/*.tsx"],
    ignores: ["**/*.{stories,test,figma}.tsx"],
    rules: { "no-restricted-syntax": ["error", ...INLINE_STYLE] },
  },
]
