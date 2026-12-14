import Foundation
import AVFoundation
import Speech

typealias Reply = @convention(c) (Int32, UnsafePointer<CChar>) -> Void

// Recognition state lives on the main queue. The input tap only appends buffers.
private final class Session {
    let engine = AVAudioEngine()
    let audio = SFSpeechAudioBufferRecognitionRequest()
    let recognizer: SFSpeechRecognizer?
    var task: SFSpeechRecognitionTask?
    var tapped = false
    var closing = false
    var words = ""
    let reply: Reply

    init(_ language: String, _ reply: @escaping Reply) {
        self.reply = reply
        recognizer = SFSpeechRecognizer(locale: Locale(identifier: language))
    }

    func start() {
        guard let recognizer = recognizer, recognizer.isAvailable else {
            finish("Speech recognition is unavailable. Check the language and your connection.", error: true)
            return
        }
        SFSpeechRecognizer.requestAuthorization { [weak self] status in
            DispatchQueue.main.async {
                guard let self = self, current === self else { return }
                guard status == .authorized else {
                    self.finish("Allow Daybloom under System Settings → Privacy & Security → Speech Recognition.", error: true)
                    return
                }
                AVCaptureDevice.requestAccess(for: .audio) { [weak self] ok in
                    DispatchQueue.main.async {
                        guard let self = self, current === self else { return }
                        if ok { self.listen(recognizer) }
                        else { self.finish("Allow Daybloom under System Settings → Privacy & Security → Microphone.", error: true) }
                    }
                }
            }
        }
    }

    func listen(_ recognizer: SFSpeechRecognizer) {
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0 && format.channelCount > 0 else {
            finish("No microphone detected.", error: true)
            return
        }
        audio.shouldReportPartialResults = true
        if recognizer.supportsOnDeviceRecognition { audio.requiresOnDeviceRecognition = true }
        let request = audio
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in request.append(buffer) }
        tapped = true
        engine.prepare()
        do { try engine.start() }
        catch { finish("Couldn’t start the microphone.", error: true); return }
        task = recognizer.recognitionTask(with: audio) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self = self, current === self else { return }
                if let result = result { self.words = result.bestTranscription.formattedString }
                if result?.isFinal == true || error != nil { self.submit() }
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now()+55) { [weak self] in self?.stop() }
    }

    func mute() {
        engine.stop()
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false; audio.endAudio() }
    }

    func stop() {
        guard !closing, current === self else { return }
        if task == nil { finish(""); return }
        closing = true
        mute()
        task?.finish()
        DispatchQueue.main.asyncAfter(deadline: .now()+3) { [weak self] in self?.submit() }
    }

    func submit() {
        if words.isEmpty { finish("No speech detected. Try again or check your dictation language.", error: true) }
        else { finish(words) }
    }

    func finish(_ text: String, error: Bool = false) {
        guard current === self else { return }
        current = nil
        mute()
        task?.cancel()
        task = nil
        text.withCString { reply(error ? 1 : 0, $0) }
    }
}
private var current: Session?

@_cdecl("daybloom_speak")
func speak(_ locale: UnsafePointer<CChar>, _ reply: @escaping Reply) {
    let language = String(cString: locale)
    DispatchQueue.main.async {
        current?.finish("")
        current = Session(language, reply)
        current?.start()
    }
}
@_cdecl("daybloom_mute")
func mute(_ cancel: Int32) {
    DispatchQueue.main.async {
        if cancel != 0 { current?.finish("") } else { current?.stop() }
    }
}
