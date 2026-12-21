package org.opentron.backend.services;

import org.opentron.backend.util.CloudModelService;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.publisher.Sinks;
import reactor.core.scheduler.Schedulers;

import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class CoordinatorNarrationService {

    public record NarrationMilestone(String sessionId, String stage, String rawSummary, boolean terminal) {}

    private final VoiceService voiceService;
    private final CloudModelService cloudModelService;
    private final Map<String, Sinks.Many<NarrationMilestone>> sinks = new ConcurrentHashMap<>();
    private final Map<String, Map<String, String>> sessionKeys = new ConcurrentHashMap<>();
    private final AtomicReference<String> latestSessionId = new AtomicReference<>();

    public CoordinatorNarrationService(VoiceService voiceService, CloudModelService cloudModelService) {
        this.voiceService = voiceService;
        this.cloudModelService = cloudModelService;
    }

    /** Subscribed to by GET /v1/voice/narration/{sessionId} */
        public Flux<Map<String, Object>> subscribe(String sessionId, Map<String, String> apiKeyOverrides) {
        latestSessionId.set(sessionId);
        if (apiKeyOverrides != null && !apiKeyOverrides.isEmpty()) {
            sessionKeys.put(sessionId, Map.copyOf(apiKeyOverrides));
        }
        Sinks.Many<NarrationMilestone> sink = sinks.computeIfAbsent(
                sessionId, id -> Sinks.many().multicast().onBackpressureBuffer());

        Flux<Map<String, Object>> narrationFlux = sink.asFlux()
                .concatMap(this::renderVoiceStep);

        // Prevent HTTP/browser SSE idle timeouts during long 1-2 minute LLM calls
        Flux<Map<String, Object>> keepAlive = Flux.interval(Duration.ofSeconds(15))
                .map(tick -> Map.<String, Object>of("stage", "PING", "terminal", false))
                .takeUntilOther(narrationFlux.ignoreElements());

        return Flux.merge(narrationFlux, keepAlive)
                .doFinally(signal -> {
                    sinks.remove(sessionId);
                    sessionKeys.remove(sessionId);
                    latestSessionId.compareAndSet(sessionId, null);
                });
    }


    /** Non-blocking emit called from MultiAgentCoordinator */
    public void emit(String stage, String rawSummary, boolean terminal) {
        String sessionId = latestSessionId.get();
        if (sessionId == null) return;
        Sinks.Many<NarrationMilestone> sink = sinks.get(sessionId);
        if (sink == null) return;

        sink.tryEmitNext(new NarrationMilestone(sessionId, stage, rawSummary, terminal));
        if (terminal) {
            sink.tryEmitComplete();
        }
    }

    private Mono<Map<String, Object>> renderVoiceStep(NarrationMilestone milestone) {
        Map<String, String> keys = sessionKeys.getOrDefault(milestone.sessionId(), Map.of());

        String instruction = """
                You are Jay, a calm, witty British AI assistant inside J V M A I.
                Summarize this live Tron Coordinator step into ONE short, natural spoken sentence (maximum 18 words).
                Plain spoken prose only: no markdown, no symbols, spell out acronyms like Q A or J V M A I, and never start with Certainly or Sure.
                Step: %s
                """.formatted(milestone.rawSummary());

        List<Map<String, String>> messages = List.of(
                Map.of("role", "system", "content", VoiceService.JAY_SYSTEM_PROMPT),
                Map.of("role", "user", "content", instruction)
        );

        return cloudModelService.callCloudModel(VoiceService.MODEL, messages, keys)
                .timeout(Duration.ofSeconds(6))
                .map(voiceService::extractAnswerText)
                .filter(text -> !text.isBlank())
                .onErrorReturn(milestone.rawSummary())
                .flatMap(spoken -> Mono.fromCallable(() -> {
                    byte[] wav = voiceService.isAvailable() ? voiceService.synthesizeWav(spoken) : new byte[0];
                    Map<String, Object> frame = new LinkedHashMap<>();
                    frame.put("stage", milestone.stage());
                    frame.put("response", spoken);
                    frame.put("audio_base64", Base64.getEncoder().encodeToString(wav));
                    frame.put("audio_format", "audio/wav");
                    frame.put("terminal", milestone.terminal());
                    return frame;
                }).subscribeOn(Schedulers.boundedElastic()));
    }
}
