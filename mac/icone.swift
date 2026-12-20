import AppKit
let s = 1024.0, r = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1024, pixelsHigh: 1024, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: r); NSColor(white: 0.04, alpha: 1).setFill(); NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 186, yRadius: 186).fill()
NSColor(red: 1, green: 0.416, blue: 0.169, alpha: 1).setFill()
for (i, h) in [190.0, 330, 470, 330, 190].enumerated() { NSBezierPath(roundedRect: NSRect(x: 272 + Double(i) * 104, y: s / 2 - h / 2, width: 64, height: h), xRadius: 32, yRadius: 32).fill() }
try! r.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
