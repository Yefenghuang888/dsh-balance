#!/bin/bash
# 一条命令把 dsh-balance 推到 GitHub 并发布到 npm。
#
#   GH_TOKEN=ghp_xxx NPM_TOKEN=npm_xxx ./publish.sh 你的GitHub用户名
#
# GH_TOKEN：GitHub PAT，勾 repo 权限  https://github.com/settings/tokens/new?scopes=repo
# NPM_TOKEN：npm Automation token  https://www.npmjs.com/settings/~/tokens
set -euo pipefail

GITHUB_USER="${1:?用法: ./publish.sh <你的GitHub用户名>}"
: "${GH_TOKEN:?需要 GH_TOKEN（repo 权限的 PAT）}"
: "${NPM_TOKEN:?需要 NPM_TOKEN（npm Automation token）}"

echo "→ 1/3 建仓库 $GITHUB_USER/dsh-balance"
code=$(curl -s -o /tmp/gh-repo.json -w "%{http_code}" \
  -X POST https://api.github.com/user/repos \
  -H "authorization: Bearer $GH_TOKEN" \
  -H "accept: application/vnd.github+json" \
  -d "{\"name\":\"dsh-balance\",\"description\":\"Show any balance on the DSH account page (display only) with a web panel\",\"private\":false,\"has_issues\":true}")
case "$code" in
  201) echo "  已创建" ;;
  422) echo "  已存在，继续" ;;
  *)   echo "  创建失败 HTTP $code"; head -c 300 /tmp/gh-repo.json; exit 1 ;;
esac

echo "→ 2/3 提交并推送"
python3 - "$GITHUB_USER" <<'PY'
import json, sys
p = 'package.json'
d = json.load(open(p))
user = sys.argv[1]
d['repository'] = {'type': 'git', 'url': f'git+https://github.com/{user}/dsh-balance.git'}
d['homepage'] = f'https://github.com/{user}/dsh-balance#readme'
d['bugs'] = {'url': f'https://github.com/{user}/dsh-balance/issues'}
open(p, 'w').write(json.dumps(d, indent=2, ensure_ascii=False) + '\n')
PY
git add -A
git -c user.name="$GITHUB_USER" -c user.email="$GITHUB_USER@users.noreply.github.com" commit -qm "point metadata at the real repository" || true
git branch -M main
git remote remove origin 2>/dev/null || true
git remote add origin "https://$GITHUB_USER:$GH_TOKEN@github.com/$GITHUB_USER/dsh-balance.git"
git push -u origin main

echo "→ 3/3 发布到 npm"
printf '//registry.npmjs.org/:_authToken=%s\n' "$NPM_TOKEN" > .npmrc
pnpm publish --access public --no-git-checks
rm -f .npmrc

echo
echo "完成：https://www.npmjs.com/package/dsh-balance"
echo "dshfind 每日抓取，24 小时内会出现在目录里。"
