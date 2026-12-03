#!/bin/bash
# Removes both daily agents (video and Shorts).
set -uo pipefail
for LABEL in com.outrun_physics.make-video com.outrun_physics.make-shorts com.outrun_physics.team; do
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/$LABEL.plist"
done
rm -f "$HOME/Library/Application Support/Outrun_Physics/"launcher*.mjs
rm -f "$HOME/Library/Application Support/Outrun_Physics/"team*.json "$HOME/Library/Application Support/Outrun_Physics/team.lock"
echo "Removed the video, Shorts and team agents. No more daily runs."
