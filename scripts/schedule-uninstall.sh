#!/bin/bash
# Removes both daily agents (video and Shorts).
set -uo pipefail
for LABEL in com.outrun_physics.make-video com.outrun_physics.make-shorts; do
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/$LABEL.plist"
done
rm -f "$HOME/Library/Application Support/Outrun_Physics/"launcher*.mjs
echo "Removed the video and Shorts agents. No more daily runs."
