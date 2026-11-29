#!/bin/bash
# Shows whether the two daily agents are installed and when they last ran.
PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
for pair in "com.outrun_physics.make-video:video-agent" "com.outrun_physics.make-shorts:shorts-agent"; do
  LABEL="${pair%%:*}"; NAME="${pair##*:}"
  if launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
    echo "Installed: $LABEL"
    launchctl print "gui/$(id -u)/$LABEL" | grep -E "state|last exit code|Hour|Minute|runs" | sed 's/^/  /'
  else
    echo "Not installed: $LABEL (install with: npm run schedule:install)"
  fi
  echo "  Last log lines ($NAME):"
  tail -n 3 "$PROJECT/logs/$NAME.log" 2>/dev/null | sed 's/^/    /' || true
  [ -f "$PROJECT/logs/$NAME.log" ] || echo "    (no runs yet)"
done
