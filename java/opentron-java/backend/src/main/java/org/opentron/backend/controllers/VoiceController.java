package org.opentron.backend.controllers;

import jakarta.servlet.http.HttpServletRequest;
import org.opentron.backend.dto.VoiceTextRequest;
import org.opentron.backend.services.VoiceService;
import org.opentron.backend.services.CoordinatorNarrationService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import reactor.core.publisher.Mono;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/v1/voice")
public class VoiceController {
    private final VoiceService voiceService;
    private final CoordinatorNarrationService coordinatorNarrationService;  

    public VoiceController(VoiceService voiceService, CoordinatorNarrationService coordinatorNarrationService) {
        this.voiceService = voiceService;
        this.coordinatorNarrationService = coordinatorNarrationService;
    }

    @PostMapping(value = "/chat", consumes = MediaType.MULTIPART_FORM_DATA_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<ResponseEntity<Map<String, Object>>> chat(
            HttpServletRequest request,
            @RequestPart("audio") MultipartFile audio) {
        return voiceService.transcribeAudio(audio)
                .map(result -> ResponseEntity.ok(result))
                .onErrorResume(error -> {
                    HttpStatus status = error instanceof IllegalArgumentException ? HttpStatus.BAD_REQUEST : HttpStatus.BAD_GATEWAY;
                    Map<String, Object> body = new HashMap<>();
                    body.put("status", "error");
                    body.put("error", error.getMessage() == null ? "Voice request failed." : error.getMessage());
                    return Mono.just(ResponseEntity.status(status).body(body));
                });
    }

    @PostMapping(value = "/text", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<ResponseEntity<Map<String, Object>>> chatText(
            HttpServletRequest request,
            @RequestBody VoiceTextRequest body) {
        Map<String, String> keyOverrides = extractApiKeys(request.getHeader("X-API-Keys"));
        String text = body == null ? null : body.text();
        return voiceService.chatText(text, keyOverrides)
                .map(ResponseEntity::ok)
                .onErrorResume(error -> {
                    HttpStatus status = error instanceof IllegalArgumentException ? HttpStatus.BAD_REQUEST : HttpStatus.BAD_GATEWAY;
                    Map<String, Object> response = new HashMap<>();
                    response.put("status", "error");
                    response.put("error", error.getMessage() == null ? "Jay request failed." : error.getMessage());
                    return Mono.just(ResponseEntity.status(status).body(response));
                });
    }

    @GetMapping(value = "/narration/{sessionId}", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public reactor.core.publisher.Flux<org.springframework.http.codec.ServerSentEvent<Map<String, Object>>> streamNarration(
            HttpServletRequest request,
            @org.springframework.web.bind.annotation.PathVariable String sessionId) {
        Map<String, String> keyOverrides = extractApiKeys(request.getHeader("X-API-Keys"));
        return coordinatorNarrationService.subscribe(sessionId, keyOverrides)
                .map(payload -> org.springframework.http.codec.ServerSentEvent.<Map<String, Object>>builder()
                        .event(String.valueOf(payload.getOrDefault("stage", "STEP")))
                        .data(payload)
                        .build());
    }


    @GetMapping(value = "/health", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, Object>> health() {
        boolean available = voiceService.isAvailable();
        return ResponseEntity.ok(Map.of(
                "available", available,
                "backend", "sherpa-onnx-whisper",
                "voice", "Piper J.A.R.V.I.S. (en_GB-jarvis-high)",
                "model", VoiceService.MODEL));
    }

    private Map<String, String> extractApiKeys(String header) {
        if (header == null || header.isBlank()) return Map.of();
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().readValue(header,
                    new com.fasterxml.jackson.core.type.TypeReference<Map<String, String>>() {});
        } catch (Exception ignored) {
            return Map.of();
        }
    }
}
