#!/bin/bash
# Makes the Mac wake itself every day a few minutes before the team starts, so
# the daily Short is made even if the Mac was left asleep. Needs your admin
# password (macOS asks for it). Works best plugged in. Undo with:
#   sudo pmset repeat cancel
set -euo pipefail
PROJECT="$(cd "$(dirname "$0")/.." && pwd -P)"
HOUR="$(node -e "const c=require('$PROJECT/config/outrun_physics.config.json');console.log((c.schedule&&c.schedule.hour)??10)")"
MINUTE="$(node -e "const c=require('$PROJECT/config/outrun_physics.config.json');console.log((c.schedule&&c.schedule.minute)??0)")"
WAKE=$(( HOUR * 60 + MINUTE - 5 ))
TIME=$(printf "%02d:%02d:00" $(( WAKE / 60 )) $(( WAKE % 60 )))
echo "Asking macOS to wake the Mac every day at $TIME (5 minutes before the team starts)."
sudo pmset repeat wakeorpoweron MTWRFSU "$TIME"
pmset -g sched
