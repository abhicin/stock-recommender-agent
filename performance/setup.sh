#!/usr/bin/env bash
set -euo pipefail
owner=$(gh api user --jq .login)
agent="$owner/stock-recommender-agent"
data="$owner/stock-recommender-data"
gh repo view "$agent" --json name >/dev/null
if ! gh repo view "$data" --json name >/dev/null 2>&1; then
  gh api user/repos -f name=stock-recommender-data -F private=true -F auto_init=true --silent
fi
[[ "$(gh api "repos/$data" --jq .visibility)" == private ]] || exit 1
echo "Create a fine-grained token at https://github.com/settings/personal-access-tokens/new"
echo "Select only $data and grant Contents read and write. Keep the token private."
read -rsp 'Paste token here (hidden): ' token
echo
[[ "$token" == github_pat_* ]] || exit 1
[[ "$(GH_TOKEN="$token" gh api "repos/$data" --jq '.private and .permissions.push')" == true ]] || exit 1
printf %s "$token" | gh secret set PERFORMANCE_TOKEN --repo "$agent"
unset token
gh variable set PERFORMANCE_REPO --body stock-recommender-data --repo "$agent"
gh variable set ENABLE_PERFORMANCE_TRACKING --body true --repo "$agent"
gh variable set ENABLE_WEEKLY_REPORT --body true --repo "$agent"
echo "Tracking configured. Check that daily reports are enabled in $agent."
