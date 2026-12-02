#!/bin/bash
# Starts the scheduled job once through launchd in dry-run mode, to check
# macOS lets it reach the project folder and that it can ask GitHub about
# today's cloud run. Makes no video.
set -uo pipefail
LABEL="com.outrun_physics.schedule-test"
SUPPORT="$HOME/Library/Application Support/Outrun_Physics"
LOGS="$HOME/Library/Logs/Outrun_Physics"
P="$HOME/Library/LaunchAgents/$LABEL.plist"
NODE="$(command -v node)"
[ -f "$SUPPORT/launcher-video-agent.mjs" ] || { echo "Install first: npm run schedule:install"; exit 1; }
for NAME in video-agent shorts-agent; do
cat > "$P" <<EOT
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>$LABEL</string>
<key>ProgramArguments</key><array><string>$NODE</string><string>$SUPPORT/launcher-$NAME.mjs</string></array>
<key>EnvironmentVariables</key><dict><key>HYPO_DRY_RUN</key><string>1</string></dict>
<key>RunAtLoad</key><true/>
<key>StandardErrorPath</key><string>$LOGS/schedule-test.err.log</string>
</dict></plist>
EOT
launchctl bootstrap "gui/$(id -u)" "$P"
# wait for the dry run to finish (asking GitHub can take a few seconds)
for i in $(seq 1 30); do launchctl print "gui/$(id -u)/$LABEL" 2>/dev/null | grep -q "last exit code = [0-9]" && break; sleep 1; done
CODE=$(launchctl print "gui/$(id -u)/$LABEL" 2>/dev/null | awk '/last exit code/ {print $NF}')
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null; rm -f "$P"
if [ "$CODE" = "0" ]; then echo "OK ($NAME): it can reach the project folder and GitHub."; tail -n 1 "$(cd "$(dirname "$0")/.." && pwd)/logs/$NAME.log" | sed "s/^/  /"; elif [ "$CODE" = "2" ]; then echo "GITHUB ($NAME): it can reach the project folder, but not GitHub (is gh signed in? gh auth status)."; tail -n 2 "$(cd "$(dirname "$0")/.." && pwd)/logs/$NAME.log" | sed "s/^/  /"; else echo "BLOCKED ($NAME, exit $CODE): macOS stops it from reaching the project folder. See README, 'Daily schedule'."; tail -n 3 "$LOGS/$NAME.log" 2>/dev/null; fi
done
