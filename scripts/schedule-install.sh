#!/bin/bash
# Installs the two daily agents as macOS LaunchAgents. Since the videos are
# made in the cloud (GitHub Actions), these are the Mac's BACKUP: each one checks
# the cloud at the daily time and then hourly, and only makes the video on the Mac
# if today's cloud run failed or never started (see scripts/scheduled-launcher.mjs).
#   com.outrun_physics.make-video   the VIDEO agent  (pipeline/make-video.ts: the big video of the day)
#   com.outrun_physics.make-shorts  the SHORTS agent (pipeline/make-shorts.ts: a daily race Short + Shorts cut from race videos)
#   npm run schedule:install                 (time from config/outrun_physics.config.json, default 03:00)
#   npm run schedule:install -- 21 30        (every day at 21:30)
# They only run while the Mac is awake: launchd never wakes the Mac.
# If the Mac was asleep at the scheduled time, each runs once when the Mac
# next wakes (and does nothing if its work for the day is already done).
set -euo pipefail
PROJECT="$(cd "$(dirname "$0")/.." && pwd -P)"
SUPPORT="$HOME/Library/Application Support/Outrun_Physics"
LOGS="$HOME/Library/Logs/Outrun_Physics"
NODE="$(command -v node)"
HOUR="${1:-$(node -e "const c=require('$PROJECT/config/outrun_physics.config.json');console.log((c.schedule&&c.schedule.hour)??3)")}"
MINUTE="${2:-$(node -e "const c=require('$PROJECT/config/outrun_physics.config.json');console.log((c.schedule&&c.schedule.minute)??0)")}"
mkdir -p "$SUPPORT" "$LOGS" "$HOME/Library/LaunchAgents"
rm -f "$SUPPORT/launcher.mjs"

install_agent() {
  local LABEL="$1" SCRIPT="$2" NAME="$3"
  local PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
  local LAUNCHER="$SUPPORT/launcher-$NAME.mjs"
  sed -e "s#__PROJECT__#$PROJECT#" -e "s#__SCRIPT__#$SCRIPT#" -e "s#__NAME__#$NAME#" -e "s#__HOUR__#$HOUR#" -e "s#__MINUTE__#$MINUTE#" "$PROJECT/scripts/scheduled-launcher.mjs" > "$LAUNCHER"
  cat > "$PLIST" <<PLISTEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>$LAUNCHER</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key><integer>$HOUR</integer>
    <key>Minute</key><integer>$MINUTE</integer>
  </dict>
  <key>StartInterval</key><integer>3600</integer>
  <key>StandardOutPath</key><string>$LOGS/$NAME.launchd.out.log</string>
  <key>StandardErrorPath</key><string>$LOGS/$NAME.launchd.err.log</string>
  <key>ProcessType</key><string>Background</string>
</dict>
</plist>
PLISTEOF
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$PLIST"
  launchctl enable "gui/$(id -u)/$LABEL"
  printf "Installed %s: backup for the cloud, checks at %02d:%02d and then hourly (log: %s)\n" "$LABEL" "$HOUR" "$MINUTE" "$PROJECT/logs/$NAME.log"
}

# "schedule": {"video": false} turns the daily big video off (2026-12-03: Shorts only)
if [ "$(node -e "const c=require('$PROJECT/config/outrun_physics.config.json');console.log((c.schedule&&c.schedule.video)===false?'off':'on')")" = "on" ]; then
  install_agent "com.outrun_physics.make-video" "pipeline/make-video.ts" "video-agent"
else
  launchctl bootout "gui/$(id -u)/com.outrun_physics.make-video" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/com.outrun_physics.make-video.plist" "$SUPPORT/launcher-video-agent.mjs"
  echo "Video agent off (schedule.video is false in the config): no daily big video."
fi
install_agent "com.outrun_physics.make-shorts" "pipeline/make-shorts.ts" "shorts-agent"

# The agent team (2026-12-03): makes the daily Short, then asks for your OK in Agent Board.
# "schedule": {"team": false} turns it off.
if [ "$(node -e "const c=require('$PROJECT/config/outrun_physics.config.json');console.log((c.schedule&&c.schedule.team)===false?'off':'on')")" = "on" ]; then
  TLABEL="com.outrun_physics.team"; TPLIST="$HOME/Library/LaunchAgents/$TLABEL.plist"; TLAUNCHER="$SUPPORT/launcher-team.mjs"
  sed -e "s#__PROJECT__#$PROJECT#" -e "s#__HOUR__#$HOUR#" -e "s#__MINUTE__#$MINUTE#" "$PROJECT/scripts/team-launcher.mjs" > "$TLAUNCHER"
  cat > "$TPLIST" <<PLISTEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$TLABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>$TLAUNCHER</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key><integer>$HOUR</integer>
    <key>Minute</key><integer>$MINUTE</integer>
  </dict>
  <!-- every 10 minutes, so the team starts soon after the lid opens (a 10:00 used up
       by a few-second maintenance wake is not repeated); the launcher exits at once
       when there is nothing to do -->
  <key>StartInterval</key><integer>600</integer>
  <!-- also when the Mac starts up (and at install): a 10:00 missed while the Mac
       was switched off is not caught up, only one missed while asleep -->
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$LOGS/team.launchd.out.log</string>
  <key>StandardErrorPath</key><string>$LOGS/team.launchd.err.log</string>
  <key>ProcessType</key><string>Background</string>
</dict>
</plist>
PLISTEOF
  launchctl bootout "gui/$(id -u)/$TLABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$TPLIST"
  launchctl enable "gui/$(id -u)/$TLABEL"
  printf "Installed %s: the agent team, daily at %02d:%02d and then every 10 minutes until today's Short is made (log: %s)\n" "$TLABEL" "$HOUR" "$MINUTE" "$PROJECT/logs/team-agent.log"
fi
echo "Runs with: $NODE (only while the Mac is awake)"
echo "Test both now without making anything: npm run schedule:test"
echo "Remove both with: npm run schedule:uninstall"
