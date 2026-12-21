import { apiFetch } from './api';

export function subscribeCoordinatorNarration(
  sessionId: string,
  onSubtitle?: (text: string) => void
): () => void {
  const controller = new AbortController();
  const audioQueue: string[] = [];
  let isPlaying = false;

  const playNext = () => {
    if (controller.signal.aborted || isPlaying || audioQueue.length === 0) return;
    const base64 = audioQueue.shift()!;
    isPlaying = true;

    const audio = new Audio(`data:audio/wav;base64,${base64}`);
    const finish = () => {
      isPlaying = false;
      playNext();
    };
    audio.onended = finish;
    audio.onerror = finish;
    void audio.play().catch(finish);
  };

  void (async () => {
    try {
      const res = await apiFetch(`/v1/voice/narration/${encodeURIComponent(sessionId)}`, {
        signal: controller.signal,
      });
      if (!res.ok || !res.body) return;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!controller.signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          const dataLine = block.split('\n').find((line) => line.startsWith('data:'));
          if (!dataLine) continue;
          const frame = JSON.parse(dataLine.slice(5).trim()) as {
            stage?: string;
            response?: string;
            audio_base64?: string;
            terminal?: boolean;
          };
          if (frame.stage === 'PING') continue;
          if (frame.response) onSubtitle?.(frame.response);
          if (frame.audio_base64) {
            audioQueue.push(frame.audio_base64);
            playNext();
          }
          if (frame.terminal) {
            controller.abort();
            return;
          }
        }
      }
    } catch {
      // Ignore AbortError on cleanup
    }
  })();

  return () => controller.abort();
}
