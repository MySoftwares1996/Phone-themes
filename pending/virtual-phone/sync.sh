#!/bin/bash
# Makes the test build's copy equal to the project's working copy; what Gradle has built there stays.
P=${P:-/home/user/Phone-themes}; B=$S/build/app; cd $P
{ git ls-files; git ls-files -o --exclude-standard; } | sort -u | while read -r f; do
  if [ ! -e "$f" ]; then [ -e "$B/$f" ] && { rm "$B/$f"; echo "- $f"; }
  elif ! cmp -s "$f" "$B/$f"; then mkdir -p "$B/$(dirname "$f")"; cp "$f" "$B/$f"; echo "+ $f"; fi
done
