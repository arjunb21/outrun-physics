// Prints the CGWindowID of the first on-screen window owned by an app (default "Agent Board").
// Used for screenshots: screencapture -l $(window-id) out.png
import CoreGraphics
import Foundation
let owner = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "Agent Board"
let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
for w in list where (w[kCGWindowOwnerName as String] as? String) == owner && (w[kCGWindowLayer as String] as? Int) == 0 {
	print(w[kCGWindowNumber as String] as? Int ?? 0)
	exit(0)
}
exit(1)
