package org.opentron.backend.services;

import org.junit.jupiter.api.Test;
import org.opentron.backend.util.CloudModelService;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.core.io.ClassPathResource;
import reactor.core.publisher.Mono;
import java.nio.file.Files;
import java.util.List;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;

class VoiceServiceTest {
    @Test
    void voiceChatPinsHaikuAndUsesJaySystemPrompt() {
        CloudModelService cloud = mock(CloudModelService.class);
        VoiceService service = new VoiceService(cloud);
        assertEquals("claude-haiku-5-5", VoiceService.MODEL);
        assertTrue(VoiceService.JAY_SYSTEM_PROMPT.contains("You are Jay"));
        assertTrue(VoiceService.JAY_SYSTEM_PROMPT.contains("Plain spoken prose only"));
        assertTrue(service.isAvailable());
    }

    @Test
    void voiceEndpointTranscribesAudioWithoutCallingHaiku() throws Exception {
        CloudModelService cloud = mock(CloudModelService.class);
        VoiceService service = new VoiceService(cloud);
        byte[] input = Files.readAllBytes(new ClassPathResource("voice/voice-smoke.wav").getFile().toPath());
        Map<String, Object> response = service.transcribeAudio(
                new MockMultipartFile("audio", "voice.wav", "audio/wav", input)).block();

        assertTrue(((String) response.get("transcript")).length() > 10);
        verifyNoInteractions(cloud);
    }

    @Test
    void ordinaryStatusWordWithoutCoordinatorTargetIsNotTreatedAsCoordinatorStatus() {
        CloudModelService cloud = mock(CloudModelService.class);
        when(cloud.callCloudModel(eq(VoiceService.MODEL), any(), any()))
                .thenReturn(Mono.just(Map.of("choices", List.of(Map.of("message", Map.of("role", "assistant", "content", "Here is the weather status."))))));
        VoiceService service = new VoiceService(cloud);
        service.chatText("What is my delivery status?", Map.of()).block();
        verify(cloud).callCloudModel(eq(VoiceService.MODEL), argThat(messages ->
                messages.get(1).get("content").equals("What is my delivery status?")), any());
    }

    @Test
    void coordinatorStatusIsPassedToJayOnlyWhenTheCallerSuppliesIt() {
        CloudModelService cloud = mock(CloudModelService.class);
        when(cloud.callCloudModel(eq(VoiceService.MODEL), any(), any()))
                .thenReturn(Mono.just(Map.of("choices", List.of(Map.of("message", Map.of("role", "assistant", "content", "The backend agent is routing your request."))))));

        VoiceService service = new VoiceService(cloud);
        var response = service.chatText("What is the backend agent doing?\\n\\nVisible Tron Coordinator status snapshot: backend: running, Routing request to Claude", Map.of()).block();

        assertEquals("The backend agent is routing your request.", response.get("response"));
        verify(cloud).callCloudModel(eq(VoiceService.MODEL), argThat(messages ->
                messages.get(1).get("content").contains("Visible Tron Coordinator status snapshot: backend: running")), any());
    }

    @Test
    void ordinaryJayQuestionIsPassedWithoutCoordinatorStatus() {
        CloudModelService cloud = mock(CloudModelService.class);
        when(cloud.callCloudModel(eq(VoiceService.MODEL), any(), any()))
                .thenReturn(Mono.just(Map.of("choices", List.of(Map.of("message", Map.of("role", "assistant", "content", "Hello there."))))));

        VoiceService service = new VoiceService(cloud);
        service.chatText("What is a Java record?", Map.of()).block();

        verify(cloud).callCloudModel(eq(VoiceService.MODEL), argThat(messages ->
                messages.get(1).get("content").equals("What is a Java record?")), any());
    }

    @Test
    void kokoroUsesDemoBritishMaleSpeakerId() throws Exception {
        var field = VoiceService.class.getDeclaredField("JARVIS_SPEAKER_ID");
        field.setAccessible(true);
        assertEquals(0, field.getInt(null));
    }

    @Test
    void voiceRejectsAnEmptyRecording() {
        VoiceService service = new VoiceService(mock(CloudModelService.class));
        var error = assertThrows(IllegalArgumentException.class,
                () -> service.transcribeAudio(new MockMultipartFile("audio", new byte[0])).block());
        assertTrue(error.getMessage().contains("non-empty voice recording"));
    }
}
