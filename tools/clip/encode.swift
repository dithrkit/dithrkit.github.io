// The frames of session.c as a video without sound: encode <frames> <width> <height> <out.mp4>
// Each pixel becomes 2 by 2, so that the colors stay sharp: a video keeps color at half size.
import AVFoundation

let args = CommandLine.arguments
let (width, height, scale) = (Int(args[2])!, Int(args[3])!, 2)
let input = FileHandle(forReadingAtPath: args[1])!
let output = URL(fileURLWithPath: args[4])
try? FileManager.default.removeItem(at: output)

let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let track = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: width * scale,
    AVVideoHeightKey: height * scale,
    AVVideoColorPropertiesKey: [
        AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
        AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
        AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
    ],
    AVVideoCompressionPropertiesKey: [
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoAverageBitRateKey: 900_000,
        AVVideoMaxKeyFrameIntervalKey: 600,
        AVVideoExpectedSourceFrameRateKey: 60,
    ],
])
track.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: track, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: width * scale,
    kCVPixelBufferHeightKey as String: height * scale,
])
writer.add(track)
writer.startWriting()
writer.startSession(atSourceTime: .zero)

var count: Int64 = 0
while let data = try input.read(upToCount: width * height * 4), data.count == width * height * 4 {
    autoreleasepool {
        while !track.isReadyForMoreMediaData { usleep(500) }
        var made: CVPixelBuffer?
        CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &made)
        let buffer = made!
        CVPixelBufferLockBaseAddress(buffer, [])
        let base = CVPixelBufferGetBaseAddress(buffer)!
        let stride = CVPixelBufferGetBytesPerRow(buffer)
        data.withUnsafeBytes { raw in
            let from = raw.bindMemory(to: UInt32.self)
            for y in 0..<height * scale {
                let row = (base + y * stride).assumingMemoryBound(to: UInt32.self)
                let start = y / scale * width
                for x in 0..<width * scale { row[x] = from[start + x / scale] }
            }
        }
        CVPixelBufferUnlockBaseAddress(buffer, [])
        adaptor.append(buffer, withPresentationTime: CMTime(value: count, timescale: 60))
        count += 1
    }
}
track.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
guard writer.status == .completed else { fatalError("\(String(describing: writer.error))") }
print("\(count) frames, \(Double(count) / 60) seconds")
