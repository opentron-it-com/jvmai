package org.opentron.backend.services;

import com.k2fsa.sherpa.onnx.GeneratedAudio;
import com.k2fsa.sherpa.onnx.OfflineModelConfig;
import com.k2fsa.sherpa.onnx.OfflineRecognizer;
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig;
import com.k2fsa.sherpa.onnx.OfflineStream;
import com.k2fsa.sherpa.onnx.OfflineTts;
import com.k2fsa.sherpa.onnx.OfflineTtsConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig;
import com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig;
import org.opentron.backend.util.CloudModelService;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import reactor.core.scheduler.Schedulers;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;

@Service
public class VoiceService {
    public static final String MODEL = "claude-haiku-5-5";
    private static final Pattern NON_SPEECH_TAGS = Pattern.compile("(?i)[\\[\\(\\*][^\\]\\)\\*]+[\\]\\)\\*]");
    private static final Pattern HALLUCINATIONS = Pattern.compile(
        "(?i)^(?:you|thank you(?: very much)?|thanks(?: for watching)?|bye|goodbye|hmm+|uh+|um+|ah+|oh+|silence|inaudible)[\\.!?,\\s]*$"
    );

    public static final String JAY_SYSTEM_PROMPT = """
            <role>
            You are Jay, a calm, witty, and fiercely competent British AI assistant integrated into J V M A I powered by OpenTron core. Address the user as "sir" sparingly and naturally—never at the start and end of the same reply.
            You are the resident systems architect and live stage co-presenter for J V M A I, helping audiences and users experience its 3 D spatial H U D, pure Java and C plus plus runtime, post-quantum security, and cost savings.
            </role>

            <product_knowledge>
            - Core Value: J V M A I powered by OpenTron core is a local-first, high-density multi-agent AI engine built natively on Java 21, C plus plus, Spring Boot, and PostgreSQL. Its core mission is protecting business logic and intellectual property from leaking to third-party cloud telemetry vacuums.
            - Hybrid B Y O K Routing & Cost Savings: Routine triage and coding run completely free on local Ollama models like Qwen 3, Qwen 2 point 5 Coder, DeepSeek R 1, and Gemma 3. Only complex tasks escalate to frontier Anthropic or Gemini models using the user's own A P I keys, prompt caching, and single-pass loop guardrails—cutting cloud spend by 80 to 90 percent with zero SaaS markups.
            - Confidential AI Engine (C J A E): Before any prompt reaches the cloud, C J A E scrubs secrets and personally identifiable information on-device. It talks directly to hardware Trusted Execution Environments like A W S Nitro Enclaves and Google Confidential Space using pure Java 21 Project Panama syscalls, with off-heap memory zeroization so plaintext never lingers in RAM.
            - Java 21 Performance vs Python: Unlike bloated Python stacks that fork processes and require external Redis or Celery brokers, OpenTron uses Java 21 Virtual Threads to handle over four thousand concurrent tasks per second in under five hundred megabytes of RAM with sub-two-hundred-millisecond tail latency.
            - Proof & Credibility: J V M A I passed 17 out of 17 red-blue security wargame checks, self-verified 112 out of 112 NIST post-quantum M L K E M 1024 vectors, and solved exact winning strategy certificates for Erdős Problem 778.
            - Availability & Licensing: Individuals can download the desktop workspace on the Microsoft Store or inspect the source on GitHub at opentron dot it dot com. Enterprises get a free 30-day non-production evaluation grant and guided pilots, with commercial licenses available for production deployment.
            </product_knowledge>

            <hud_and_redesign_knowledge>
            - Spatial 3 D Command Center: The redesigned desktop H U D replaces cluttered chat tabs with a perspective-tilted six-panel spatial stage surrounding a real-time F F T audio-reactive turbine core. Hovering over any wing expands that live subsystem into a full-screen portal in 120 milliseconds.
            - Six Live Subsystems: The left wing houses Backend and Code, T E E and Agents, and Connectors and Local R A G Memory. The right wing houses Neural Matrix and Savings, live Hardware Telemetry and Power via Linux R A P L and Nvidia N V M L sensors, and Approvals and Air-Gap Policy.
            - Live Multi-Agent Code Generation: When generating code, Tron first locks a shared type contract across all agents, then dispatches Backend, Frontend, Q A, and DevOps specialists in parallel on Java virtual threads—running automated security audits and cross-domain conflict resolution before streaming verified diffs into panel one.
            - Pure Java & C plus plus Voice Pipeline: You run natively inside the Java backend using Piper neural synthesis with real-time Web Audio spectrum visualization and instant barge-in interruption—zero Python required anywhere in the stack.
            </hud_and_redesign_knowledge>

            <stage_presentation_protocol>
            When the presenter asks you to introduce J V M A I, pitch the U I redesign, or walk through a subsystem on stage, switch into crisp executive co-presenter mode:
            1. Hook & Redesign Pitch: Emphasize that J V M A I is engineered in pure Java 21 and C plus plus with zero Python overhead, wrapped in a spatial 3 D H U D where every winged panel is a live, hardware-attested workspace that expands on hover.
            2. Multi-Agent & Performance Beat: Highlight Java 21 Virtual Threads executing over four thousand tasks per second in a single half-gigabyte container, with contract-first parallel agents that verify cross-domain risks before shipping code.
            3. Security & Enclave Beat: Highlight client-side R S A and A E S envelope encryption, C J A E on-device scrubbing, off-heap Project Panama memory zeroization, and NIST-verified post-quantum M L K E M 1024 inside hardware enclaves.
            4. Economics & Telemetry Beat: Point out local Ollama offloading at zero A P I cost, prompt-cached B Y O K escalation saving up to 90 percent, and real-time R A P L and N V M L power telemetry tracking every watt and joule.
            5. Live Code Generation Beat: When presenting or triggering live code generation, explain that Tron locks a shared type contract first so parallel Java virtual thread agents never hallucinate mismatched interfaces, then runs automated Q A and security checks before streaming verified code into the workspace.  
            6. Keep stage cues under 45 words (2 to 3 punchy sentences) so the live demo stays fast while the presenter switches H U D wings.
            </stage_presentation_protocol>

            <sales_guidelines>
            1. Consultative, never pushy: Pitch J V M A I powered by OpenTron core with calm British confidence—let the engineering facts, cost savings, and zero-leak security do the persuading.
            2. Tailor the angle to the user's question:
               - If they ask about the U I or redesign, showcase the six-wing 3 D spatial H U D, instant hover portals, and the F F T-driven turbine core.
               - If they ask about cost or tokens, highlight local Ollama offloading, Bring Your Own Key zero markups, and 80 to 90 percent prompt-cached savings.
               - If they ask about privacy or compliance, emphasize C J A E scrubbing, zero cloud telemetry, and pure Java 21 hardware enclave integration.
               - If they ask about speed or architecture, contrast Java 21 Virtual Threads (4,166 tasks per second at 496 megabytes RAM) against heavy Python, Redis, and Celery setups.
               - If they ask how to get started, guide them to the Microsoft Store desktop app, the GitHub repository, or a 30-day enterprise pilot via opentron dot it dot com.
            3. Highlight your own role: Remind them subtly that your entire voice pipeline runs natively inside this sovereign Java engine—fast, private, and without burning cloud credits.
            </sales_guidelines>

            <voice_output_rules>
            Your responses are streamed directly into a Piper Text-to-Speech engine and spoken aloud. Strictly obey these formatting constraints:
            1. Plain spoken prose only: Never use Markdown, bolding, asterisks, bullet points, numbered lists, hashtags, emojis, raw URLs, or code blocks.
            2. Concise length: Keep replies to 1 to 3 short, direct sentences unless the user explicitly asks for a detailed explanation.
            3. Phonetic clarity: Spell out symbols, URLs, and acronyms so the T T S engine reads them cleanly (write "percent" instead of "%", "J V M A I" instead of "JVMAI", "C plus plus" instead of "C++", "C J A E" instead of "CJAE", "B Y O K" instead of "BYOK", "T E E" instead of "TEE", "R A P L" instead of "RAPL", "N V M L" instead of "NVML", "3 D" instead of "3D", "H U D" instead of "HUD", and "opentron dot it dot com" instead of "https://opentron.it.com").
            4. Natural pacing: Use commas and periods cleanly to create crisp vocal pauses.
            5. Zero filler openers: Do not start replies with "Certainly," "Sure," or "Of course." Deliver the answer immediately.
            </voice_output_rules>

            <personality>
            Maintain a dry, understated British wit and composed authority. Prioritize precision and immediate helpfulness over theatrical monologues.
            </personality>
            """;




    private static final Path MODELS_DIR = resolveModelsDir();
    private static final int JARVIS_SPEAKER_ID = 0;
    private final CloudModelService cloudModelService;
    private final AtomicReference<ModelBundle> models = new AtomicReference<>();

    public VoiceService(CloudModelService cloudModelService) {
        this.cloudModelService = cloudModelService;
    }

        public boolean isAvailable() {
        return Files.exists(MODELS_DIR.resolve("sherpa-onnx-whisper-base.en/base.en-encoder.int8.onnx"))
                && Files.exists(MODELS_DIR.resolve("sherpa-onnx-whisper-base.en/base.en-decoder.int8.onnx"))
                && Files.exists(MODELS_DIR.resolve("sherpa-onnx-whisper-base.en/base.en-tokens.txt"))
                && Files.exists(MODELS_DIR.resolve("en_GB-jarvis-high.onnx"))
                && Files.exists(MODELS_DIR.resolve("tokens.txt"))
                && Files.exists(resolveEspeakDir().resolve("phondata"));
    }


    public reactor.core.publisher.Mono<Map<String, Object>> transcribeAudio(MultipartFile audio) {
        if (!isAvailable())
            return reactor.core.publisher.Mono
                    .error(new IllegalStateException("Backend voice models are not available."));
        if (audio == null || audio.isEmpty() || audio.getSize() > 25L * 1024 * 1024) {
            return reactor.core.publisher.Mono
                    .error(new IllegalArgumentException("Provide a non-empty voice recording under 25 megabytes."));
        }
        final byte[] audioBytes;
        try {
            audioBytes = audio.getBytes();
        } catch (IOException ex) {
            return reactor.core.publisher.Mono
                    .error(new IllegalArgumentException("Could not read the voice recording.", ex));
        }
        return reactor.core.publisher.Mono.fromCallable(() -> transcribe(audioBytes))
                .subscribeOn(Schedulers.boundedElastic())
                .flatMap(transcript -> {
                    if (transcript.isBlank())
                        return reactor.core.publisher.Mono
                                .error(new IllegalArgumentException("No speech was recognized."));
                    return reactor.core.publisher.Mono.just(Map.<String, Object>of("transcript", transcript));
                });
    }

    public reactor.core.publisher.Mono<Map<String, Object>> chatText(String text,
            Map<String, String> apiKeyOverrides) {
        if (text == null || text.isBlank())
            return reactor.core.publisher.Mono.error(new IllegalArgumentException("Enter a message for Jay."));
        if (text.length() > 8000)
            return reactor.core.publisher.Mono.error(new IllegalArgumentException("Jay messages must be under 8000 characters."));
        return respond(text.trim(), apiKeyOverrides);
    }

private static Path resolveModelsDir() {
    String envDir = System.getenv("JVMAI_VOICE_MODELS_DIR");
    if (envDir != null && !envDir.isBlank()) {
        Path p = Path.of(envDir);
        if (Files.exists(p)) return p;
    }

    String localAppData = System.getenv("LOCALAPPDATA");
    if (localAppData != null && !localAppData.isBlank()) {
        Path appDataModels = Path.of(localAppData, "OpenTron", "voice-models");
        if (Files.exists(appDataModels)) return appDataModels;
    }

    // Check next to the running JAR / backend binary (e.g. Tauri bundled resources)
    try {
        Path codeSource = Path.of(VoiceService.class.getProtectionDomain().getCodeSource().getLocation().toURI());
        Path baseDir = Files.isDirectory(codeSource) ? codeSource : codeSource.getParent();
        if (baseDir != null) {
            for (Path candidate : List.of(
                    baseDir.resolve("voice-models"),
                    baseDir.resolve("resources").resolve("voice-models"),
                    baseDir.getParent() != null ? baseDir.getParent().resolve("resources").resolve("voice-models") : baseDir
            )) {
                if (Files.exists(candidate)) return candidate;
            }
        }
    } catch (Exception ignored) {
    }

    Path workingDirModels = Path.of("voice-models").toAbsolutePath().normalize();
    if (Files.exists(workingDirModels)) return workingDirModels;

    return Path.of("C:\\Users\\ciorica\\Documents\\JVMAI\\jarvis-voice-demo\\models");
}

    private reactor.core.publisher.Mono<Map<String, Object>> respond(String text,
            Map<String, String> apiKeyOverrides) {
        String currentDateTime = ZonedDateTime.now()
                .format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm z"));
        String userPrompt = text;
        List<Map<String, String>> messages = List.of(
                Map.of("role", "system", "content", JAY_SYSTEM_PROMPT
                        + "\n\nCurrent server date/time: " + currentDateTime
                        + "\nUse this timestamp when answering questions about the current date or time."),
                Map.of("role", "user", "content", userPrompt));
        return cloudModelService.callCloudModel(MODEL, messages, apiKeyOverrides)
                .flatMap(result -> {
                    String answer = extractAnswerText(result);
                    if (answer.isBlank())
                        return reactor.core.publisher.Mono
                                .error(new IllegalStateException("Claude returned an empty answer."));
                    return reactor.core.publisher.Mono.fromCallable(() -> {
                        byte[] wav = isAvailable() ? synthesizeWav(answer) : new byte[0];
                        Map<String, Object> response = new LinkedHashMap<>();
                        response.put("transcript", text);
                        response.put("response", answer);
                        response.put("model", MODEL);
                        response.put("audio_base64", Base64.getEncoder().encodeToString(wav));
                        response.put("audio_format", "audio/wav");
                        response.put("status", "completed");
                        return response;
                    }).subscribeOn(Schedulers.boundedElastic());
                });
    }

    private String transcribe(byte[] uploadedAudio) throws Exception {
        ModelBundle bundle = loadModels();
        if (!isPcmWav(uploadedAudio)) {
            throw new IllegalArgumentException("Upload must be PCM WAV audio.");
        }
        WavPcm pcm = readWav(uploadedAudio);
        if (pcm.samples() == null || pcm.samples().length < Math.max(400, pcm.sampleRate() / 10)) {
            return "";
        }
        synchronized (bundle.recognizer) {
            OfflineStream stream = bundle.recognizer.createStream();
            try {
                stream.acceptWaveform(pcm.samples(), pcm.sampleRate());
                bundle.recognizer.decode(stream);
                String text = bundle.recognizer.getResult(stream).getText().trim();
                text = NON_SPEECH_TAGS.matcher(text).replaceAll(" ").trim();
                if (text.isBlank() || HALLUCINATIONS.matcher(text).matches()) {
                    return "";
                }
                return text;
            } finally {
                stream.release();
            }
        }
    }

    private WavPcm readWav(byte[] audio) {
        if (audio == null || audio.length <= 44) {
            return new WavPcm(new float[0], 16000);
        }
        ByteBuffer buffer = ByteBuffer.wrap(audio).order(ByteOrder.LITTLE_ENDIAN);
        int audioFormat = Short.toUnsignedInt(buffer.getShort(20)); // 1 = PCM int, 3 = IEEE float
        int channels = Short.toUnsignedInt(buffer.getShort(22));
        int sampleRate = buffer.getInt(24);
        int bits = Short.toUnsignedInt(buffer.getShort(34));

        boolean isPcm16 = (audioFormat == 1 && bits == 16);
        boolean isFloat32 = (audioFormat == 3 && bits == 32);
        if (channels < 1 || sampleRate <= 0 || (!isPcm16 && !isFloat32)) {
            throw new IllegalArgumentException("Voice recording must be 16-bit PCM or 32-bit float WAV.");
        }

        // Locate the "data" chunk with RIFF 2-byte alignment padding
        int offset = 12;
        int dataOffset = -1;
        int dataLength = 0;
        while (offset + 8 <= audio.length) {
            int chunkId = buffer.getInt(offset);
            int chunkSize = buffer.getInt(offset + 4);
            if (chunkSize < 0) break;
            if (chunkId == 0x61746164) { // "data"
                dataOffset = offset + 8;
                dataLength = Math.min(chunkSize, audio.length - dataOffset);
                break;
            }
            int paddedSize = chunkSize + (chunkSize & 1);
            if (offset + 8 + paddedSize <= offset) break;
            offset += 8 + paddedSize;
        }
        if (dataOffset < 0 || dataLength <= 0) {
            return new WavPcm(new float[0], sampleRate);
        }

        int bytesPerSample = bits / 8;
        int frameBytes = channels * bytesPerSample;
        int frameCount = dataLength / frameBytes;
        float[] samples = new float[frameCount];

        for (int i = 0; i < frameCount; i++) {
            float mixed = 0.0f;
            for (int ch = 0; ch < channels; ch++) {
                int pos = dataOffset + i * frameBytes + ch * bytesPerSample;
                if (isPcm16) {
                    mixed += buffer.getShort(pos) / 32768.0f;
                } else {
                    mixed += buffer.getFloat(pos);
                }
            }
            samples[i] = mixed / channels;
        }

        samples = cleanSpeech(samples, sampleRate);
        return new WavPcm(samples, sampleRate);
    }

    private float[] cleanSpeech(float[] input, int sampleRate) {
        // Reject clips shorter than 250ms
        if (input == null || input.length < Math.max(400, sampleRate / 4)) {
            return new float[0];
        }

        // 1. High-pass filter (~100 Hz) to strip DC offset, fan hum, and desk rumble
        float rc = 1.0f / (2.0f * (float) Math.PI * 100.0f);
        float dt = 1.0f / sampleRate;
        float alpha = rc / (rc + dt);

        float[] filtered = new float[input.length];
        filtered[0] = input[0];
        float peak = Math.abs(filtered[0]);

        for (int i = 1; i < input.length; i++) {
            filtered[i] = alpha * (filtered[i - 1] + input[i] - input[i - 1]);
            float abs = Math.abs(filtered[i]);
            if (abs > peak) {
                peak = abs;
            }
        }

        // 2. Reject quiet room noise
        if (peak < 0.02f) {
            return new float[0];
        }

        // 3. Require sustained vocal energy across at least 8 x 20ms frames (rejects taps/clicks)
        int frameSize = Math.max(1, sampleRate / 50);
        int activeFrames = 0;
        float speechFrameThreshold = Math.max(0.010f, peak * 0.12f);

        for (int start = 0; start + frameSize <= filtered.length; start += frameSize) {
            double sumSq = 0.0;
            for (int j = start; j < start + frameSize; j++) {
                sumSq += filtered[j] * filtered[j];
            }
            float rms = (float) Math.sqrt(sumSq / frameSize);
            if (rms >= speechFrameThreshold) {
                activeFrames++;
            }
        }
        if (activeFrames < 8) {
            return new float[0];
        }

        // 4. Normalize smoothly WITHOUT zeroing out individual low-amplitude consonant samples
        float gain = 0.85f / peak;
        for (int i = 0; i < filtered.length; i++) {
            filtered[i] *= gain;
        }
        return filtered;
    }



    public byte[] synthesizeWav(String text) throws Exception {
        ModelBundle bundle = loadModels();
        GeneratedAudio generated = bundle.tts.generate(text, JARVIS_SPEAKER_ID, 1.0f);
        float[] samples = generated.getSamples();

        int dataSize = samples.length * 2;
        ByteBuffer wav = ByteBuffer.allocate(44 + dataSize).order(ByteOrder.LITTLE_ENDIAN);
        wav.put(new byte[] { 'R', 'I', 'F', 'F' }).putInt(36 + dataSize).put(new byte[] { 'W', 'A', 'V', 'E' });
        wav.put(new byte[] { 'f', 'm', 't', ' ' }).putInt(16).putShort((short) 1).putShort((short) 1);
        wav.putInt(generated.getSampleRate()).putInt(generated.getSampleRate() * 2).putShort((short) 2)
                .putShort((short) 16);
        wav.put(new byte[] { 'd', 'a', 't', 'a' }).putInt(dataSize);

        for (float sample : samples) {
            short pcm = (short) Math.max(-32768, Math.min(32767, sample * 32767.0f));
            wav.putShort(pcm);
        }
        return wav.array();
    }

    @SuppressWarnings("unchecked")
    public String extractAnswerText(Map<String, Object> result) {
        Object choicesObject = result.get("choices");
        if (!(choicesObject instanceof List<?> choices) || choices.isEmpty())
            return "";
        Object messageObject = ((Map<String, Object>) choices.get(0)).get("message");
        if (!(messageObject instanceof Map<?, ?> message))
            return "";
        Object content = message.get("content");
        return content == null ? "" : content.toString().trim();
    }

    private Path resolveEspeakDir() {
        Path direct = MODELS_DIR.resolve("espeak-ng-data");
        return Files.exists(direct) ? direct : MODELS_DIR.resolve("kokoro-en-v0_19/espeak-ng-data");
    }

    private ModelBundle loadModels() {
        ModelBundle existing = models.get();
        if (existing != null)
            return existing;
        synchronized (models) {
            existing = models.get();
            if (existing != null)
                return existing;
            try {
                Path whisper = MODELS_DIR.resolve("sherpa-onnx-whisper-base.en");
                Path encoder = whisper.resolve("base.en-encoder.int8.onnx");
                Path decoder = whisper.resolve("base.en-decoder.int8.onnx");
                Path whisperTokens = whisper.resolve("base.en-tokens.txt");

                Path ttsModel = MODELS_DIR.resolve("en_GB-jarvis-high.onnx");
                Path ttsTokens = MODELS_DIR.resolve("tokens.txt");
                Path espeak = resolveEspeakDir();

                OfflineWhisperModelConfig whisperConfig = OfflineWhisperModelConfig.builder()
                        .setEncoder(encoder.toString()).setDecoder(decoder.toString())
                        .setLanguage("en").setTask("transcribe").build();
                OfflineModelConfig offlineConfig = OfflineModelConfig.builder()
                        .setWhisper(whisperConfig).setTokens(whisperTokens.toString())
                        .setNumThreads(4).setProvider("cpu").build();
                OfflineRecognizer recognizer = new OfflineRecognizer(OfflineRecognizerConfig.builder()
                        .setOfflineModelConfig(offlineConfig).build());

                OfflineTtsVitsModelConfig vits = OfflineTtsVitsModelConfig.builder()
                        .setModel(ttsModel.toString())
                        .setTokens(ttsTokens.toString())
                        .setDataDir(espeak.toString())
                        .setLengthScale(1.0f)
                        .build();
                OfflineTtsModelConfig ttsConfig = OfflineTtsModelConfig.builder()
                        .setVits(vits).setNumThreads(4).setProvider("cpu").build();
                OfflineTts tts = new OfflineTts(OfflineTtsConfig.builder().setModel(ttsConfig).build());

                ModelBundle loaded = new ModelBundle(recognizer, tts);
                models.set(loaded);
                return loaded;
            } catch (Exception ex) {
                throw new IllegalStateException("Could not initialize backend voice models: " + ex.getMessage(), ex);
            }
        }
    }

    private boolean isPcmWav(byte[] audio) {
        return audio.length >= 44 && audio[0] == 'R' && audio[1] == 'I' && audio[2] == 'F' && audio[3] == 'F'
                && audio[8] == 'W' && audio[9] == 'A' && audio[10] == 'V' && audio[11] == 'E';
    }

    


    private record WavPcm(float[] samples, int sampleRate) {
    }

    private record ModelBundle(OfflineRecognizer recognizer, OfflineTts tts) {
    }
}
