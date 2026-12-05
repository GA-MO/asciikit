import Foundation
import Vision
import CoreImage
import AppKit

let args = CommandLine.arguments
let input = URL(fileURLWithPath: args[1])
let output = URL(fileURLWithPath: args[2])
guard let image = CIImage(contentsOf: input) else { fatalError("cannot read image") }
let handler = VNImageRequestHandler(ciImage: image)
let request = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([request])
guard let result = request.results?.first else { fatalError("no subject found") }
let buffer = try result.generateMaskedImage(ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: true)
let masked = CIImage(cvPixelBuffer: buffer)
let black = CIImage(color: .black).cropped(to: masked.extent)
let composed = masked.composited(over: black)
let ctx = CIContext()
try ctx.writePNGRepresentation(of: composed, to: output, format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB())
