#!/usr/bin/env bash
# ──────────────────────────────────────────────
# Marinara Engine — Start Script (macOS / Linux)
# ──────────────────────────────────────────────
set -e

echo ""
echo "  ╔══════════════════════════════════════════╗"
echo "  ║       Marinara Engine  —  Launcher        ║"
echo "  ╚══════════════════════════════════════════╝"
echo ""

# Navigate to script directory
cd "$(dirname "$0")"

# Tells the update guard, the notice below and the server which start script runs.
export MARINARA_LAUNCHER=start.sh
NOTICE_ARGS=()

SKIP_UPDATE=0
for arg in "$@"; do
    case "$arg" in
        --skip-update|--no-update) SKIP_UPDATE=1 ;;
        -h|--help)
            echo "Usage: ./start.sh [--skip-update]"
            exit 0
            ;;
        *)
            echo "  [ERROR] Unknown option: $arg"
            exit 1
            ;;
    esac
done

# ── Check Node.js ──
if ! command -v node &> /dev/null; then
    echo "  [ERROR] Node.js is not installed."
    echo "  Please install Node.js 24 LTS or newer from https://nodejs.org"
    echo "  Or via homebrew:  brew install node"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'.' -f1 | tr -d 'v')
echo "  [OK] Node.js $(node -v) found"

if [ "$NODE_VERSION" -lt 24 ]; then
    echo "  [ERROR] Node.js 24 LTS or newer is required. You have v${NODE_VERSION}."
    echo "          Please update Node.js from https://nodejs.org"
    exit 1
fi

load_launcher_setting() {
    local setting_name="$1"
    local setting_value
    if setting_value=$(node scripts/read-launcher-env.mjs .env "$setting_name"); then
        printf -v "$setting_name" '%s' "$setting_value"
        export "$setting_name"
    fi
}

# Read only settings used by this launcher. The server loads every other .env
# value itself. Node parses these as inert dotenv data; no shell code is sourced.
if [ -f .env ]; then
    for setting_name in AUTO_UPDATE_ENABLED PORT HOST SSL_CERT SSL_KEY AUTO_OPEN_BROWSER BACKGROUNDREMOVER_AUTO_INSTALL; do
        load_launcher_setting "$setting_name"
    done
fi

AUTO_UPDATE_ENABLED_NORMALIZED=$(printf '%s' "${AUTO_UPDATE_ENABLED:-true}" | tr '[:upper:]' '[:lower:]' | tr -d '\r ')
case "$AUTO_UPDATE_ENABLED_NORMALIZED" in
  0|false|no|off) AUTO_UPDATE_DISABLED=1 ;;
  *) AUTO_UPDATE_DISABLED=0 ;;
esac

# Resolve the browser URL before update/install work so repeat launcher runs
# can reopen a healthy server immediately.
export NODE_ENV=production
export PORT=${PORT:-7860}
export HOST=${HOST:-0.0.0.0}

if [ -n "$SSL_CERT" ] && [ -n "$SSL_KEY" ]; then
  PROTOCOL=https
else
  PROTOCOL=http
fi

BROWSER_HOST="$HOST"
case "$BROWSER_HOST" in
  ""|"0.0.0.0"|"::") BROWSER_HOST="127.0.0.1" ;;
esac

AUTO_OPEN_BROWSER_VALUE="${AUTO_OPEN_BROWSER:-true}"
AUTO_OPEN_BROWSER_NORMALIZED=$(printf '%s' "$AUTO_OPEN_BROWSER_VALUE" | tr '[:upper:]' '[:lower:]')
case "$AUTO_OPEN_BROWSER_NORMALIZED" in
  0|false|no|off) AUTO_OPEN_BROWSER_ENABLED=0 ;;
  *) AUTO_OPEN_BROWSER_ENABLED=1 ;;
esac

check_launch_port() {
  local port_check_status=0
  node scripts/check-port-available.mjs || port_check_status=$?
  if [ "$port_check_status" = "2" ]; then
    if [ "$AUTO_OPEN_BROWSER_ENABLED" = "1" ]; then
      echo "  [OK] Reopening the running Marinara Engine instance..."
      (open "${PROTOCOL}://${BROWSER_HOST}:$PORT" 2>/dev/null || xdg-open "${PROTOCOL}://${BROWSER_HOST}:$PORT" 2>/dev/null) &
    else
      echo "  [OK] Marinara Engine is already running. Auto-open is disabled (AUTO_OPEN_BROWSER=${AUTO_OPEN_BROWSER_VALUE})"
    fi
    exit 0
  fi
  return "$port_check_status"
}

check_launch_port || exit 1

# ── Check pnpm ──
PNPM_VERSION=""
PNPM_DESCRIPTOR=""
PNPM_RUNNER="pnpm"
CURRENT_PNPM_VERSION=""

run_pnpm() {
    if [ "$PNPM_RUNNER" = "corepack" ]; then
        corepack "pnpm@${PNPM_DESCRIPTOR}" --config.trustPolicy=off --config.confirmModulesPurge=false "$@"
    elif [ "$PNPM_RUNNER" = "npx" ]; then
        npx --yes "pnpm@${PNPM_VERSION}" --config.trustPolicy=off --config.confirmModulesPurge=false "$@"
    else
        pnpm --config.trustPolicy=off --config.confirmModulesPurge=false "$@"
    fi
}

install_workspace_dependencies() {
    run_pnpm install --frozen-lockfile --prefer-offline
}

resolve_pnpm_runner() {
    PNPM_DESCRIPTOR=$(node -p "JSON.parse(require('fs').readFileSync('package.json','utf8')).packageManager?.replace(/^pnpm@/, '') || ''" 2>/dev/null || true)
    if [ -z "$PNPM_DESCRIPTOR" ]; then
        echo "  [ERROR] Could not read the pinned pnpm descriptor from package.json."
        return 1
    fi
    PNPM_VERSION=${PNPM_DESCRIPTOR%%+*}
    if [ -z "$PNPM_VERSION" ]; then
        echo "  [ERROR] The pinned pnpm descriptor in package.json has no version."
        return 1
    fi
    PNPM_RUNNER="pnpm"
    CURRENT_PNPM_VERSION=""

    if command -v corepack &> /dev/null; then
        echo "  [..] Aligning pnpm to ${PNPM_VERSION} via Corepack..."
        CURRENT_PNPM_VERSION=$(corepack "pnpm@${PNPM_DESCRIPTOR}" --version 2>/dev/null || true)
        if [ "$CURRENT_PNPM_VERSION" = "$PNPM_VERSION" ]; then
            PNPM_RUNNER="corepack"
        else
            CURRENT_PNPM_VERSION=""
        fi
    fi

    if [ -z "$CURRENT_PNPM_VERSION" ] && command -v pnpm &> /dev/null; then
        CURRENT_PNPM_VERSION=$(pnpm --version 2>/dev/null || true)
        if [ "$CURRENT_PNPM_VERSION" = "$PNPM_VERSION" ]; then
            echo "  [..] Using installed pnpm ${CURRENT_PNPM_VERSION}"
        else
            if [ -n "$CURRENT_PNPM_VERSION" ]; then
                echo "  [..] Installed pnpm ${CURRENT_PNPM_VERSION} does not match required ${PNPM_VERSION}; trying a pinned temporary runner..."
            fi
            CURRENT_PNPM_VERSION=""
        fi
    fi

    if [ -z "$CURRENT_PNPM_VERSION" ]; then
        echo "  [..] Using temporary pnpm ${PNPM_VERSION} via npx..."
        CURRENT_PNPM_VERSION=$(npx --yes "pnpm@${PNPM_VERSION}" --version 2>/dev/null || true)
        if [ "$CURRENT_PNPM_VERSION" = "$PNPM_VERSION" ]; then
            PNPM_RUNNER="npx"
        else
            CURRENT_PNPM_VERSION=""
        fi
    fi

    if [ -z "$CURRENT_PNPM_VERSION" ]; then
        echo "  [ERROR] Failed to make pnpm ${PNPM_VERSION} available."
        return 1
    fi
    echo "  [OK] pnpm ${CURRENT_PNPM_VERSION} ready"
}

resolve_pnpm_runner || exit 1

restore_stashed_changes() {
    if [ "$STASHED" != "1" ] || [ -z "$STASH_REF" ]; then
        return 0
    fi

    if git stash apply -q "$STASH_REF" 2>/dev/null; then
        git stash drop -q "$STASH_REF" 2>/dev/null || true
        return 0
    fi

    echo "  [WARN] Auto-update could not reapply your local changes cleanly."
    echo "         Your changes are preserved in ${STASH_REF}."
    echo "         Review them with: git stash show -p ${STASH_REF}"
    echo "         Reapply them manually with: git stash pop ${STASH_REF}"
    git reset --hard HEAD >/dev/null 2>&1 || true
    return 1
}

has_git_worktree_changes() {
    ! git diff --quiet 2>/dev/null \
        || ! git diff --cached --quiet 2>/dev/null \
        || [ -n "$(git ls-files --others --exclude-standard 2>/dev/null)" ]
}

# True when HEAD holds nothing of the user's own, so moving it to a rewritten test branch
# (rebased or force-pushed on GitHub, like a history clean-up) loses nothing. Either
# HEAD's files match a commit of the new branch exactly (a reworded history), or HEAD is
# (an ancestor of) a tip that came from GitHub: a value the remote-tracking ref had, or
# one the local branch got from a clone, a checkout of the GitHub branch or a fast-forward.
# A local commit with its own changes never matches. Args: <remote ref> <local branch>.
head_only_has_remote_commits() {
    _head_tree=$(git rev-parse "HEAD^{tree}" 2>/dev/null) || return 1
    if git log --format=%T -n 2000 "$1" 2>/dev/null | grep -qx "$_head_tree"; then
        return 0
    fi
    {
        git reflog show --format=%H -n 200 "refs/remotes/$1" 2>/dev/null
        git reflog show --format='%H %gs' -n 200 "refs/heads/$2" 2>/dev/null \
            | grep -E '^[0-9a-f]+ (clone: |branch: Created from (refs/remotes/)?origin/|merge origin/[^ ]*: Fast-forward|pull)' \
            | cut -d' ' -f1
    } | while read -r _old_tip; do
        if git merge-base --is-ancestor HEAD "$_old_tip" 2>/dev/null; then
            echo match
            break
        fi
    done | grep -q match
}

# Drop untracked leftovers in the source trees (files a failed checkout could not
# delete after a channel switch); they break tsc. This is working-tree repair,
# not an update, so it runs even when auto-update is disabled -- and before
# "stash push -u", which would otherwise capture the stale file and restore it
# again after every update. Not quiet: git prints "Removing <path>" only when it
# deletes something.
CLEAN_FAILED=0
if [ -d ".git" ]; then
    if ! git clean -fd -- packages/shared/src packages/server/src packages/client/src 2>/dev/null; then
        CLEAN_FAILED=1
    fi
fi

# ── Auto-update from Git ──
if [ "$SKIP_UPDATE" = "1" ]; then
    echo "  [OK] Skipping update check; starting the current local install."
elif [ "$AUTO_UPDATE_DISABLED" = "1" ]; then
    echo "  [OK] Automatic Engine updates disabled by AUTO_UPDATE_ENABLED=false."
    node scripts/check-launcher-update.mjs
elif [ -d ".git" ]; then
    echo "  [..] Checking for updates..."
    OLD_HEAD=$(git rev-parse HEAD 2>/dev/null)
    CURRENT_BRANCH=$(git branch --show-current 2>/dev/null || true)
    TARGET_BRANCH="main"
    if [ "$CURRENT_BRANCH" = "staging" ]; then
        TARGET_BRANCH="staging"
    elif [ -n "$CURRENT_BRANCH" ]; then
        # A branch that release-channels.json lists follows itself; any other gets main.
        LISTED_BRANCH=$(node scripts/launcher-channel.mjs "$CURRENT_BRANCH" 2>/dev/null || true)
        if [ -n "$LISTED_BRANCH" ]; then
            TARGET_BRANCH="$LISTED_BRANCH"
        fi
    else
        git fetch origin \
            "+refs/heads/main:refs/remotes/origin/main" \
            "+refs/heads/staging:refs/remotes/origin/staging" \
            --quiet 2>/dev/null || true
        if git merge-base --is-ancestor HEAD origin/staging 2>/dev/null \
            && ! git merge-base --is-ancestor HEAD origin/main 2>/dev/null; then
            TARGET_BRANCH="staging"
        fi
    fi
    # Any other branch (a tester or feature branch such as ui/...) follows its own copy on
    # GitHub instead of main. The fetch names the branch, so single-branch clones work too.
    FEATURE_BRANCH=0
    case "$CURRENT_BRANCH" in
        ""|main|master|staging) ;;
        *) FEATURE_BRANCH=1; TARGET_BRANCH="$CURRENT_BRANCH" ;;
    esac
    TARGET_REF="origin/${TARGET_BRANCH}"
    if ! git fetch origin "+refs/heads/${TARGET_BRANCH}:refs/remotes/origin/${TARGET_BRANCH}" --quiet 2>/dev/null; then
        if [ "$FEATURE_BRANCH" = "1" ]; then
            echo "  [WARN] Could not check GitHub for updates to ${CURRENT_BRANCH} (offline?). Starting the current version."
        else
            echo "  [WARN] Could not check for updates (no internet?). Continuing with current version."
        fi
    elif [ "$OLD_HEAD" = "$(git rev-parse "$TARGET_REF" 2>/dev/null || true)" ] \
        || { [ "$FEATURE_BRANCH" = "1" ] && git merge-base --is-ancestor "$TARGET_REF" HEAD 2>/dev/null; }; then
        echo "  [OK] Already up to date"
    elif [ "$FEATURE_BRANCH" = "1" ] && ! git merge-base --is-ancestor HEAD "$TARGET_REF" 2>/dev/null \
        && ! head_only_has_remote_commits "$TARGET_REF" "$CURRENT_BRANCH"; then
        # The local copy has commits of its own that are not on GitHub, so it can't
        # fast-forward. Skip before the snapshot instead of failing and re-copying the data
        # on every launch, and say how to get back on track in plain words.
        echo "  [WARN] Your copy of ${CURRENT_BRANCH} has changes that are not on GitHub, so it was not updated."
        echo "         To get the latest test version, paste step 3 of the playtester guide again."
    else
        TARGET_HEAD=$(git rev-parse "$TARGET_REF" 2>/dev/null || true)
        # A test branch that was rebased or force-pushed on GitHub, where this copy has no
        # commits of its own: move to the new tip instead of asking the user to re-run setup.
        FEATURE_BRANCH_REWRITTEN=0
        if [ "$FEATURE_BRANCH" = "1" ] && ! git merge-base --is-ancestor HEAD "$TARGET_REF" 2>/dev/null; then
            FEATURE_BRANCH_REWRITTEN=1
            echo "  [..] ${CURRENT_BRANCH} was rewritten on GitHub. Your copy has no commits of its own, so it moves to the new version."
        fi
        # Stash local changes, including untracked non-ignored files, so the update doesn't fail
        STASHED=0
        STASH_REF=""
        SKIP_UPDATE_FOR_LOCAL_CHANGES=0
        DATA_SNAPSHOT_READY=0
        # Never auto-move onto a build whose storage format predates the data
        # on disk - it would silently show empty chat history (#4708). Checked
        # BEFORE the snapshot: a blocked target stays blocked on every launch,
        # and re-copying the whole data directory each time serves nothing.
        if [ -n "$TARGET_HEAD" ]; then
            # Exit 3 = the target no longer has this start script, and the
            # check has printed so. Exit 2 = real format block; any other
            # failure means the check itself could not run. All skip the update
            # (fail-safe), but the user must be able to tell them apart. The ||
            # capture keeps a non-zero status from killing the launcher under
            # set -e.
            CHECK_TARGET_STATUS=0
            node scripts/protect-launcher-data.mjs check-target "$TARGET_HEAD" || CHECK_TARGET_STATUS=$?
            if [ "$CHECK_TARGET_STATUS" -eq 3 ]; then
                SKIP_UPDATE_FOR_LOCAL_CHANGES=1
                NOTICE_ARGS=(--retired)
            elif [ "$CHECK_TARGET_STATUS" -eq 2 ]; then
                SKIP_UPDATE_FOR_LOCAL_CHANGES=1
                echo "  [WARN] Skipping auto-update: the target version is older than your data format."
            elif [ "$CHECK_TARGET_STATUS" -ne 0 ]; then
                SKIP_UPDATE_FOR_LOCAL_CHANGES=1
                echo "  [WARN] Skipping auto-update: could not verify the update target."
            fi
        else
            # No resolvable target commit: nothing to verify, and the update
            # steps below could not use it either — skip before the snapshot.
            SKIP_UPDATE_FOR_LOCAL_CHANGES=1
            echo "  [WARN] Skipping auto-update: could not resolve the update target."
        fi
        if [ "$SKIP_UPDATE_FOR_LOCAL_CHANGES" != "1" ]; then
            if node scripts/protect-launcher-data.mjs snapshot; then
                DATA_SNAPSHOT_READY=1
            else
                SKIP_UPDATE_FOR_LOCAL_CHANGES=1
                echo "  [WARN] Could not create an update snapshot. Skipping auto-update to protect your data."
            fi
        fi
        if [ "$SKIP_UPDATE_FOR_LOCAL_CHANGES" != "1" ] && [ "$CLEAN_FAILED" = "1" ]; then
            # A leftover we could not delete would be captured by "stash push -u"
            # and restored afterwards, making the broken tree permanent.
            SKIP_UPDATE_FOR_LOCAL_CHANGES=1
            echo "  [WARN] Could not clear stale files under packages/*/src. Skipping auto-update so they are not stashed and restored."
        fi
        if [ "$SKIP_UPDATE_FOR_LOCAL_CHANGES" != "1" ] && has_git_worktree_changes; then
            if git stash push -u -q -m "auto-stash before update" 2>/dev/null; then
                STASHED=1
                STASH_REF=$(git stash list -1 --format=%gd 2>/dev/null || true)
            else
                SKIP_UPDATE_FOR_LOCAL_CHANGES=1
                echo "  [WARN] Could not stash local changes. Skipping auto-update to avoid overwriting them."
            fi
        fi
        UPDATE_LOG=$(mktemp "${TMPDIR:-/tmp}/marinara-update.XXXXXX")
        UPDATED_TO_TARGET=0
        if [ "$SKIP_UPDATE_FOR_LOCAL_CHANGES" = "1" ]; then
            UPDATED_TO_TARGET=0
        elif [ -z "$CURRENT_BRANCH" ]; then
            if git checkout --detach "$TARGET_HEAD" >"$UPDATE_LOG" 2>&1; then
                UPDATED_TO_TARGET=1
            elif git reset --hard "$TARGET_HEAD" >"$UPDATE_LOG" 2>&1; then
                UPDATED_TO_TARGET=1
            fi
        elif [ "$FEATURE_BRANCH_REWRITTEN" = "1" ]; then
            if git reset --hard "$TARGET_HEAD" >"$UPDATE_LOG" 2>&1; then
                UPDATED_TO_TARGET=1
            fi
        elif git merge --ff-only "$TARGET_REF" >"$UPDATE_LOG" 2>&1; then
            UPDATED_TO_TARGET=1
        elif [ "$CURRENT_BRANCH" = "main" ] || [ "$CURRENT_BRANCH" = "master" ] || [ "$CURRENT_BRANCH" = "$TARGET_BRANCH" ]; then
            echo "  [..] Fast-forward failed; resetting the installed checkout to the latest ${TARGET_BRANCH} commit..."
            if git reset --hard "$TARGET_HEAD" >"$UPDATE_LOG" 2>&1; then
                UPDATED_TO_TARGET=1
            fi
        fi
        if [ "$UPDATED_TO_TARGET" = "1" ]; then
            NEW_HEAD=$(git rev-parse HEAD 2>/dev/null)
            if [ "$STASHED" = "1" ]; then
                restore_stashed_changes || true
            fi
            if [ "$NEW_HEAD" != "$TARGET_HEAD" ]; then
                echo "  [WARN] Update did not land on ${TARGET_REF}. Continuing with current version."
            else
                echo "  [OK] Updated to $(git log -1 --format='%h %s' 2>/dev/null)"
                if ! resolve_pnpm_runner; then
                    PNPM_RESOLUTION_FAILED=1
                else
                    echo "  [..] Reinstalling dependencies and refreshing native packages..."
                    install_workspace_dependencies
                    # Force rebuild
                    rm -rf packages/shared/dist packages/server/dist packages/client/dist
                    rm -f packages/shared/tsconfig.tsbuildinfo packages/server/tsconfig.tsbuildinfo packages/client/tsconfig.tsbuildinfo
                fi
            fi
        elif [ "$SKIP_UPDATE_FOR_LOCAL_CHANGES" != "1" ]; then
            echo "  [WARN] Could not update to ${TARGET_REF}. Continuing with current version."
            if [ -s "$UPDATE_LOG" ]; then
                echo "         Git reported:"
                sed 's/^/         /' "$UPDATE_LOG"
            fi
            if [ "$STASHED" = "1" ]; then
                restore_stashed_changes || true
            fi
        fi
        rm -f "$UPDATE_LOG"
    fi
fi

if [ "${DATA_SNAPSHOT_READY:-0}" = "1" ] && ! node scripts/protect-launcher-data.mjs restore-if-missing; then
    echo "  [ERROR] User data verification failed after the update attempt. Startup stopped to avoid creating empty data."
    exit 1
fi
if [ "${PNPM_RESOLUTION_FAILED:-0}" = "1" ]; then
    exit 1
fi

# ── Detect stale dist (source updated but dist not rebuilt) ──
if [ -f "packages/shared/dist/constants/defaults.js" ]; then
    SOURCE_VER=$(node -p "require('./package.json').version" 2>/dev/null || true)
    DIST_VER=$(node -e "try{const m=require('./packages/shared/dist/constants/defaults.js');console.log(m.APP_VERSION)}catch{}" 2>/dev/null || true)
    SOURCE_COMMIT=$(git rev-parse --short=12 HEAD 2>/dev/null || true)
    DIST_COMMIT=$(node -e "try{const m=require('./packages/server/dist/config/build-meta.json');console.log(m.commit || '')}catch{}" 2>/dev/null || true)
    if [ -n "$SOURCE_VER" ] && [ -n "$DIST_VER" ] && [ "$SOURCE_VER" != "$DIST_VER" ]; then
        echo "  [WARN] Version mismatch: source v$SOURCE_VER but dist has v$DIST_VER"
        echo "  [..] Forcing rebuild to apply update..."
        install_workspace_dependencies
        rm -rf packages/shared/dist packages/server/dist packages/client/dist
        rm -f packages/shared/tsconfig.tsbuildinfo packages/server/tsconfig.tsbuildinfo packages/client/tsconfig.tsbuildinfo
    fi
    if [ -n "$SOURCE_COMMIT" ] && [ "$SOURCE_COMMIT" != "$DIST_COMMIT" ]; then
        echo "  [WARN] Build commit mismatch: source $SOURCE_COMMIT but dist has ${DIST_COMMIT:-<missing>}"
        echo "  [..] Forcing rebuild to apply update..."
        install_workspace_dependencies
        rm -rf packages/shared/dist packages/server/dist packages/client/dist
        rm -f packages/shared/tsconfig.tsbuildinfo packages/server/tsconfig.tsbuildinfo packages/client/tsconfig.tsbuildinfo
    fi
fi

# ── Install dependencies ──
if [ ! -d "node_modules" ] || ! node scripts/check-workspace-install.mjs >/dev/null 2>&1; then
    echo ""
    echo "  [..] Installing dependencies..."
    echo "       This may take a few minutes."
    echo ""
    install_workspace_dependencies
fi

# ── Optional AI sprite background remover ──
BACKGROUNDREMOVER_AUTO_INSTALL_VALUE="${BACKGROUNDREMOVER_AUTO_INSTALL:-false}"
BACKGROUNDREMOVER_AUTO_INSTALL_NORMALIZED=$(printf '%s' "$BACKGROUNDREMOVER_AUTO_INSTALL_VALUE" | tr '[:upper:]' '[:lower:]')
case "$BACKGROUNDREMOVER_AUTO_INSTALL_NORMALIZED" in
  1|true|yes|on)
    echo "  [..] Ensuring optional AI background remover runtime..."
    run_pnpm backgroundremover:install -- --if-missing || echo "  [WARN] Optional background remover install failed; built-in cleanup will still work."
    ;;
esac

# ── Build if needed ──
if [ ! -d "packages/shared/dist" ]; then
    echo "  [..] Building shared types..."
    run_pnpm --filter @marinara-engine/shared build
fi
if [ ! -d "packages/server/dist" ]; then
    echo "  [..] Building server..."
    run_pnpm --filter @marinara-engine/server build
fi
if ! node scripts/check-client-build.mjs; then
    echo "  [..] Rebuilding incomplete client assets..."
    run_pnpm --filter @marinara-engine/client build
    node scripts/check-client-build.mjs
fi

# ── Start ──

check_launch_port || exit 1

# The app replaces this way of installing (#11682). A notice never stops the start.
node scripts/launcher-notice.mjs "${NOTICE_ARGS[@]}" || true

echo ""
echo "  ══════════════════════════════════════════"
echo "    Starting Marinara Engine on ${PROTOCOL}://${HOST}:$PORT"
if [ "$BROWSER_HOST" != "$HOST" ]; then
echo "    Local browser URL: ${PROTOCOL}://${BROWSER_HOST}:$PORT"
fi
echo "    Press Ctrl+C to stop"
echo "  ══════════════════════════════════════════"
echo ""

# The supervisor opens the browser once this server reports that its listener is ready.
BROWSER_ARGS=()
if [ "$AUTO_OPEN_BROWSER_ENABLED" = "1" ]; then
  BROWSER_ARGS=(--open-browser "${PROTOCOL}://${BROWSER_HOST}:$PORT")
else
  echo "  [OK] Auto-open disabled (AUTO_OPEN_BROWSER=${AUTO_OPEN_BROWSER_VALUE})"
fi

# Start server
cd packages/server
exec node ../../scripts/run-server.mjs dist/index.js "${BROWSER_ARGS[@]}"
