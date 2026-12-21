package com.jvmai;

import com.k2fsa.sherpa.onnx.*;
import javax.sound.sampled.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

public class JarvisHandsFreeDemo {

    private static final String VAD_MODEL   = "models/silero_vad.onnx";
    private static final String WHISPER_DIR = "models/sherpa-onnx-whisper-tiny.en";
    private static final String KOKORO_DIR  = "models/kokoro-en-v0_19";

    // Speaker ID 9 = bm_george (British male), 10 = bm_lewis (British male)
    private static final int SPEAKER_ID     = 10;

    public static void main(String[] args) throws Exception {
        Vad vad               = createSileroVad();
        OfflineRecognizer stt = createWhisperStt();
        OfflineTts tts        = createJarvisTts();

        try {
            // 1. Speak greeting BEFORE opening the microphone line
            speak(tts, "Voice activity detection online, sir. Speak whenever you are ready.");

            while (true) {
                // 2. Open mic fresh for this turn and wait until Silero VAD captures a full utterance
                float[] speechAudio = listenForUtterance(vad);

                String transcript = transcribe(stt, speechAudio);
                System.out.println("\nYou: " + transcript);

                if (!transcript.isBlank()) {
                    if (transcript.toLowerCase().contains("shut down") ||
                        transcript.toLowerCase().contains("exit")) {
                        speak(tts, "Powering down voice systems. Goodbye, sir.");
                        return;
                    }
                    speak(tts, "You said: " + transcript);
                }
            }
        } finally {
            vad.release();
            stt.release();
            tts.release();
        }
    }

    /** Opens the mic cleanly, displays live volume level, and returns when user stops speaking */
    private static float[] listenForUtterance(Vad vad) throws LineUnavailableException {
        vad.reset();
        AudioFormat micFormat = new AudioFormat(16000, 16, 1, true, false);

        try (TargetDataLine mic = AudioSystem.getTargetDataLine(micFormat)) {
            mic.open(micFormat);
            mic.start();
            System.out.println("\n[Listening... Speak naturally; stops automatically on silence]");

            int windowSize = 512;
            byte[] rawBytes = new byte[windowSize * 2];
            float[] samples = new float[windowSize];
            int frameCount = 0;

            while (true) {
                int bytesRead = mic.read(rawBytes, 0, rawBytes.length);
                if (bytesRead < rawBytes.length) continue;

                double sumSq = 0;
                for (int i = 0; i < windowSize; i++) {
                    short pcm = (short) ((rawBytes[2 * i] & 0xFF) | (rawBytes[2 * i + 1] << 8));
                    samples[i] = pcm / 32768.0f;
                    sumSq += samples[i] * samples[i];
                }

                // Print live mic level every ~0.5s so you can verify audio is arriving
                if (++frameCount % 16 == 0) {
                    double rms = Math.sqrt(sumSq / windowSize);
                    int bars = Math.min(20, (int) (rms * 100));
                    System.out.print("\rMic level: [" + "#".repeat(bars) + " ".repeat(20 - bars) + "] ");
                }

                vad.acceptWaveform(samples);

                if (!vad.empty()) {
                    SpeechSegment segment = vad.front();
                    float[] speechAudio = segment.getSamples();
                    vad.pop();
                    System.out.println();
                    return speechAudio;
                }
            }
        }
    }

    private static Vad createSileroVad() {
        SileroVadModelConfig silero = SileroVadModelConfig.builder()
                .setModel(VAD_MODEL)
                .setThreshold(0.35f)
                .setMinSilenceDuration(0.6f)
                .setMinSpeechDuration(0.25f)
                .setWindowSize(512)
                .build();

        VadModelConfig vadConfig = VadModelConfig.builder()
                .setSileroVadModelConfig(silero)
                .setSampleRate(16000)
                .setNumThreads(1)
                .setProvider("cpu")
                .build();

        return new Vad(vadConfig);
    }

    private static OfflineRecognizer createWhisperStt() {
        OfflineWhisperModelConfig whisper = OfflineWhisperModelConfig.builder()
                .setEncoder(WHISPER_DIR + "/tiny.en-encoder.int8.onnx")
                .setDecoder(WHISPER_DIR + "/tiny.en-decoder.int8.onnx")
                .setLanguage("en")
                .setTask("transcribe")
                .build();

        OfflineModelConfig modelConfig = OfflineModelConfig.builder()
                .setWhisper(whisper)
                .setTokens(WHISPER_DIR + "/tiny.en-tokens.txt")
                .setNumThreads(4)
                .setProvider("cpu")
                .build();

        return new OfflineRecognizer(
                OfflineRecognizerConfig.builder()
                        .setOfflineModelConfig(modelConfig)
                        .build()
        );
    }

    private static OfflineTts createJarvisTts() {
        OfflineTtsKokoroModelConfig kokoro = OfflineTtsKokoroModelConfig.builder()
                .setModel(KOKORO_DIR + "/model.onnx")
                .setVoices(KOKORO_DIR + "/voices.bin")
                .setTokens(KOKORO_DIR + "/tokens.txt")
                .setDataDir(KOKORO_DIR + "/espeak-ng-data")
                .setLengthScale(1.0f)
                .build();

        OfflineTtsModelConfig modelConfig = OfflineTtsModelConfig.builder()
                .setKokoro(kokoro)
                .setNumThreads(4)
                .setProvider("cpu")
                .build();

        return new OfflineTts(
                OfflineTtsConfig.builder()
                        .setModel(modelConfig)
                        .build()
        );
    }

    private static String transcribe(OfflineRecognizer stt, float[] pcm16k) {
        OfflineStream stream = stt.createStream();
        try {
            stream.acceptWaveform(pcm16k, 16000);
            stt.decode(stream);
            return stt.getResult(stream).getText().trim();
        } finally {
            stream.release();
        }
    }

    private static void speak(OfflineTts tts, String text) throws LineUnavailableException {
        GeneratedAudio audio = tts.generate(text, SPEAKER_ID, 1.0f);
        float[] samples = audio.getSamples();
        AudioFormat format = new AudioFormat(audio.getSampleRate(), 16, 1, true, false);

        try (SourceDataLine speaker = AudioSystem.getSourceDataLine(format)) {
            speaker.open(format);
            speaker.start();

            ByteBuffer buf = ByteBuffer.allocate(samples.length * 2).order(ByteOrder.LITTLE_ENDIAN);
            for (float s : samples) {
                short pcm = (short) Math.max(-32768, Math.min(32767, s * 32767.0f));
                buf.putShort(pcm);
            }
            speaker.write(buf.array(), 0, buf.position());
            speaker.drain();
        }
    }
}
