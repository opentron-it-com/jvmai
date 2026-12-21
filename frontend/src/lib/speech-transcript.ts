const SILENCE_MARKER = /\[\s*(?:silence|inaudible|no speech(?: detected)?)\s*\]|\(\s*(?:silence|inaudible|no speech(?: detected)?)\s*\)/gi;
const ONLY_SILENCE = /^[\s\[\](){}.,!?;:'"-]*(?:silence|inaudible|no speech(?: detected)?)[\s\[\](){}.,!?;:'"-]*$/i;

export function cleanSpeechTranscript(text: string): string {
  if (!text || ONLY_SILENCE.test(text)) return '';
  return text.replace(SILENCE_MARKER, ' ').replace(/\s+/g, ' ').trim();
}
