import Foundation
import Vision
import CoreImage

let args = CommandLine.arguments
guard args.count == 3 else { fatalError("usage: cutout <image> <out.png>") }
guard let image = CIImage(contentsOf: URL(fileURLWithPath: args[1])) else { fatalError("cannot read image") }
let handler = VNImageRequestHandler(ciImage: image)
let request = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([request])
guard let result = request.results?.first else { fatalError("no subject found") }
let buffer = try result.generateMaskedImage(ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: true)
try CIContext().writePNGRepresentation(of: CIImage(cvPixelBuffer: buffer), to: URL(fileURLWithPath: args[2]), format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB())
