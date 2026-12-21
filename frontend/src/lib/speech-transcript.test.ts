import { describe, expect, it } from 'vitest';
import { cleanSpeechTranscript } from './speech-transcript';

describe('cleanSpeechTranscript', () => {
  it('drops repeated bracketed silence placeholders', () => {
    expect(cleanSpeechTranscript('[ Silence ] [ Silence ]')).toBe('');
  });

  it('drops standalone silence labels', () => {
    expect(cleanSpeechTranscript('silence')).toBe('');
    expect(cleanSpeechTranscript('(inaudible)')).toBe('');
  });

  it('removes a silence marker without discarding recognized words', () => {
    expect(cleanSpeechTranscript('[ Silence ] turn on the lights')).toBe('turn on the lights');
  });

  it('preserves normal recognized speech', () => {
    expect(cleanSpeechTranscript('  What is the weather today?  ')).toBe('What is the weather today?');
  });
});
