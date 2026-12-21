import { describe, expect, it } from 'vitest';
import { buildVisibleCoordinatorSnapshot, isCoordinatorStatusQuestion, isProjectImplementationRequest } from './voice-status';

describe('Jay coordinator status intent', () => {
  it('detects requests to inspect generated coordinator output', () => {
    expect(isCoordinatorStatusQuestion('Can you see what is generated in the Tron Coordinator?')).toBe(true);
    expect(isCoordinatorStatusQuestion('What is the backend agent doing?')).toBe(true);
    expect(isCoordinatorStatusQuestion('What is a Java record?')).toBe(false);
  });

  it('recognizes project implementation requests for coordinator routing', () => {
    expect(isProjectImplementationRequest('Start a project and implement it')).toBe(true);
    expect(isProjectImplementationRequest('Write a webpage and Docker build')).toBe(true);
    expect(isProjectImplementationRequest('Implement a Java rate limiter')).toBe(true);
    expect(isProjectImplementationRequest('Start a project and implement it')).toBe(true);
    expect(isProjectImplementationRequest('What is a Java record?')).toBe(false);
  });

  it('reads only visible assistant progress after the latest user request', () => {
    const snapshot = buildVisibleCoordinatorSnapshot([
      { role: 'assistant', content: 'Backend agent is thinking (Claude Sonnet).' },
      { role: 'user', content: 'Write a Java class.' },
      { role: 'assistant', content: 'Backend agent is thinking (Claude Sonnet).' },
      { role: 'assistant', content: 'Routing request to backend agent.' },
      { role: 'assistant', content: 'secret hidden coordinator output', hiddenFromChatUI: true },
      { role: 'assistant', content: 'old Jay reply', isJayMessage: true },
    ], 'What is the backend agent doing?', true, 'Backend agent thinking');

    expect(snapshot).toContain('Coordinator is active');
    expect(snapshot).toContain('Routing request to backend agent.');
    expect(snapshot).not.toContain('secret hidden');
    expect(snapshot).not.toContain('old Jay reply');
  });

  it('reports completed/idle when there is no active coordinator stream', () => {
    const snapshot = buildVisibleCoordinatorSnapshot([], 'Show coordinator status', false, '');
    expect(snapshot).toContain('No coordinator stream is currently active.');
  });
});
