#!/usr/bin/env bash
# 从项目根目录调用，传入独立保存的旧版本 HTML。避免把候选和自身当作跨版本验证。
set -eu
if [ "$#" != 1 ] || [ ! -s "$1" ]; then
  echo '用法 bash tests/compare-baseline.sh /path/to/previous.html' >&2
  exit 2
fi
base="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
cd "$(dirname "$0")/.."
if cmp -s "$base" index.html; then
  echo '基线与候选完全相同，请提供独立旧版。' >&2
  exit 2
fi
# 拼音专项通过注释边界提取独立引擎。已精简的历史版需取同提交的 index.source.html。
node tests/pinyin.cjs "$base"
for suite in name-index name-pure-regression price-index-diff workload-check duration; do
  node "tests/$suite.cjs" index.html "$base"
done
