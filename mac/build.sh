#!/bin/zsh
set -e; cd "$(dirname "$0")"; A="Jarvis.app"; rm -rf "$A"; mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources"
# Les outils Apple de ce Mac déclarent SwiftBridging deux fois : on masque le doublon.
T=$(mktemp -d); : > $T/vide; print -r -- "{\"version\":0,\"case-sensitive\":\"false\",\"roots\":[{\"type\":\"file\",\"name\":\"/Library/Developer/CommandLineTools/usr/include/swift/module.modulemap\",\"external-contents\":\"$T/vide\"}]}" > $T/vfs.yaml
swiftc -O -swift-version 5 -vfsoverlay $T/vfs.yaml -Xcc -ivfsoverlay -Xcc $T/vfs.yaml main.swift -o "$A/Contents/MacOS/jarvis"; cp Info.plist "$A/Contents/"; cp i.icns "$A/Contents/Resources/"
swiftc -O -swift-version 5 -vfsoverlay $T/vfs.yaml -Xcc -ivfsoverlay -Xcc $T/vfs.yaml page.swift -o "$A/Contents/MacOS/page"; codesign --force -s "${JARVIS_SIGN:--}" "$A/Contents/MacOS/page" # lit la page du navigateur
codesign --force -s "${JARVIS_SIGN:--}" "$A" # signature fixe : macOS garde les autorisations
