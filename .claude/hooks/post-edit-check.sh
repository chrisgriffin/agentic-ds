#!/bin/sh
# PostToolUse check for Edit/Write — file-scoped back-pressure.
# Success is silent; failures exit 2 so the error text is injected back into
# the loop and the agent self-corrects immediately instead of at PR time.
#
# Deliberately file-scoped and fast: prettier + eslint for code, stylelint for
# styles. Full `tsc`, jest, and the build stay in build-check.yml — this hook
# catches the cheap 80% at edit time.

# The file's real path, absolute: a relative path is taken from $PWD, and a
# symlink (or macOS's /tmp -> /private/tmp) is resolved so eslint sees the file
# inside its base path instead of ignoring it silently.
file=$(node -e "
let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{
  try{
    const f=JSON.parse(s).tool_input?.file_path||''
    if(f)process.stdout.write(require('fs').realpathSync(require('path').resolve(f)))
  }catch(e){}
})")

[ -z "$file" ] || [ ! -f "$file" ] && exit 0

# Lint from the checkout that owns the linter, not the session's project dir:
# eslint resolves its config's modules from the cwd, so a session rooted in
# the main clone would lint a worktree file with the main clone's
# node_modules. Each tool runs from the nearest ancestor of the file
# that installs it; a tool no ancestor installs is skipped, never fetched or
# taken from a global install by npx. There is no $CLAUDE_PROJECT_DIR
# fallback (ops#2651): a file under the project dir already reaches its
# node_modules as an ancestor, and one outside it (a scratchpad or memory
# note) is not the project's to lint.
dir=${file%/*}
tool_root() {
  d=$dir
  while :; do
    [ -x "$d/node_modules/.bin/$1" ] && { echo "$d"; return 0; }
    [ -z "$d" ] || [ "$d" = / ] && break
    d=${d%/*}
  done
  return 1
}

# run <tool> <args...>: the tool's output on stdout+stderr, its exit status;
# 0 when no checkout installs it.
run() {
  r=$(tool_root "$1") || return 0
  t=$1
  shift
  (cd "$r" && "$r/node_modules/.bin/$t" "$@" 2>&1)
}

fail() {
  echo "post-edit-check failed for $file:" >&2
  echo "$1" >&2
  exit 2
}

case "$file" in
  *.ts|*.tsx|*.js|*.jsx|*.mjs)
    out=$(run prettier --check "$file" 2>&1) || fail "$out
Run: npx prettier --write \"$file\""
    out=$(run eslint --no-warn-ignored "$file" 2>&1) || fail "$out"
    ;;
  *.scss|*.css)
    out=$(run prettier --check "$file" 2>&1) || fail "$out
Run: npx prettier --write \"$file\""
    out=$(run stylelint "$file" 2>&1) || fail "$out
Run: npx stylelint --fix \"$file\""
    ;;
  *.md|*.mdx|*.json)
    out=$(run prettier --check "$file" 2>&1) || fail "$out
Run: npx prettier --write \"$file\""
    ;;
esac

exit 0
