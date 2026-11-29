import Cocoa

let outPath = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "/tmp/KeynookIcon.png"
let size: CGFloat = 1024

let img = NSImage(size: NSSize(width: size, height: size))
img.lockFocus()
guard let ctx = NSGraphicsContext.current?.cgContext else { exit(1) }
ctx.setAllowsAntialiasing(true)
ctx.setShouldAntialias(true)

func rgb(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1.0) -> CGColor {
    NSColor(srgbRed: r / 255.0, green: g / 255.0, blue: b / 255.0, alpha: a).cgColor
}

// 1. Outer macOS squircle — warm walnut espresso
let inset: CGFloat = 96
let rect = CGRect(x: inset, y: inset, width: size - inset * 2, height: size - inset * 2)
let outerPath = CGPath(roundedRect: rect, cornerWidth: 188, cornerHeight: 188, transform: nil)

ctx.saveGState()
ctx.addPath(outerPath)
ctx.clip()
let bgGrad = CGGradient(
    colorsSpace: CGColorSpaceCreateDeviceRGB(),
    colors: [
        rgb(68, 52, 42),   // warm walnut top
        rgb(38, 29, 23),   // deep espresso bottom
    ] as CFArray,
    locations: [0.0, 1.0]
)!
ctx.drawLinearGradient(
    bgGrad,
    start: CGPoint(x: size / 2, y: rect.maxY),
    end: CGPoint(x: size / 2, y: rect.minY),
    options: []
)
ctx.restoreGState()

// Subtle warm rim
ctx.addPath(outerPath)
ctx.setStrokeColor(rgb(255, 236, 214, 0.14))
ctx.setLineWidth(6)
ctx.strokePath()

// 2. Sculpted PBT Cream Keycap (beveled skirt)
let skirtRect = CGRect(x: 204, y: 198, width: 616, height: 616)
let skirtPath = CGPath(roundedRect: skirtRect, cornerWidth: 138, cornerHeight: 138, transform: nil)

ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: -22), blur: 36, color: rgb(14, 9, 6, 0.5))
ctx.addPath(skirtPath)
ctx.setFillColor(rgb(206, 191, 170))
ctx.fillPath()
ctx.restoreGState()

ctx.saveGState()
ctx.addPath(skirtPath)
ctx.clip()
let skirtGrad = CGGradient(
    colorsSpace: CGColorSpaceCreateDeviceRGB(),
    colors: [
        rgb(234, 223, 207),
        rgb(184, 167, 145),
    ] as CFArray,
    locations: [0.0, 1.0]
)!
ctx.drawLinearGradient(
    skirtGrad,
    start: CGPoint(x: size / 2, y: skirtRect.maxY),
    end: CGPoint(x: size / 2, y: skirtRect.minY),
    options: []
)
ctx.restoreGState()

// 3. Keycap Top Face (warm linen cream)
let topRect = CGRect(x: 244, y: 274, width: 536, height: 510)
let topPath = CGPath(roundedRect: topRect, cornerWidth: 108, cornerHeight: 108, transform: nil)

ctx.saveGState()
ctx.addPath(topPath)
ctx.clip()
let topGrad = CGGradient(
    colorsSpace: CGColorSpaceCreateDeviceRGB(),
    colors: [
        rgb(253, 249, 242),
        rgb(242, 234, 220),
    ] as CFArray,
    locations: [0.0, 1.0]
)!
ctx.drawLinearGradient(
    topGrad,
    start: CGPoint(x: size / 2, y: topRect.maxY),
    end: CGPoint(x: size / 2, y: topRect.minY),
    options: []
)
ctx.restoreGState()

ctx.addPath(topPath)
ctx.setStrokeColor(rgb(255, 253, 249, 0.85))
ctx.setLineWidth(4)
ctx.strokePath()

// 4. Clean rounded "K" legend (top-left PBT style or centered — centered reads best at small Dock sizes)
let baseFont = NSFont.systemFont(ofSize: 270, weight: .semibold)
let roundedDesc = baseFont.fontDescriptor.withDesign(.rounded) ?? baseFont.fontDescriptor
let kFont = NSFont(descriptor: roundedDesc, size: 270) ?? baseFont

let attrs: [NSAttributedString.Key: Any] = [
    .font: kFont,
    .foregroundColor: NSColor(srgbRed: 56/255, green: 42/255, blue: 34/255, alpha: 1.0),
]
let kStr = NSAttributedString(string: "K", attributes: attrs)
let kSize = kStr.size()
kStr.draw(at: CGPoint(x: (size - kSize.width) / 2, y: topRect.midY - kSize.height / 2 + 28))

// 5. Single warm terracotta tactile homing bar
let homingW: CGFloat = 136
let homingH: CGFloat = 20
let homingRect = CGRect(x: (size - homingW) / 2, y: 344, width: homingW, height: homingH)
let homingPath = CGPath(roundedRect: homingRect, cornerWidth: 10, cornerHeight: 10, transform: nil)
ctx.addPath(homingPath)
ctx.setFillColor(rgb(218, 122, 72))
ctx.fillPath()

img.unlockFocus()

if let tiff = img.tiffRepresentation,
   let rep = NSBitmapImageRep(data: tiff),
   let png = rep.representation(using: .png, properties: [:]) {
    try png.write(to: URL(fileURLWithPath: outPath))
}
