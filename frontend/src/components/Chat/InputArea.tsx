import { useState, useRef, useCallback, useEffect } from 'react';
import { Send, Square, Paperclip, Search, Bot, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAppStore, generateId } from '../../lib/store';
import { streamChat, streamResearch, chatCompletionSimple } from '../../lib/sse';
import { apiFetch, fetchSavings, getBase, coordinateAgents, detectDomains, getAgentStatuses, searchInternet, sendVoiceTextTurn, voiceAudioBlob, type VoiceChatResult, type VoiceTranscriptResult } from '../../lib/api';
import { parseCoordinatorResponse } from '../../lib/coordinator-helpers';
import { listConnectors, getSyncStatus } from '../../lib/connectors-api';
import { AvatarOrb } from './AvatarOrb';
import { useSpeech } from '../../hooks/useSpeech';
import { getChatAvatarState } from './ChatVoiceIntegration';
import { buildVisibleCoordinatorSnapshot, isCoordinatorStatusQuestion, isProjectImplementationRequest } from '../../lib/voice-status';
import { subscribeCoordinatorNarration } from '../../lib/narration';


import type {
  ChatMessage,
  MessageTelemetry,
  ResearchSearchTrace,
  ResearchSource,
  TokenUsage,
  ToolCallInfo,
} from '../../types';

async function playVoiceAudio(blob: Blob): Promise<void> {
  const url = URL.createObjectURL(blob);
  try {
    const audio = new Audio(url);
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error('Could not play Jay’s voice reply.'));
      void audio.play().catch(reject);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function useResearchCorpusSync(enabled: boolean): {
  syncing: boolean;
  itemsSynced: number;
} {
  const [state, setState] = useState({ syncing: false, itemsSynced: 0 });

  useEffect(() => {
    if (!enabled) {
      setState({ syncing: false, itemsSynced: 0 });
      return;
    }
    let cancelled = false;

    const poll = async () => {
      try {
        const list = await listConnectors();
        const connected = list.filter((c) => c.connected);
        if (connected.length === 0) {
          if (!cancelled) setState({ syncing: false, itemsSynced: 0 });
          return;
        }
        const results = await Promise.all(
          connected.map(async (c) => {
            try {
              return await getSyncStatus(c.connector_id);
            } catch {
              return null;
            }
          }),
        );
        let syncing = false;
        let itemsSynced = 0;
        for (const r of results) {
          if (!r) continue;
          if (r.state === 'syncing') syncing = true;
          itemsSynced += r.items_synced ?? 0;
        }
        if (!cancelled) setState({ syncing, itemsSynced });
      } catch {
        // Network blip - leave previous state intact.
      }
    };

    poll();
    const interval = setInterval(poll, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [enabled]);

  return state;
}

export function InputArea() {
  const [input, setInput] = useState('');
  const [useTronMode, setUseTronMode] = useState(false);
  // When Tron Mode is off and a message looks like it spans multiple
  // specialist domains, sendMessage() pauses and populates this instead of
  // sending immediately, so we can offer a one-click "run this through Tron"
  // suggestion rather than silently answering with a single generalist
  // model. Detection is a cheap, no-LLM-call preview (see lib/api.ts
  // detectDomains) - it never blocks or replaces the actual send.
  const [domainSuggestion, setDomainSuggestion] = useState<{
    content: string;
    domains: string[];
    agentCount: number;
  } | null>(null);
  // Set right before re-invoking sendMessage() from "send as regular chat"
  // so the same message isn't re-flagged in a loop.
  const skipDomainCheckRef = useRef(false);
  const accumulatedContentRef = useRef('');
  const voiceReplyRef = useRef(false);
  const speechSubmitRef = useRef<((turn: VoiceTranscriptResult) => void) | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const agentSectionsRef = useRef<Record<string, string>>({});
  const agentMessageIdsRef = useRef<Record<string, string>>({})
  const agentModelsRef = useRef<Record<string, string>>({})
  // Short human-readable progress lines per agent (routing/model-resolved/
  // querying/response-received), populated live from 'agent_step' SSE events.
  const agentStepsRef = useRef<Record<string, string[]>>({})
  // Running sum of cost_usd across every agent_done this run (specialists +
  // synthesis), for the "Coordination complete" telemetry footer.
  const totalCostRef = useRef(0)


  const activeId = useAppStore((s) => s.activeId);
  const selectedModel = useAppStore((s) => s.selectedModel);
  const streamState = useAppStore((s) => s.streamState);
  const messages = useAppStore((s) => s.messages);
  const maxTokens = useAppStore((s) => s.settings.maxTokens);
  const temperature = useAppStore((s) => s.settings.temperature);
  const createConversation = useAppStore((s) => s.createConversation);
  const addMessage = useAppStore((s) => s.addMessage);
  const updateLastAssistant = useAppStore((s) => s.updateLastAssistant);
  const setStreamState = useAppStore((s) => s.setStreamState);
  const resetStream = useAppStore((s) => s.resetStream);
  const modelLoading = useAppStore((s) => s.modelLoading);
  const deepResearch = useAppStore((s) => s.deepResearch);
  const setDeepResearch = useAppStore((s) => s.setDeepResearch);
  const talkWithJ = useAppStore((s) => s.talkWithJ);
  const setTalkWithJ = useAppStore((s) => s.setTalkWithJ);
  const corpusSync = useResearchCorpusSync(deepResearch);
  const speechEnabled = useAppStore((s) => s.settings.speechEnabled);
  const { state: speechState, error: speechError, available: speechAvailable, startHandsFree, stopHandsFree } = useSpeech();

  const prevModelRef = useRef(selectedModel);
  useEffect(() => {
    if (prevModelRef.current !== selectedModel && streamState.isStreaming) {
      abortRef.current?.abort();
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      resetStream();
      abortRef.current = null;
    }
    prevModelRef.current = selectedModel;
  }, [selectedModel, streamState.isStreaming, resetStream]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 200) + 'px';
  }, [input]);

  useEffect(() => {
    if (speechError) toast.error(speechError, { duration: 8000 });
  }, [speechError]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    resetStream();
  }, [resetStream]);

  const sendMessage = useCallback(async (voiceTurn?: VoiceTranscriptResult) => {
    const content = (voiceTurn?.transcript ?? input).trim();
    if (voiceTurn && !talkWithJ) return;
    if (!content) return;
    const isAgentStatusRequest = isCoordinatorStatusQuestion(content);
    const isVoiceTurn = voiceTurn !== undefined;
    const routeJayRequestToCoordinator = talkWithJ && isProjectImplementationRequest(content);
    const coordinatorRequest = (!talkWithJ && useTronMode) || routeJayRequestToCoordinator;
    if (talkWithJ && isAgentStatusRequest) {
      if (isVoiceTurn) stopHandsFree();
      const state = useAppStore.getState();
      const statusSnapshot = buildVisibleCoordinatorSnapshot(
        state.messages,
        content,
        state.streamState.isStreaming,
        state.streamState.phase,
      );
      const statusPrompt = `${content}\n\nUse only this snapshot read from the visible Tron Coordinator window. Report the requested agent or summarize all shown agents. Do not infer activity that is not shown.\n${statusSnapshot}`;
      try {
        const reply = await sendVoiceTextTurn(statusPrompt);
        if (isVoiceTurn) {
          await playVoiceAudio(voiceAudioBlob(reply));
        } else if (activeId) {
          addMessage(activeId, {
            id: generateId(), role: 'assistant', content: reply.response,
            timestamp: Date.now(), isJayMessage: true, hiddenFromChatUI: true,
          });
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Jay could not read the current coordinator status.');
      } finally {
        if (isVoiceTurn && talkWithJ && speechEnabled && speechAvailable) void startHandsFree((turn) => speechSubmitRef.current?.(turn));
      }
      return;
    }
    if (streamState.isStreaming && !isVoiceTurn) return;
    if (streamState.isStreaming && isVoiceTurn && !isAgentStatusRequest) return;
    const statusVoiceInterrupt = false;
    const requestModel = talkWithJ && !routeJayRequestToCoordinator ? 'claude-haiku-5-5' : selectedModel;
    voiceReplyRef.current = talkWithJ && !routeJayRequestToCoordinator;
    if (!coordinatorRequest && !talkWithJ && !selectedModel) {
      toast.error('Pick a model first (?K)');
      return;
    }

    if (!isVoiceTurn && !coordinatorRequest && !talkWithJ && !isAgentStatusRequest && !skipDomainCheckRef.current) {
      try {
        const preview = await detectDomains(content);
        if (preview.multi_domain) {
          setDomainSuggestion({ content, domains: preview.domains, agentCount: preview.agent_count });
          return;
        }
      } catch {
        // Best-effort nudge only - never block sending because the preview call failed.
      }
    }
    skipDomainCheckRef.current = false;

    setInput('');

    let convId = activeId;
    if (!convId) {
      convId = createConversation(coordinatorRequest ? 'Tron' : talkWithJ ? 'claude-haiku-5-5' : selectedModel);
    }

    const priorMessages = useAppStore.getState().messages.filter(
      (message) => !message.isJayMessage && !message.hiddenFromChatUI,
    );
    const contextHistory = priorMessages
      .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content}`)
      .join('\n\n');

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content,
      timestamp: Date.now(),
      isJayMessage: talkWithJ && !routeJayRequestToCoordinator || undefined,
    };
    if (!statusVoiceInterrupt) addMessage(convId, userMsg);

    const assistantMsg: ChatMessage = {
      id: generateId(),
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      isResearch: !coordinatorRequest && (deepResearch || undefined),
      isJayMessage: talkWithJ && !routeJayRequestToCoordinator || undefined,
      hiddenFromChatUI: statusVoiceInterrupt || undefined,
    };
    if (!statusVoiceInterrupt) addMessage(convId, assistantMsg);

    const startTime = Date.now();
    if (statusVoiceInterrupt) {
      try {
        setStreamState({ phase: 'Jay is checking live agent status...' });
        const statusTurn = await sendVoiceTextTurn(content);
        const statusMessage: ChatMessage = {
          id: generateId(), role: 'assistant', content: statusTurn.response,
          timestamp: Date.now(), isJayMessage: true, hiddenFromChatUI: true,
        };
        addMessage(convId, statusMessage);
        const audioUrl = URL.createObjectURL(voiceAudioBlob(statusTurn));
        const player = new Audio(audioUrl);
        player.onended = () => {
          URL.revokeObjectURL(audioUrl);
          if (talkWithJ && speechEnabled && speechAvailable) void startHandsFree((turn) => speechSubmitRef.current?.(turn));
        };
        await player.play();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Jay could not retrieve the agent status.');
        if (talkWithJ && speechEnabled && speechAvailable) void startHandsFree((turn) => speechSubmitRef.current?.(turn));
      }
      return;
    }
    const timer = setInterval(() => {
      setStreamState({ elapsedMs: Date.now() - startTime });
    }, 100);
    timerRef.current = timer;

    const controller = new AbortController();
    abortRef.current = controller;

    let accumulatedContent = '';
    let usage: TokenUsage | undefined;
    let ttftMs: number | undefined;
    let talkResult: VoiceChatResult | undefined;

    try {
      if (isAgentStatusRequest && !talkWithJ) {
        setStreamState({ isStreaming: true, phase: 'Checking agent status...', elapsedMs: 0, activeToolCalls: [], content: '' });
        const statusPayload = await getAgentStatuses();
        const agents = statusPayload?.agents ?? statusPayload;
        const statusText = Object.entries(agents || {}).map(([name, value]) => {
          const details = typeof value === 'object' && value !== null ? value as Record<string, unknown> : { status: value };
          const state = details.status ?? details.state ?? details.current_activity ?? 'unknown';
          return `- ${name}: ${String(state)}`;
        }).join('\n');
        const statusContext = statusText ? `Current agent status:\n${statusText}` : 'The agent status endpoint returned no agent entries.';
        if (statusVoiceInterrupt) {
          setStreamState({ isStreaming: true, phase: 'Jay is checking live agent status...', elapsedMs: 0, activeToolCalls: [], content: '' });
          talkResult = await sendVoiceTextTurn(`${content}\n\nLive agent status snapshot from the coordinator:\n${statusContext}`);
          accumulatedContent = talkResult.response;
          const statusMessage: ChatMessage = {
            id: generateId(), role: 'assistant', content: accumulatedContent,
            timestamp: Date.now(), isJayMessage: true, hiddenFromChatUI: true,
          };
          addMessage(convId, statusMessage);
          setStreamState({ content: accumulatedContent, phase: '' });
        } else {
          accumulatedContent = statusContext;
          updateLastAssistant(convId, accumulatedContent);
        }
      } else if (talkWithJ && !routeJayRequestToCoordinator) {
        setStreamState({ isStreaming: true, phase: 'Jay is thinking...', elapsedMs: 0, activeToolCalls: [], content: '' });
        talkResult = await sendVoiceTextTurn(content);
        accumulatedContent = talkResult.response;
        usage = undefined;
        setStreamState({ content: accumulatedContent, phase: '' });
        updateLastAssistant(convId, accumulatedContent);
      } else if (coordinatorRequest) {
        let stopNarration: (() => void) | undefined;
        if (talkWithJ) {
          const narrationSessionId = crypto.randomUUID();
          stopNarration = subscribeCoordinatorNarration(
            narrationSessionId,
            (spokenText) => {
              setStreamState((prev) => ({
                ...prev,
                isStreaming: true,
                phase: `Jay: ${spokenText}`,
              }));
            }
          );
        }

        // === TRON COORDINATOR MODE ===
        setStreamState({
          isStreaming: true,
          phase: 'Coordinating with specialists...',
          elapsedMs: 0,
          activeToolCalls: [],
          content: '',
        });

        useAppStore.getState().addLogEntry({
          timestamp: Date.now(),
          level: 'info',
          category: 'chat',
          message: `Tron: "${content.slice(0, 80)}${content.length > 80 ? '...' : ''}"`,
        });

        try {
          ttftMs = Date.now() - startTime;
          accumulatedContent = '';
          accumulatedContentRef.current = '';
          agentSectionsRef.current = {};
          agentMessageIdsRef.current = {};
          agentStepsRef.current = {};
          totalCostRef.current = 0;

          // Renders (or updates) an agent's "thinking" placeholder message from
          // its current model + accumulated step trace. Shared by agent_start,
          // agent_model_resolved and agent_step so all three stay consistent.
          const renderThinkingPlaceholder = (agent: string, agentName: string, model: string) => {
            const steps = agentStepsRef.current[agent] || [];
            const stepsBlock = steps.length ? '\n\n' + steps.map((s) => `  ${s}`).join('\n') : '';
            const placeholderText = `🤔 ${agentName} agent is thinking${model ? ' (' + model + ')' : ''}...${stepsBlock}`;
            const existingId = agentMessageIdsRef.current[agent];
            if (existingId) {
              useAppStore.getState().updateMessage(convId, existingId, placeholderText);
            } else {
              const agentMsg: ChatMessage = {
                id: generateId(),
                role: 'assistant',
                content: placeholderText,
                timestamp: Date.now(),
              };
              addMessage(convId, agentMsg);
              agentMessageIdsRef.current[agent] = agentMsg.id;
            }
          };

          const coordinatorResponse = await coordinateAgents(content, contextHistory, (event) => {
            if (event.type === 'status') {
              setStreamState({ phase: event.message || 'Coordinating...', agent: undefined, model: undefined });
            } else if (event.type === 'agent_start') {
              const agent = event.agent || 'specialist';
              // This model is only ever this agent's static per-domain default -
              // ConditionalRouter hasn't run yet at agent_start time, so the real
              // model isn't known until 'agent_model_resolved' arrives shortly
              // after. Keep it as a provisional label only.
              const model = (event as any).selected_model || (event as any).model || agentModelsRef.current[agent] || '';
              agentModelsRef.current[agent] = model || agentModelsRef.current[agent];

              const agentName = agent.charAt(0).toUpperCase() + agent.slice(1);
              agentSectionsRef.current[agent] = '';
              agentStepsRef.current[agent] = [];

              renderThinkingPlaceholder(agent, agentName, model);

              setStreamState({ phase: `🤔 ${agentName}${model ? ' - ' + model : ''} thinking...`, agent, model });
            } else if (event.type === 'agent_model_resolved') {
              // The real, routed model is now known - this supersedes whatever
              // provisional default agent_start reported.
              const agent = event.agent || 'specialist';
              const model = (event as any).selected_model || (event as any).model || '';
              if (!model) return;
              agentModelsRef.current[agent] = model;
              const agentName = agent.charAt(0).toUpperCase() + agent.slice(1);
              renderThinkingPlaceholder(agent, agentName, model);
              setStreamState({ phase: `🤔 ${agentName} - ${model} thinking...`, agent, model });
            } else if (event.type === 'agent_step') {
               const agent = event.agent || 'specialist';
              const message = (event as any).message || '';
              if (!message) return;
              const steps = agentStepsRef.current[agent] || [];
              agentStepsRef.current[agent] = [...steps, message];
              const agentName = agent.charAt(0).toUpperCase() + agent.slice(1);
              const model = agentModelsRef.current[agent] || '';
              renderThinkingPlaceholder(agent, agentName, model);
              setStreamState({ phase: `💬 ${agentName}: ${message}`, agent, model });
            } else if (event.type === 'agent_chunk') {
              const agent = event.agent || 'specialist';
              let chunk = event.chunk || '';
              chunk = chunk.replace(/\u0000/g, '').replace(/\r/g, '');
              if (!chunk.trim()) {
                return;
              }
              const current = agentSectionsRef.current[agent] || '';
              const next = current + chunk;
              agentSectionsRef.current[agent] = next;
              const agentName = agent.charAt(0).toUpperCase() + agent.slice(1);
              const model = (event as any).selected_model || (event as any).model || agentModelsRef.current[agent] || '';
              if (model) agentModelsRef.current[agent] = model;
              setStreamState({ phase: `💭 ${agentName}${model ? ' - ' + model : ''} thinking...`, agent, model });
            } else if (event.type === 'agent_done') {
              const preview = event.preview || '';
              const agent = event.agent || 'specialist';

              let finalContent = agentSectionsRef.current[agent] || '';
              if (!finalContent && preview) {
                const cleanPreview = preview.replace(/\u0000/g, '').replace(/\r/g, '').trim();
                finalContent = cleanPreview;
              }
              finalContent = finalContent
                .replace(/\n?\s*===BLOCKING_ISSUES===[\s\S]*?===END_BLOCKING_ISSUES===/g, '')
                .replace(/\n?\s*===BLOCKING_ISSUES===[\s\S]*$/g, '');
              finalContent = finalContent.trim();
              agentSectionsRef.current[agent] = finalContent;

              const agentName = agent.charAt(0).toUpperCase() + agent.slice(1);
              const model = (event as any).selected_model || (event as any).model || agentModelsRef.current[agent] || '';
              if (model) agentModelsRef.current[agent] = model;
              const msgId = agentMessageIdsRef.current[agent];
              const result = (event as any).result || {};
              if (typeof result.cost_usd === 'number' && result.cost_usd > 0) {
                totalCostRef.current += result.cost_usd;
              }
              if (msgId) {
                const fullContent = `✓ ${agentName} Agent${model ? ' (' + model + ')' : ''}\n\n${finalContent || '(No response)'}`;

                const agentTelemetry: MessageTelemetry | undefined =
                  (typeof result.cost_usd === 'number' && result.cost_usd > 0) ||
                  (typeof result.elapsed_ms === 'number' && result.elapsed_ms > 0)
                    ? {
                        engine: 'tron-specialist',
                        model_id: model || undefined,
                        total_ms: typeof result.elapsed_ms === 'number' ? result.elapsed_ms : undefined,
                        total_cost_usd: typeof result.cost_usd === 'number' && result.cost_usd > 0 ? result.cost_usd : undefined,
                      }
                    : undefined;

                const hasRealSplit =
                  typeof result.input_tokens === 'number' &&
                  typeof result.output_tokens === 'number' &&
                  (result.input_tokens > 0 || result.output_tokens > 0);
                const agentUsage: TokenUsage | undefined = hasRealSplit
                  ? {
                      prompt_tokens: result.input_tokens,
                      completion_tokens: result.output_tokens,
                      total_tokens:
                        typeof result.tokens_used === 'number' && result.tokens_used > 0
                          ? result.tokens_used
                          : result.input_tokens + result.output_tokens,
                    }
                  : undefined;

                useAppStore.getState().updateMessage(convId, msgId, fullContent, agentTelemetry, agentUsage);
              }

              setStreamState({ phase: '' });
            } else if (event.type === 'agent_error') {
              const agent = event.agent || 'specialist';
              const agentName = agent.charAt(0).toUpperCase() + agent.slice(1);
              const model = (event as any).model || agentModelsRef.current[agent] || '';
              const msgId = agentMessageIdsRef.current[agent];
              if (msgId) {
                useAppStore.getState().updateMessage(
                  convId,
                  msgId,
                  `❌ ${agentName} Agent${model ? ' (' + model + ')' : ''}\n\nEncountered an error while processing your request.`
                );
              }
              setStreamState({ phase: '' });
            }
          });

          const parsed = parseCoordinatorResponse(coordinatorResponse);

          useAppStore.getState().addLogEntry({
            timestamp: Date.now(),
            level: 'info',
            category: 'chat',
            message: `Tron coordinated: ${parsed.agentsUsed.join(', ') || 'specialist agents'} in ${parsed.elapsedMs}ms`,
          });

          const telemetry: MessageTelemetry = {
            engine: 'tron-coordinator',
            model_id: `Tron (${parsed.agentsUsed.join(', ') || 'specialist agents'})`,
            total_ms: parsed.elapsedMs,
            ttft_ms: ttftMs,
            total_cost_usd: totalCostRef.current > 0 ? totalCostRef.current : undefined,
          };

          setStreamState({ content: '', phase: 'Generating final summary...' });

          // Each specialist (and any cross-domain synthesis step) already
          // streamed its full answer as its own message above via the
          // agent_start/agent_chunk/agent_done handlers. parsed.tronResponse
          // is buildTronChatResponse()'s server-side recap of those SAME
          // answers concatenated again - posting it verbatim as a second
          // message duplicated every specialist's full text a second time
          // in the transcript. Only fall back to posting the full recap when
          // there were no live per-agent messages to begin with (e.g. an
          // older/non-streaming coordinator response) - otherwise post a
          // short completion note instead, since the actual content already
          // exists in the conversation.
          const hadLiveAgentMessages = Object.keys(agentSectionsRef.current).length > 0;

          if (hadLiveAgentMessages) {
            const agentCount = parsed.agentsUsed.length || Object.keys(agentSectionsRef.current).length;
            // Reassemble every specialist's raw streamed answer (backend,
            // frontend, qa, devops, ...) into one "**{Agent} Agent:**" per
            // section blob - not for display (each agent already has its own
            // bubble above), only so the completion message's Download Code
            // button can offer a single zip of the whole run's code instead
            // of forcing the user to download each agent's bubble one at a
            // time. Same "**X Agent:**" shape MessageBubble/codeArchive.ts
            // already parse for folder-per-domain fallback naming.
            const codeArchiveContent = Object.entries(agentSectionsRef.current)
              .filter(([, text]) => !!text && text.trim().length > 0)
              .map(([agent, text]) => {
                const agentName = agent.charAt(0).toUpperCase() + agent.slice(1);
                return `**${agentName} Agent:**\n\n${text}`;
              })
              .join('\n\n');
            // agentSectionsRef.current[domain] holds each specialist's LATEST
            // streamed content - if the backend's fix loop revised a
            // specialist to resolve a synthesis-flagged blocker, agent_start
            // resets that domain's buffer and the revision's own agent_done
            // overwrites it before this 'done' handler runs, so
            // codeArchiveContent (built just above) already reflects the
            // fixed code, not the original blocker-containing version.
            const fixNote = parsed.fixIterations > 0
              ? ` (auto-fixed ${parsed.blockersFixed} cross-domain blocker${parsed.blockersFixed === 1 ? '' : 's'} in ${parsed.fixIterations} round${parsed.fixIterations === 1 ? '' : 's'})`
              : '';
            const completionMsg: ChatMessage = {
              id: generateId(),
              role: 'assistant',
              content: `✅ Tron coordinated ${agentCount} specialist agent${agentCount === 1 ? '' : 's'} in ${parsed.elapsedMs}ms${fixNote}.`,
              timestamp: Date.now(),
              telemetry,
              codeArchiveContent: codeArchiveContent || undefined,
            };
            addMessage(convId, completionMsg);
            accumulatedContent = 'Coordination complete';
          } else if (parsed.tronResponse && parsed.tronResponse !== 'Processing complete.' && parsed.tronResponse.trim()) {
            const summaryMsg: ChatMessage = {
              id: generateId(),
              role: 'assistant',
              content: `## 🎯 Analysis Results\n\n${parsed.tronResponse}`,
              timestamp: Date.now(),
              telemetry,
            };
            addMessage(convId, summaryMsg);
            // Set accumulatedContent to prevent "No response" error in finally block
            accumulatedContent = 'Coordinator analysis complete';
          } else {
            // Even if no explicit summary, mark as complete
            accumulatedContent = 'Coordination complete';
          }

          setStreamState({ content: '', phase: '' });
        } catch (err: any) {
          stopNarration?.();
          console.error('[InputArea] Coordinator error:', err);
          const errMsg = err?.response?.data?.error || err?.message || String(err);
          accumulatedContent = `Error coordinating with Tron: ${errMsg}`;
          setStreamState({ content: accumulatedContent, phase: '' });
          updateLastAssistant(convId, accumulatedContent);
          useAppStore.getState().addLogEntry({
            timestamp: Date.now(),
            level: 'error',
            category: 'chat',
            message: `Tron error: ${errMsg}`,
          });
          toast.error(errMsg, { duration: 8000 });
        }
      } else {
        // === REGULAR CHAT MODE (Original behavior) ===
        const currentMessages = useAppStore.getState().messages.filter(
          (message) => !message.isJayMessage && !message.hiddenFromChatUI,
        );
        const apiMessages = currentMessages.map((m) => ({
          role: m.role,
          content: m.content,
        }));

        let complexity: { score: number; tier: string; suggested_max_tokens: number } | undefined;
        const toolCalls: ToolCallInfo[] = [];
        const researchTraces: ResearchSearchTrace[] = [];
        const researchSourcesByRef = new Map<number, ResearchSource>();
        const flushSources = () =>
          Array.from(researchSourcesByRef.values()).sort((a, b) => a.ref - b.ref);
        let lastFlush = 0;

        setStreamState({
          isStreaming: true,
          phase: deepResearch ? 'Researching...' : 'Generating...',
          elapsedMs: 0,
          activeToolCalls: [],
          content: '',
        });

        useAppStore.getState().addLogEntry({
          timestamp: Date.now(),
          level: 'info',
          category: 'chat',
          message: deepResearch
            ? `Research: "${content.slice(0, 80)}${content.length > 80 ? '...' : ''}"`
            : `Request: "${content.slice(0, 80)}${content.length > 80 ? '...' : ''}" - ${selectedModel}`,
        });

        const needsInternetResearch = deepResearch || /\b(search (the )?web|look up|latest|current|today|right now|recent news|what happened|as of today|internet|online|web search)\b/i.test(content);
        const useResearchMode = needsInternetResearch && !useTronMode;
        if (useResearchMode) {
          const searchResults = await searchInternet(content);
          if (searchResults.length === 0) {
            accumulatedContent = 'No web results were returned. Check the internet policy and search-provider configuration in Settings.';
          } else {
            const searchContext = searchResults.map((result, index) => `[${index + 1}] ${result.title}\n${result.snippet}\nURL: ${result.link}`).join('\n\n');
            const researchMessages = [...apiMessages, {
              role: 'user',
              content: `Answer the user's question using these current web search results. Cite sources inline with numbered references [1], [2], and do not claim facts absent from results.\n\nQuestion: ${content}\n\nSearch results:\n${searchContext}`,
            }];
            setStreamState({ phase: 'Reading web results...', content: '' });
            for await (const sseEvent of streamChat(
              { model: requestModel, messages: researchMessages, stream: true, temperature, max_tokens: maxTokens },
              controller.signal,
            )) {
              try {
                const data = JSON.parse(sseEvent.data);
                const delta = data.choices?.[0]?.delta;
                if (delta?.content) {
                  if (!ttftMs) ttftMs = Date.now() - startTime;
                  accumulatedContent += delta.content;
                  setStreamState({ content: accumulatedContent, phase: '' });
                  updateLastAssistant(convId, accumulatedContent);
                }
              } catch {}
            }
            accumulatedContent += `\n\nSources:\n${searchResults.map((result, index) => `[${index + 1}] [${result.title}](${result.link})`).join('\n')}`;
            setStreamState({ content: accumulatedContent, phase: '' });
          }
        }
        if (useResearchMode) {
          // Search results were summarized using the selected chat model above.
        } else {
          for await (const sseEvent of streamChat(
            { model: requestModel, messages: apiMessages, stream: true, temperature, max_tokens: maxTokens },
            controller.signal,
          )) {
            const eventName = sseEvent.event;

            if (eventName === 'agent_turn_start') {
              setStreamState({ phase: 'Agent thinking...' });
            } else if (eventName === 'inference_start') {
              setStreamState({ phase: 'Generating...' });
              useAppStore.getState().addLogEntry({
                timestamp: Date.now(), level: 'info', category: 'chat',
                message: `Generating with ${selectedModel}...`,
              });
            } else if (eventName === 'tool_call_start') {
              try {
                const data = JSON.parse(sseEvent.data);
                const tc: ToolCallInfo = {
                  id: generateId(),
                  tool: data.tool,
                  arguments: data.arguments || '',
                  status: 'running',
                };
                toolCalls.push(tc);
                setStreamState({
                  phase: `Calling ${data.tool}...`,
                  activeToolCalls: [...toolCalls],
                });
                updateLastAssistant(convId, accumulatedContent, [...toolCalls]);
                useAppStore.getState().addLogEntry({
                  timestamp: Date.now(), level: 'info', category: 'tool',
                  message: `Calling ${data.tool}(${data.arguments || ''})`,
                });
              } catch {}
            } else if (eventName === 'tool_call_end') {
              try {
                const data = JSON.parse(sseEvent.data);
                const tc = toolCalls.find(
                  (t) => t.tool === data.tool && t.status === 'running',
                );
                if (tc) {
                  tc.status = data.success ? 'success' : 'error';
                  tc.latency = data.latency;
                  tc.result = data.result;
                }
                setStreamState({
                  phase: 'Generating...',
                  activeToolCalls: [...toolCalls],
                });
                updateLastAssistant(convId, accumulatedContent, [...toolCalls]);
              } catch {}
            } else {
              try {
                const data = JSON.parse(sseEvent.data);
                const delta = data.choices?.[0]?.delta;
                if (data.usage) usage = data.usage;
                if (data.complexity) complexity = data.complexity;
                if (delta?.content) {
                  if (!ttftMs) ttftMs = Date.now() - startTime;
                  accumulatedContent += delta.content;
                  setStreamState({ content: accumulatedContent, phase: '' });

                  const now = Date.now();
                  if (now - lastFlush >= 80) {
                    updateLastAssistant(
                      convId,
                      accumulatedContent,
                      toolCalls.length > 0 ? [...toolCalls] : undefined,
                    );
                    lastFlush = now;
                  }
                }
              } catch {}
            }
          }
        }

        const totalMs = Date.now() - startTime;
        const _CLOUD_PREFIXES = ['gpt-', 'o1-', 'o3-', 'o4-', 'claude-', 'gemini-', 'openrouter/', 'MiniMax-', 'chatgpt-'];
        const engineLabel = _CLOUD_PREFIXES.some(p => requestModel.startsWith(p)) ? 'cloud' : 'ollama';
        const telemetry: MessageTelemetry = {
          engine: engineLabel,
            model_id: requestModel,
          total_ms: totalMs,
          ttft_ms: ttftMs,
          tokens_per_sec: usage?.completion_tokens
            ? usage.completion_tokens / (totalMs / 1000)
            : undefined,
          complexity_score: complexity?.score,
          complexity_tier: complexity?.tier,
          suggested_max_tokens: complexity?.suggested_max_tokens,
        };

        let audioMeta: { url: string } | undefined;
        try {
          const digestRes = await fetch(`${getBase()}/api/digest`);
          if (digestRes.ok) {
            const digest = await digestRes.json();
            if (digest.audio_available) {
              audioMeta = { url: `${getBase()}/api/digest/audio` };
            }
          }
        } catch {
          // Not a digest response or server unavailable
        }

        updateLastAssistant(
          convId,
          accumulatedContent,
          toolCalls.length > 0 ? toolCalls : undefined,
          usage,
          telemetry,
          audioMeta,
          researchTraces.length > 0 ? researchTraces : undefined,
          researchSourcesByRef.size > 0 ? flushSources() : undefined,
        );

        if (!deepResearch) {
          fetchSavings()
            .then((data) => useAppStore.getState().setSavings(data))
            .catch(() => {});
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        if (!accumulatedContent) accumulatedContent = '(Generation stopped)';
      } else {
        const errMsg = err?.message || String(err);
        accumulatedContent = accumulatedContent || `Error: ${errMsg}`;
        useAppStore.getState().addLogEntry({
          timestamp: Date.now(), level: 'error', category: 'chat',
          message: `Stream error: ${errMsg}`,
        });
      }
      useAppStore.getState().setLiveEnergy(null);
    } finally {
      if (!accumulatedContent) {
        accumulatedContent = 'No response was generated. Please try again.';
      }

      updateLastAssistant(convId, accumulatedContent);

      if (voiceReplyRef.current && talkResult && accumulatedContent) {
        const resumeListening = () => {
          if (talkWithJ && speechEnabled && speechAvailable) void startHandsFree((turn) => speechSubmitRef.current?.(turn));
        };
        if (talkResult && 'audio_base64' in talkResult && talkResult.audio_base64) {
          const audioUrl = URL.createObjectURL(voiceAudioBlob(talkResult as VoiceChatResult));
          const player = new Audio(audioUrl);
          const releaseAudio = () => {
            URL.revokeObjectURL(audioUrl);
            resumeListening();
          };
          player.onended = releaseAudio;
          void player.play().catch((error) => {
            toast.error(error instanceof Error ? error.message : 'Voice playback failed.');
            releaseAudio();
          });
        } else if (talkResult && 'response' in talkResult && typeof SpeechSynthesisUtterance !== 'undefined') {
          const utterance = new SpeechSynthesisUtterance(accumulatedContent);
          utterance.onend = resumeListening;
          utterance.onerror = resumeListening;
          window.speechSynthesis.speak(utterance);
        }
      }
      voiceReplyRef.current = false;
      if (routeJayRequestToCoordinator && talkWithJ && speechEnabled && speechAvailable) {
        void startHandsFree((turn) => speechSubmitRef.current?.(turn));
      }

      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      resetStream();

      useAppStore.getState().addLogEntry({
        timestamp: Date.now(), level: 'info', category: 'chat',
        message: `Response: ${accumulatedContent.length} chars`,
      });
      abortRef.current = null;
    }
  }, [
    input,
    talkWithJ,
    speechEnabled,
    speechAvailable,
    startHandsFree,
    activeId,
    selectedModel,
    streamState.isStreaming,
    useTronMode,
    createConversation,
    addMessage,
    updateLastAssistant,
    setStreamState,
    resetStream,
    deepResearch,
    temperature,
    maxTokens,
  ]);

  // sendMessage is recreated (via useCallback) whenever input/useTronMode
  // change, so a ref keeps the accept/dismiss handlers below from closing
  // over a stale version when they re-trigger it right after flipping
  // useTronMode.
  const sendMessageRef = useRef(sendMessage);
  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  const acceptDomainSuggestion = useCallback(() => {
    if (!domainSuggestion) return;
    setDomainSuggestion(null);
    setUseTronMode(true);
    // Let the useTronMode update commit and sendMessage be rebuilt with it
    // before re-invoking, so this actually runs through the coordinator
    // instead of racing the stale (Tron-off) closure.
    requestAnimationFrame(() => sendMessageRef.current());
  }, [domainSuggestion]);

  useEffect(() => {
    if (!talkWithJ || !speechEnabled || !speechAvailable) return;
    void startHandsFree((transcript) => speechSubmitRef.current?.(transcript));
    return () => stopHandsFree();
  }, [talkWithJ, speechEnabled, speechAvailable, startHandsFree, stopHandsFree]);

  useEffect(() => {
    speechSubmitRef.current = (turn) => {
      const isStatusQuestion = isCoordinatorStatusQuestion(turn.transcript);
      if ((streamState.isStreaming && !(talkWithJ && isStatusQuestion)) || !turn.transcript.trim()) return;
      stopHandsFree();
      setInput(turn.transcript);
      requestAnimationFrame(() => sendMessageRef.current(turn));
    };
  }, [streamState.isStreaming, talkWithJ, stopHandsFree]);

  const dismissDomainSuggestion = useCallback(() => {
    if (!domainSuggestion) return;
    setDomainSuggestion(null);
    skipDomainCheckRef.current = true;
    requestAnimationFrame(() => sendMessageRef.current());
  }, [domainSuggestion]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleTextareaPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].kind === 'file' && items[i].type.startsWith('image/')) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (file) {
          const reader = new FileReader();
          reader.onload = async (ev) => {
            const base64 = ev.target?.result as string;
            try {
              toast.loading('Analyzing screenshot (this may take up to 2 minutes)...', { id: 'screenshot-analysis', duration: Infinity });
              const res = await apiFetch('/v1/analyze-screenshot', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  image_base64: base64,
                  prompt: 'Analyze this screenshot and suggest improvements',
                  context: '',
                }),
                signal: AbortSignal.timeout(150000), // 2.5 minute timeout
              });
              if (!res.ok) throw new Error(`Analysis failed: ${res.status}`);
              const result = await res.json();
              console.log('[Paste] Full response:', result);
              toast.dismiss('screenshot-analysis');
              
              if (result.status === 'completed') {
                const analysis = result.analysis || '';
                const suggestions = result.suggestions || [];
                const suggestionsText = suggestions.length > 0 
                  ? '\n\nSuggestions:\n' + suggestions.map((s: string, i: number) => `${i + 1}. ${s}`).join('\n')
                  : '';
                const fullAnalysis = `Screenshot Analysis:\n${analysis}${suggestionsText}`;
                setInput(fullAnalysis);
                toast.success('Screenshot analyzed - ready to send!');
              } else {
                toast.error(result.error || 'Analysis failed');
              }
            } catch (err: any) {
              toast.dismiss('screenshot-analysis');
              toast.error(err?.message || 'Failed to analyze screenshot');
              console.error('[Paste Analysis] Error:', err);
            }
          };
          reader.readAsDataURL(file);
        }
        break;
      }
    }
  };



  const avatarState = getChatAvatarState(streamState.isStreaming, speechState);

  return (
    <div className="px-4 pb-4 pt-2" style={{ maxWidth: 'var(--chat-max-width)', margin: '0 auto', width: '100%' }}>
      {talkWithJ && (
        <div className="flex flex-col items-center mb-4">
          <AvatarOrb state={avatarState} />
          {(!speechEnabled || !speechAvailable) && (
            <span className="mt-2 text-[11px]" style={{ color: 'var(--color-text-tertiary)' }}>
              {!speechEnabled ? 'Voice listening is disabled in Settings.' : 'Voice service is unavailable.'}
            </span>
          )}
        </div>
      )}

      <div className="mb-2 flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setUseTronMode(!useTronMode)}
            disabled={streamState.isStreaming}
            aria-pressed={useTronMode}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50"
            style={{
              background: useTronMode ? 'var(--color-accent-subtle)' : 'transparent',
              border: `1px solid ${useTronMode ? 'var(--color-accent)' : 'var(--color-border)'}`,
              color: useTronMode ? 'var(--color-accent)' : 'var(--color-text-tertiary)',
            }}
            title={useTronMode ? 'Tron Coordinator: on' : 'Tron Coordinator: off'}
          >
            <Bot size={12} />
            Tron Coordinator
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !talkWithJ;
              setTalkWithJ(next);
              if (next) setDeepResearch(false);
            }}
            disabled={streamState.isStreaming}
            aria-pressed={talkWithJ}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50"
            style={{
              background: talkWithJ ? 'var(--color-accent-subtle)' : 'transparent',
              border: `1px solid ${talkWithJ ? 'var(--color-accent)' : 'var(--color-border)'}`,
              color: talkWithJ ? 'var(--color-accent)' : 'var(--color-text-tertiary)',
            }}
            title={talkWithJ ? 'Talk with J: on' : 'Talk with J: off'}
          >
            <MessageCircle size={12} />
            Talk with J
          </button>
          <button
            type="button"
            onClick={() => setDeepResearch(!deepResearch)}
            disabled={streamState.isStreaming || useTronMode || talkWithJ}
            aria-pressed={deepResearch}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50"
            style={{
              background: deepResearch ? 'var(--color-accent-subtle)' : 'transparent',
              border: `1px solid ${deepResearch ? 'var(--color-accent)' : 'var(--color-border)'}`,
              color: deepResearch ? 'var(--color-accent)' : 'var(--color-text-tertiary)',
            }}
            title={useTronMode || talkWithJ ? 'Deep Research unavailable in this mode' : deepResearch ? 'Deep Research: on' : 'Deep Research: off'}
          >
            <Search size={12} />
            Deep Research
          </button>
        </div>
        {deepResearch && corpusSync.syncing && corpusSync.itemsSynced > 0 && (
          <div
            className="text-[11px] leading-snug"
            style={{ color: 'var(--color-text-tertiary)' }}
          >
            Searching over{' '}
            <span key={corpusSync.itemsSynced} className="sync-bump" style={{ color: 'var(--color-text-secondary)' }}>
              {corpusSync.itemsSynced.toLocaleString()}
            </span>{' '}
            items - sync in progress, results will improve as more data is indexed.
          </div>
        )}
      </div>
      {domainSuggestion && (
        <div
          role="status"
          aria-live="polite"
          className="mb-2 flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-xs"
          style={{
            background: 'var(--color-accent-subtle)',
            border: '1px solid var(--color-accent)',
            color: 'var(--color-text)',
          }}
        >
          <Bot size={14} style={{ color: 'var(--color-accent)', flexShrink: 0 }} />
          <span>
            This looks like it spans{' '}
            <strong>{domainSuggestion.domains.join(', ')}</strong> - run it through Tron's{' '}
            {domainSuggestion.agentCount} specialist agent{domainSuggestion.agentCount === 1 ? '' : 's'} in
            parallel instead of a single reply?
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={acceptDomainSuggestion}
              className="px-2.5 py-1 rounded-full cursor-pointer"
              style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}
            >
              Use Tron agents
            </button>
            <button
              type="button"
              onClick={dismissDomainSuggestion}
              className="px-2.5 py-1 rounded-full cursor-pointer"
              style={{ background: 'transparent', border: '1px solid var(--color-border)', color: 'var(--color-text-tertiary)' }}
            >
              Send as regular chat
            </button>
          </div>
        </div>
      )}
      <div
        className="flex items-center gap-2 rounded-2xl px-4 py-3 transition-shadow"
        style={{
          background: 'var(--color-input-bg)',
          border: '1px solid var(--color-input-border)',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handleTextareaPaste}
          placeholder={talkWithJ ? 'Message Jay...' : useTronMode ? 'Message Tron...' : selectedModel ? 'Message OpenTron...' : 'Pick a model first (?K)...'}
          rows={1}
          className="flex-1 bg-transparent outline-none resize-none text-sm leading-relaxed"
          style={{ color: 'var(--color-text)', maxHeight: '200px' }}
          disabled={streamState.isStreaming || modelLoading}
        />
        {streamState.isStreaming ? (
          <button
            onClick={stopStreaming}
            className="p-2 rounded-xl transition-colors shrink-0 cursor-pointer"
            style={{ background: 'var(--color-error)', color: 'var(--color-on-accent)' }}
            title="Stop generating"
          >
            <Square size={16} />
          </button>
        ) : (
          <div className="flex items-center gap-1">
            <button
              onClick={() => { void sendMessage(); }}
              disabled={!input.trim() || modelLoading || (!useTronMode && !talkWithJ && !selectedModel)}
              title={talkWithJ ? 'Send to Jay' : useTronMode ? 'Send to Tron' : selectedModel ? 'Send message' : 'Pick a model first (?K)'}
              className="p-2 rounded-xl transition-colors shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-default"
              style={{
                background: input.trim() ? 'var(--color-accent)' : 'var(--color-bg-tertiary)',
                color: input.trim() ? 'white' : 'var(--color-text-tertiary)',
              }}
            >
              <Send size={16} />
            </button>
          </div>
        )}
      </div>
      <div className="flex items-center justify-center mt-2 text-[11px]" style={{ color: 'var(--color-text-tertiary)' }}>
        <span>
          <kbd className="font-mono">Enter</kbd> to send &middot;{' '}
          <kbd className="font-mono">Shift+Enter</kbd> for new line
        </span>
      </div>
    </div>
  );
}
