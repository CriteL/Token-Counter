#!/bin/sh
set -eu

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if command -v node >/dev/null 2>&1; then
  exec node "$script_dir/server.mjs"
fi

bundled_node=/Applications/ChatGPT.app/Contents/Resources/node
if [ -x "$bundled_node" ]; then
  exec "$bundled_node" "$script_dir/server.mjs"
fi

echo 'Token 用量需要 Node.js 20.10+ 或安装在 /Applications 中的 ChatGPT。' >&2
exit 1
