#!/bin/bash
# Builds "Agent Board" and installs it to ~/Applications/Agent Board.app.
# Uses only the installed Xcode tools (swiftc, sips, iconutil, codesign). No downloads.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
BUILD="$HERE/.build"
APP="${AGENT_BOARD_APP:-$HOME/Applications/Agent Board.app}"
ARCH="$(uname -m)"
TARGET="$ARCH-apple-macos13.0"

mkdir -p "$BUILD" "$(dirname "$APP")"

# 1. App icon: draw a PNG with CoreGraphics, then make the .icns
if [ ! -f "$BUILD/AppIcon.icns" ] || [ "$HERE/tools/make-icon.swift" -nt "$BUILD/AppIcon.icns" ]; then
	echo "==> Drawing the icon"
	swiftc -O -target "$TARGET" "$HERE/tools/make-icon.swift" -o "$BUILD/make-icon"
	"$BUILD/make-icon" "$BUILD/icon-1024.png" >/dev/null
	ICONSET="$BUILD/AppIcon.iconset"
	rm -rf "$ICONSET"
	mkdir -p "$ICONSET"
	for s in 16 32 128 256 512; do
		sips -z "$s" "$s" "$BUILD/icon-1024.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
		d=$((s * 2))
		sips -z "$d" "$d" "$BUILD/icon-1024.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
	done
	iconutil -c icns "$ICONSET" -o "$BUILD/AppIcon.icns"
fi

# 2. The app binary
echo "==> Compiling"
swiftc -O -target "$TARGET" -swift-version 5 \
	-framework AppKit -framework WebKit -framework UserNotifications \
	"$HERE/Sources/main.swift" -o "$BUILD/AgentBoard"

# 3. The bundle
echo "==> Assembling $APP"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BUILD/AgentBoard" "$APP/Contents/MacOS/AgentBoard"
cp "$BUILD/AppIcon.icns" "$APP/Contents/Resources/AppIcon.icns"
cp -R "$HERE/web" "$APP/Contents/Resources/web"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleName</key><string>Agent Board</string>
	<key>CFBundleDisplayName</key><string>Agent Board</string>
	<key>CFBundleIdentifier</key><string>com.outrunphysics.agentboard</string>
	<key>CFBundleExecutable</key><string>AgentBoard</string>
	<key>CFBundleIconFile</key><string>AppIcon</string>
	<key>CFBundlePackageType</key><string>APPL</string>
	<key>CFBundleShortVersionString</key><string>1.0</string>
	<key>CFBundleVersion</key><string>1</string>
	<key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
	<key>LSMinimumSystemVersion</key><string>13.0</string>
	<key>LSUIElement</key><false/>
	<key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
	<key>NSHighResolutionCapable</key><true/>
	<key>NSPrincipalClass</key><string>NSApplication</string>
	<key>NSHumanReadableCopyright</key><string>Outrun Physics. Shows the agent team; never uploads anything.</string>
</dict>
</plist>
PLIST

# 4. Ad-hoc signature so macOS will launch it
codesign --force --deep --sign - "$APP"
echo "==> Built $APP"
echo "    open \"$APP\"                 # watch the team"
echo "    open \"$APP\" --args --demo   # play the demo run"
