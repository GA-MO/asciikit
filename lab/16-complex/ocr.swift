import CoreImage
import Foundation
import Vision

let args = CommandLine.arguments
guard args.count >= 3, let radius = Double(args[2]), let input = CIImage(contentsOf: URL(fileURLWithPath: args[1])) else {
  FileHandle.standardError.write("usage: ocr <png> <blur radius px>\n".data(using: .utf8)!)
  exit(2)
}
let image = radius > 0 ? input.clampedToExtent().applyingGaussianBlur(sigma: radius).cropped(to: input.extent) : input
let context = CIContext()
guard let cg = context.createCGImage(image, from: input.extent) else { exit(3) }
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = false
try VNImageRequestHandler(cgImage: cg).perform([request])
let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
print(lines.joined(separator: " "))
