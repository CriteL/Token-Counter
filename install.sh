#!/bin/sh
set -eu

plugin_root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
codex_cli=${TOKEN_USAGE_CODEX_CLI:-}
if [ -z "$codex_cli" ] && command -v codex >/dev/null 2>&1; then
  codex_cli=codex
fi
if [ -z "$codex_cli" ]; then
  codex_cli=/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex
fi
if ! command -v "$codex_cli" >/dev/null 2>&1; then
  echo '找不到 Codex CLI。请通过 TOKEN_USAGE_CODEX_CLI 指定其路径。' >&2
  exit 1
fi
if ! command -v node >/dev/null 2>&1 && [ ! -x /Applications/ChatGPT.app/Contents/Resources/node ]; then
  echo '找不到 Node.js。请安装 Node.js 后重试。' >&2
  exit 1
fi

"$codex_cli" plugin marketplace add "$plugin_root"
"$codex_cli" plugin add codex-token-usage@token-usage-local
