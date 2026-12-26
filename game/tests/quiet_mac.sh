#!/bin/bash
# Mac test runners only, never a player's or the owner's machine: pauses macOS's own background jobs (updates, Spotlight, analysis)
# while the speed is measured. Order ladder run 51911329527: 5 of 9 frames over 100 ms fell within 3 s of an update-service burst,
# and such bursts filled 13% of the time; the plain three.js scene had them as often as the game. No bar is changed by this.
[ "$GITHUB_ACTIONS" = true ] && [ "$(uname)" = Darwin ] || { echo "quiet_mac: not a Mac runner, nothing done"; exit 0; }
sudo mdutil -a -i off > /dev/null 2>&1
sudo softwareupdate --schedule off > /dev/null 2>&1
LIST="softwareupdated SoftwareUpdateNotificationManager nsattributedstringagent mds mds_stores mdworker_shared mdworker mobileassetd dasd mlhostd intelligenceplatformd geoanalyticsd biomesyncd photoanalysisd suggestd com.apple.WebKit.WebContent"
( while true; do for n in $LIST; do sudo pkill -STOP -x "$n"; done; sleep 2; done ) > /dev/null 2>&1 &
sleep 3; echo "quiet_mac: paused now:"; ps -A -o stat=,comm= | awk '$1 ~ /^T/ {print $2}' | xargs -n1 basename 2>/dev/null | sort | uniq -c
