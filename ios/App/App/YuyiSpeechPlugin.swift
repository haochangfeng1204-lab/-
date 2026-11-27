import AVFoundation
import Capacitor
import UIKit

@objc(YuyiSpeechPlugin)
public final class YuyiSpeechPlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate {
    public let identifier = "YuyiSpeechPlugin"
    public let jsName = "YuyiSpeech"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private struct Playback {
        let utterance: AVSpeechUtterance
        let call: CAPPluginCall
        let timeout: DispatchWorkItem
    }

    private lazy var synthesizer: AVSpeechSynthesizer = {
        let synthesizer = AVSpeechSynthesizer()
        synthesizer.delegate = self
        synthesizer.usesApplicationAudioSession = true
        return synthesizer
    }()
    private lazy var audioSession = AVAudioSession.sharedInstance()
    private var playback: Playback?

    public override func load() {
        NotificationCenter.default.addObserver(
            self, selector: #selector(appDidEnterBackground(_:)),
            name: UIApplication.didEnterBackgroundNotification, object: nil
        )
        NotificationCenter.default.addObserver(
            self, selector: #selector(audioWasInterrupted(_:)),
            name: AVAudioSession.interruptionNotification, object: nil
        )
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    @objc func speak(_ call: CAPPluginCall) {
        let word = (call.getString("word") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !word.isEmpty, word.utf16.count <= 400 else {
            call.reject("请选择不超过 400 个字符的词句。", "INVALID_WORD")
            return
        }

        let language: String
        switch call.getString("language") {
        case "en": language = "en-US"
        case "zh": language = "zh-CN"
        default:
            call.reject("请选择英语或普通话。", "INVALID_LANGUAGE")
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let self else {
                call.reject("发音功能暂不可用。", "SPEECH_UNAVAILABLE")
                return
            }
            self.start(word, language: language, call: call)
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.cancel(deactivate: true)
            call.resolve()
        }
    }

    private func start(_ word: String, language: String, call: CAPPluginCall) {
        cancel(deactivate: false)
        guard let voice = AVSpeechSynthesisVoice(language: language) else {
            deactivateSession()
            call.reject("这台 iPhone 暂无对应语言的系统语音。", "VOICE_UNAVAILABLE")
            return
        }

        do {
            try audioSession.setCategory(.playback, mode: .default, options: [.duckOthers])
            try audioSession.setActive(true)
        } catch {
            deactivateSession()
            call.reject("暂时无法启动音频播放。", "AUDIO_UNAVAILABLE", error)
            return
        }

        let utterance = AVSpeechUtterance(string: word)
        utterance.voice = voice
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.9
        let timeout = DispatchWorkItem { [weak self, weak utterance] in
            guard let self, let utterance, self.playback?.utterance === utterance else { return }
            self.cancel(deactivate: true, error: "发音播放超时，请重试。", code: "SPEECH_TIMEOUT")
        }
        playback = Playback(utterance: utterance, call: call, timeout: timeout)
        synthesizer.speak(utterance)
        let limit = max(12.0, min(90.0, Double(word.utf16.count) / 4.0 + 5))
        DispatchQueue.main.asyncAfter(deadline: .now() + limit, execute: timeout)
    }

    private func cancel(
        deactivate: Bool,
        error: String = "发音已取消。",
        code: String = "SPEECH_CANCELLED"
    ) {
        guard let playing = playback else { return }
        playback = nil
        playing.timeout.cancel()
        synthesizer.stopSpeaking(at: .immediate)
        if deactivate { deactivateSession() }
        playing.call.reject(error, code)
    }

    private func deactivateSession() {
        try? audioSession.setActive(false, options: [.notifyOthersOnDeactivation])
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            guard let self, let playing = self.playback, playing.utterance === utterance else { return }
            self.playback = nil
            playing.timeout.cancel()
            self.deactivateSession()
            playing.call.resolve()
        }
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { [weak self] in
            guard let self, self.playback?.utterance === utterance else { return }
            self.cancel(deactivate: true)
        }
    }

    @objc private func appDidEnterBackground(_ notification: Notification) {
        DispatchQueue.main.async { [weak self] in self?.cancel(deactivate: true) }
    }

    @objc private func audioWasInterrupted(_ notification: Notification) {
        guard let raw = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
        DispatchQueue.main.async { [weak self] in self?.cancel(deactivate: true) }
    }
}
