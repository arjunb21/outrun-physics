// Draws the Agent Board app icon (a chip on a circuit board with a ladder and a
// snake) as a 1024x1024 PNG with CoreGraphics. Usage: make-icon <out.png>
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let size = 1024
let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "icon-1024.png"
let cs = CGColorSpaceCreateDeviceRGB()
guard let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: cs,
                          bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { fatalError("no context") }

func rgb(_ hex: UInt32, _ a: CGFloat = 1) -> CGColor {
	CGColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: a)
}

// CoreGraphics has y up; flip so we can think top-down.
ctx.translateBy(x: 0, y: CGFloat(size))
ctx.scaleBy(x: 1, y: -1)

// Board tile (macOS icon grid: 824 px tile, 100 px margin)
let tile = CGRect(x: 100, y: 100, width: 824, height: 824)
let tilePath = CGPath(roundedRect: tile, cornerWidth: 185, cornerHeight: 185, transform: nil)
ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: 14), blur: 28, color: rgb(0x000000, 0.5))
ctx.addPath(tilePath)
ctx.setFillColor(rgb(0x07170f))
ctx.fillPath()
ctx.restoreGState()

ctx.saveGState()
ctx.addPath(tilePath)
ctx.clip()
// subtle top light
let grad = CGGradient(colorsSpace: cs, colors: [rgb(0x0e2a1d), rgb(0x05110b)] as CFArray, locations: [0, 1])!
ctx.drawLinearGradient(grad, start: CGPoint(x: 512, y: 100), end: CGPoint(x: 512, y: 924), options: [])

// dot grid
ctx.setFillColor(rgb(0x173b2a))
for gx in stride(from: 120, through: 900, by: 32) {
	for gy in stride(from: 120, through: 900, by: 32) {
		ctx.fillEllipse(in: CGRect(x: gx - 2, y: gy - 2, width: 4, height: 4))
	}
}

// traces from the chip to the edges, 45-degree bends, with vias
func trace(_ pts: [CGPoint], color: CGColor, width: CGFloat, glow: CGColor? = nil) {
	ctx.saveGState()
	if let glow { ctx.setShadow(offset: .zero, blur: 18, color: glow) }
	ctx.setStrokeColor(color)
	ctx.setLineWidth(width)
	ctx.setLineCap(.round)
	ctx.setLineJoin(.round)
	ctx.addLines(between: pts)
	ctx.strokePath()
	ctx.restoreGState()
	if let last = pts.last {
		ctx.setFillColor(rgb(0x05110b))
		ctx.fillEllipse(in: CGRect(x: last.x - 13, y: last.y - 13, width: 26, height: 26))
		ctx.setStrokeColor(color)
		ctx.setLineWidth(6)
		ctx.strokeEllipse(in: CGRect(x: last.x - 13, y: last.y - 13, width: 26, height: 26))
	}
}
let copper = rgb(0xc07a35)
let cyan = rgb(0x2de2e6)
trace([CGPoint(x: 330, y: 400), CGPoint(x: 250, y: 400), CGPoint(x: 190, y: 340), CGPoint(x: 190, y: 220)], color: copper, width: 12)
trace([CGPoint(x: 330, y: 470), CGPoint(x: 160, y: 470)], color: cyan, width: 10, glow: cyan)
trace([CGPoint(x: 330, y: 620), CGPoint(x: 240, y: 620), CGPoint(x: 180, y: 680), CGPoint(x: 180, y: 800)], color: copper, width: 12)
trace([CGPoint(x: 694, y: 380), CGPoint(x: 780, y: 380), CGPoint(x: 840, y: 320), CGPoint(x: 840, y: 210)], color: cyan, width: 10, glow: cyan)
trace([CGPoint(x: 694, y: 560), CGPoint(x: 870, y: 560)], color: copper, width: 12)
trace([CGPoint(x: 694, y: 650), CGPoint(x: 770, y: 650), CGPoint(x: 830, y: 710), CGPoint(x: 830, y: 820)], color: copper, width: 12)
trace([CGPoint(x: 450, y: 330), CGPoint(x: 450, y: 220), CGPoint(x: 400, y: 170)], color: copper, width: 12)
trace([CGPoint(x: 580, y: 330), CGPoint(x: 580, y: 190)], color: cyan, width: 10, glow: cyan)
trace([CGPoint(x: 520, y: 694), CGPoint(x: 520, y: 850)], color: copper, width: 12)
ctx.restoreGState()

// the chip
let chip = CGRect(x: 330, y: 330, width: 364, height: 364)
ctx.setFillColor(rgb(0xd1953f))
for i in 0..<7 {
	let o = CGFloat(i) * 48 + 38
	ctx.fill(CGRect(x: chip.minX + o - 9, y: chip.minY - 26, width: 18, height: 30))
	ctx.fill(CGRect(x: chip.minX + o - 9, y: chip.maxY - 4, width: 18, height: 30))
	ctx.fill(CGRect(x: chip.minX - 26, y: chip.minY + o - 9, width: 30, height: 18))
	ctx.fill(CGRect(x: chip.maxX - 4, y: chip.minY + o - 9, width: 30, height: 18))
}
ctx.saveGState()
ctx.setShadow(offset: .zero, blur: 40, color: rgb(0x2de2e6, 0.55))
ctx.addPath(CGPath(roundedRect: chip, cornerWidth: 34, cornerHeight: 34, transform: nil))
ctx.setFillColor(rgb(0x0f141c))
ctx.fillPath()
ctx.restoreGState()
ctx.addPath(CGPath(roundedRect: chip.insetBy(dx: 14, dy: 14), cornerWidth: 24, cornerHeight: 24, transform: nil))
ctx.setStrokeColor(rgb(0x2de2e6, 0.7))
ctx.setLineWidth(5)
ctx.strokePath()

// ladder (gold), bottom-left to top-right on the chip
let la = CGPoint(x: 405, y: 640)
let lb = CGPoint(x: 560, y: 385)
let dx = lb.x - la.x, dy = lb.y - la.y
let len = (dx * dx + dy * dy).squareRoot()
let nx = -dy / len * 30, ny = dx / len * 30
ctx.saveGState()
ctx.setShadow(offset: .zero, blur: 16, color: rgb(0xffd166, 0.8))
ctx.setStrokeColor(rgb(0xffd166))
ctx.setLineCap(.round)
ctx.setLineWidth(13)
ctx.addLines(between: [CGPoint(x: la.x + nx, y: la.y + ny), CGPoint(x: lb.x + nx, y: lb.y + ny)])
ctx.addLines(between: [CGPoint(x: la.x - nx, y: la.y - ny), CGPoint(x: lb.x - nx, y: lb.y - ny)])
ctx.strokePath()
ctx.setLineWidth(10)
for i in 1...5 {
	let t = CGFloat(i) / 6
	let p = CGPoint(x: la.x + dx * t, y: la.y + dy * t)
	ctx.addLines(between: [CGPoint(x: p.x + nx, y: p.y + ny), CGPoint(x: p.x - nx, y: p.y - ny)])
}
ctx.strokePath()
ctx.restoreGState()

// snake (magenta), head top-right, sliding down to the bottom-right
let snake = CGMutablePath()
snake.move(to: CGPoint(x: 625, y: 420))
snake.addCurve(to: CGPoint(x: 600, y: 540), control1: CGPoint(x: 700, y: 450), control2: CGPoint(x: 540, y: 490))
snake.addCurve(to: CGPoint(x: 640, y: 650), control1: CGPoint(x: 660, y: 590), control2: CGPoint(x: 700, y: 620))
ctx.saveGState()
ctx.setShadow(offset: .zero, blur: 22, color: rgb(0xff3df2, 0.9))
ctx.setStrokeColor(rgb(0xff3df2))
ctx.setLineWidth(30)
ctx.setLineCap(.round)
ctx.addPath(snake)
ctx.strokePath()
ctx.restoreGState()
ctx.setStrokeColor(rgb(0x7a1a78))
ctx.setLineWidth(30)
ctx.setLineDash(phase: 0, lengths: [10, 26])
ctx.addPath(snake)
ctx.strokePath()
ctx.setLineDash(phase: 0, lengths: [])
// head
ctx.setFillColor(rgb(0xff3df2))
ctx.fillEllipse(in: CGRect(x: 592, y: 388, width: 62, height: 54))
ctx.setFillColor(rgb(0xffffff))
ctx.fillEllipse(in: CGRect(x: 604, y: 396, width: 17, height: 17))
ctx.fillEllipse(in: CGRect(x: 627, y: 396, width: 17, height: 17))
ctx.setFillColor(rgb(0x111111))
ctx.fillEllipse(in: CGRect(x: 609, y: 400, width: 8, height: 8))
ctx.fillEllipse(in: CGRect(x: 632, y: 400, width: 8, height: 8))

guard let img = ctx.makeImage(),
      let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: out) as CFURL, UTType.png.identifier as CFString, 1, nil) else { fatalError("no image") }
CGImageDestinationAddImage(dest, img, nil)
if !CGImageDestinationFinalize(dest) { fatalError("write failed") }
print(out)
