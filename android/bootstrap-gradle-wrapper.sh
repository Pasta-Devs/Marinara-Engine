#!/usr/bin/env bash
# Writes the pinned Gradle wrapper into android/ when it is missing, as the CI jobs need before they build.
# `gradle wrapper` configures the project, which downloads the Android Gradle plugin from Google's Maven repository
# and Maven Central. Either sometimes refuses requests for a few minutes, so a failed attempt is tried again twice.
#
# Usage: ./bootstrap-gradle-wrapper.sh   (needs `gradle` on PATH)
#
# .github/workflows/build-apk.yml keeps its own copy of these lines: it can rebuild an older tag that has no copy of
# this file. Keep the version and checksum the same in both.

set -euo pipefail
cd "$(dirname "$0")"

GRADLE_VERSION="9.8.2"
GRADLE_DISTRIBUTION_SHA256="21bd5da2de49b642904077f38c0efdc7778e92b3ed0889392dca61b97e389607"
ATTEMPTS=3

if [ ! -f ./gradlew ]; then
    for attempt in $(seq 1 "$ATTEMPTS"); do
        if gradle wrapper --gradle-version "$GRADLE_VERSION" --gradle-distribution-sha256-sum "$GRADLE_DISTRIBUTION_SHA256"; then
            break
        fi
        if [ "$attempt" -eq "$ATTEMPTS" ]; then
            echo "Gradle could not set up its wrapper after $ATTEMPTS attempts." >&2
            exit 1
        fi
        echo "Gradle could not reach a repository (attempt $attempt of $ATTEMPTS); trying again in $((attempt * 30)) s." >&2
        sleep $((attempt * 30))
    done
fi
chmod +x ./gradlew
