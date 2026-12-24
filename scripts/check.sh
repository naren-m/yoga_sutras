#!/usr/bin/env bash
# The one command that says whether a change is done. CI runs it on every PR.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

die() { echo "check.sh: $*" >&2; exit 1; }
failed=()
run() { # run NAME DIR COMMAND...
  local name=$1 dir=$2
  shift 2
  echo "== $name"
  (cd "$dir" && "$@") || failed+=("$name")
}

PY=${CHECK_PYTHON:-}
[ -z "$PY" ] && [ -x backend/.venv/bin/python ] && PY=$PWD/backend/.venv/bin/python
if [ -z "$PY" ]; then
  echo "== building backend/.venv"
  if command -v uv >/dev/null; then uv venv -q --seed --python 3.11 backend/.venv
  else python3.11 -m venv backend/.venv; fi || die "could not create a Python 3.11 environment"
  PY=$PWD/backend/.venv/bin/python
  "$PY" -m pip install -q -r backend/requirements.txt pytest pytest-mock || {
    rm -rf backend/.venv # a half-installed .venv would be picked up by the next run
    die "dependency install failed. sanskrit_analyser is private, so this needs read access to it."
  }
fi
if [ ! -d frontend/node_modules ]; then
  npm --prefix frontend ci --no-audit --no-fund || die "npm ci failed in frontend/"
fi

run "backend tests" backend "$PY" -m pytest tests/ -q
run "frontend lint" frontend npm run -s lint
run "frontend types and build" frontend npm run -s build

if [ ${#failed[@]} -gt 0 ]; then
  printf 'FAILED: %s\n' "${failed[@]}"
  exit 1
fi
echo "All checks passed."
