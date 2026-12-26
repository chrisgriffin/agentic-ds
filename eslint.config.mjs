import base from "@chrisgriffin/config/eslint"
import globals from "globals"

// An inline style is held to the stylesheets' rule (CLAUDE.md, invariant 1):
// each value is a token. A value only the code knows, such as a progress bar's
// percentage, goes in as a `--*` property the stylesheet reads, and a caller's
// own `style` passes through.
const TOKEN = "/^var\\(--[\\w-]+\\)$/"
const RAW = "/^\\s*(-?[\\d.]+[a-z]*|#[\\da-f]{3,8}|[a-z-]+\\(.*\\d.*\\))\\s*$/i"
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
      `${own} Literal[value=${RAW}][raw=/^["']/]`,
    ]
  }),
  // So `style` can only be the caller's.
  "VariableDeclarator[id.name='style']",
  "AssignmentPattern[left.name='style'] > ObjectExpression > Property",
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
