// Tách chủ thể khỏi nền bằng Apple Vision, ghi PNG có kênh alpha.
// swift cutout.swift <input> <output.png>
import Foundation
import Vision
import CoreImage
import CoreImage.CIFilterBuiltins
let a = CommandLine.arguments
let input = CIImage(contentsOf: URL(fileURLWithPath: a[1]), options: [.applyOrientationProperty: true])!
let req = VNGenerateForegroundInstanceMaskRequest()
let handler = VNImageRequestHandler(ciImage: input)
try handler.perform([req])
guard let obs = req.results?.first else { print("NO_SUBJECT \(a[1])"); exit(2) }
let mask = try obs.generateScaledMaskForImage(forInstances: obs.allInstances, from: handler)
let f = CIFilter.blendWithMask()
f.inputImage = input
f.backgroundImage = CIImage.empty()
f.maskImage = CIImage(cvPixelBuffer: mask)
let ctx = CIContext()
try ctx.writePNGRepresentation(of: f.outputImage!, to: URL(fileURLWithPath: a[2]), format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
print("OK \(obs.allInstances.count) instances")
