package org.opentron.backend.services;

import java.util.Locale;
import java.util.Optional;

public record VoiceUiCommand(String action, String target) {
    public static Optional<VoiceUiCommand> detect(String text) {
        if (text == null || text.isBlank()) return Optional.empty();
        String value = text.toLowerCase(Locale.ROOT);
        if (matches(value, "return to hud", "show hud", "overview", "command center", "minimize window")) return focus("hud");
        if (matches(value, "show telemetry", "open telemetry", "system logs", "power usage", "metrics")) return focus("telemetry");
        if (matches(value, "show savings", "cost dashboard", "neural matrix", "model comparison")) return focus("savings");
        if (matches(value, "show agents", "open tron", "attestation", "trace debugger", "coordinator")) return focus("agents");
        if (matches(value, "show code", "open backend", "bring up chat", "editor", "backend code", "backend")) return focus("backend");
        return Optional.empty();
    }

    private static boolean matches(String text, String... phrases) {
        for (String phrase : phrases) if (text.contains(phrase)) return true;
        return false;
    }

    private static Optional<VoiceUiCommand> focus(String target) {
        return Optional.of(new VoiceUiCommand("FOCUS_WINDOW", target));
    }
}
