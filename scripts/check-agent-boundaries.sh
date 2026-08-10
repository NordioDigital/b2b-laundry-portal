#!/usr/bin/env bash
# Hard backstop for the "one AI agent per service" model described in
# docs/agent-orchestration.md. Prompt-based scoping (each subagent's
# .claude/agents/*.md tells it which directory it owns) is a *suggestion* —
# this script is the enforcement. Run it before an agent commits/hands off,
# and wire it into CI as a required check on every PR.
#
# Usage:
#   scripts/check-agent-boundaries.sh <owner-name> <allowed-prefix> [more-prefixes...]
#
# Example (inventory agent, only allowed to touch its own service dir):
#   scripts/check-agent-boundaries.sh inventory-service-engineer services/inventory
#
# Example (api-gateway agent, allowed to touch the gateway app + kong config,
# but NOT any /services/* database code):
#   scripts/check-agent-boundaries.sh api-gateway-engineer apps/api-gateway config/kong
#
# Exits non-zero and lists offending files if anything outside the allowed
# prefixes was changed. Checks both staged and unstaged changes against the
# merge-base with main so it works mid-branch, not just at commit time.

set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 <owner-name> <allowed-prefix> [more-prefixes...]" >&2
  exit 2
fi

OWNER="$1"; shift
PREFIXES=("$@")

BASE_REF="$(git merge-base HEAD main 2>/dev/null || git merge-base HEAD master 2>/dev/null || echo "HEAD~1")"

CHANGED_FILES="$(git diff --name-only "$BASE_REF"...HEAD 2>/dev/null || true)"
CHANGED_FILES="$CHANGED_FILES
$(git diff --name-only HEAD 2>/dev/null || true)
$(git diff --name-only --cached 2>/dev/null || true)"
CHANGED_FILES="$(echo "$CHANGED_FILES" | sed '/^$/d' | sort -u)"

if [ -z "$CHANGED_FILES" ]; then
  echo "[$OWNER] No changes detected. OK."
  exit 0
fi

VIOLATIONS=()
while IFS= read -r file; do
  ALLOWED=0
  for prefix in "${PREFIXES[@]}"; do
    case "$file" in
      "$prefix"/*|"$prefix") ALLOWED=1 ;;
    esac
  done
  # CLAUDE.md is governance-level and owned by the PM only — no agent may edit it.
  if [ "$file" = "CLAUDE.md" ]; then
    ALLOWED=0
  fi
  if [ "$ALLOWED" -eq 0 ]; then
    VIOLATIONS+=("$file")
  fi
done <<< "$CHANGED_FILES"

if [ "${#VIOLATIONS[@]}" -gt 0 ]; then
  echo "[$OWNER] BOUNDARY VIOLATION — touched files outside owned path(s): ${PREFIXES[*]}" >&2
  for v in "${VIOLATIONS[@]}"; do
    echo "  - $v" >&2
  done
  exit 1
fi

echo "[$OWNER] All changed files stay within: ${PREFIXES[*]}. OK."
