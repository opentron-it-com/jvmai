import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cpu, Loader2, Mic, Plus, Search, Send } from 'lucide-react';
import { ChatPage } from '../pages/ChatPage';
import AgentsPage from '../pages/AgentsPage';
import { DashboardPage } from '../pages/DashboardPage';
import { LogsPage } from '../pages/LogsPage';
import { DataSourcesPage } from '../pages/DataSourcesPage';
import { SettingsPage } from '../pages/SettingsPage';
import { ConversationList } from './Sidebar/ConversationList';
import { DualVoiceSynthesizer } from './DualVoiceSynthesizer';
import { JayCoreOrb } from './JayCoreOrb';
import { subscribeJayPlayback } from './voicePlayback';
import { useAppStore } from '../lib/store';
import './HudStageManager.css';

export type HudWindowId = 'backend' | 'agents' | 'connectors' | 'savings' | 'telemetry' | 'approvals';

const WINDOWS: { id: HudWindowId; label: string }[] = [
  { id: 'backend', label: '01 // BACKEND & CODE' },
  { id: 'agents', label: '02 // TEE & AGENTS' },
  { id: 'connectors', label: '03 // CONNECTORS & MEMORY' },
  { id: 'savings', label: '04 // NEURAL MATRIX & SAVINGS' },
  { id: 'telemetry', label: '05 // TELEMETRY & POWER' },
  { id: 'approvals', label: '06 // APPROVALS & POLICY' },
];

export function requestHudWindow(command: string) {
  window.dispatchEvent(new CustomEvent('jvmai:hud-command', { detail: command }));
}

export function HudStageManager() {
  const [hoveredWindow, setHoveredWindow] = useState<HudWindowId | null>(null);
  const [pinnedWindow, setPinnedWindow] = useState<HudWindowId | null>(null);
  const [portalMounted, setPortalMounted] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [jayPrompt, setJayPrompt] = useState('');
  const [jaySpeaking, setJaySpeaking] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const portalRoot = useMemo(() => document.createElement('div'), []);
  const activeWindow = pinnedWindow ?? hoveredWindow;

  const settings = useAppStore((s) => s.settings);
  const selectedModel = useAppStore((s) => s.selectedModel);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const modelLoading = useAppStore((s) => s.modelLoading);
  const deepResearch = useAppStore((s) => s.deepResearch);
  const messages = useAppStore((s) => s.messages);
  const createConversation = useAppStore((s) => s.createConversation);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const talkWithJ = useAppStore((s) => s.talkWithJ);
  const setTalkWithJ = useAppStore((s) => s.setTalkWithJ);
  const isStreaming = useAppStore((s) => s.streamState.isStreaming);

  useEffect(() => subscribeJayPlayback((playing) => setJaySpeaking(playing)), []);

  const jayBusy = isStreaming || jaySpeaking;

  const handleSendToJay = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const text = jayPrompt.trim();
      if (!text || jayBusy) return;
      setTalkWithJ(true);
      window.dispatchEvent(new CustomEvent('jvmai:jay-prompt', { detail: text }));
      setJayPrompt('');
    },
    [jayPrompt, jayBusy, setTalkWithJ]
  );

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  }, []);

  const clearFocus = useCallback(() => {
    clearHoverTimer();
    setPinnedWindow(null);
    setHoveredWindow(null);
  }, [clearHoverTimer]);

  const pinWindow = useCallback(
    (id: HudWindowId) => {
      clearHoverTimer();
      setPinnedWindow(id);
      setHoveredWindow(null);
    },
    [clearHoverTimer]
  );

  const previewWindow = useCallback(
    (id: HudWindowId) => {
      if (pinnedWindow) return;
      clearHoverTimer();
      hoverTimer.current = setTimeout(() => setHoveredWindow(id), 120);
    },
    [pinnedWindow, clearHoverTimer]
  );

  const leaveCard = useCallback(
    (id: HudWindowId, event: React.MouseEvent<HTMLElement>) => {
      const next = event.relatedTarget;
      if (next instanceof Node && portalRoot.contains(next)) return;
      clearHoverTimer();
      if (pinnedWindow === null) {
        hoverTimer.current = setTimeout(
          () => setHoveredWindow((current) => (current === id ? null : current)),
          120
        );
      }
    },
    [pinnedWindow, clearHoverTimer, portalRoot]
  );

  const leavePortal = useCallback(() => {
    clearHoverTimer();
    if (pinnedWindow === null) setHoveredWindow(null);
  }, [pinnedWindow, clearHoverTimer]);

  useEffect(() => {
    document.body.appendChild(portalRoot);
    setPortalMounted(true);
    return () => {
      portalRoot.remove();
    };
  }, [portalRoot]);

  useEffect(() => () => clearHoverTimer(), [clearHoverTimer]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        clearFocus();
        return;
      }
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const n = Number(event.key);
      if (n >= 1 && n <= 6) {
        event.preventDefault();
        pinWindow(WINDOWS[n - 1].id);
      }
      if (event.key === '0') {
        event.preventDefault();
        clearFocus();
      }
    };

    const command = (event: Event) => {
      const text = String((event as CustomEvent).detail || '').toLowerCase();
      if (/return to hud|show hud|overview/.test(text)) clearFocus();
      else if (/connector|memory|gmail|slack|obsidian/.test(text)) pinWindow('connectors');
      else if (/approval|policy|air.?gap|security/.test(text)) pinWindow('approvals');
      else if (/backend|code|chat/.test(text)) pinWindow('backend');
      else if (/agent|attestation|trace|coordinator/.test(text)) pinWindow('agents');
      else if (/saving|cost|model|neural/.test(text)) pinWindow('savings');
      else if (/telemetry|log|hardware|power/.test(text)) pinWindow('telemetry');
    };

    window.addEventListener('keydown', keydown);
    window.addEventListener('jvmai:hud-command', command);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('jvmai:hud-command', command);
    };
  }, [pinWindow, clearFocus]);

  const renderPageContent = useCallback(
    (id: HudWindowId, isFocusedPortal: boolean): React.ReactNode => {
      switch (id) {
        case 'backend':
          return (
            <div className="hud-backend-workspace">
              {isFocusedPortal && (
                <aside className="hud-chat-history-sidebar" aria-label="Chat History">
                  <div className="hud-history-header">
                    <button
                      type="button"
                      onClick={() => setCommandPaletteOpen(true)}
                      className="hud-history-model-btn"
                    >
                      {modelLoading ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Cpu size={14} />
                      )}
                      <span>
                        {deepResearch
                          ? 'Deep Research'
                          : selectedModel || serverInfo?.model || 'Select model'}
                      </span>
                      <kbd>⌘K</kbd>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (messages.length > 0) createConversation(selectedModel);
                      }}
                      className="hud-history-new-btn"
                      title="New chat"
                    >
                      <Plus size={16} />
                    </button>
                  </div>

                  <div className="hud-history-search-wrap">
                    <Search size={13} />
                    <input
                      type="text"
                      placeholder="Search chats..."
                      value={chatSearch}
                      onChange={(e) => setChatSearch(e.target.value)}
                    />
                  </div>

                  <div className="hud-history-scroll">
                    <ConversationList searchQuery={chatSearch} />
                  </div>
                </aside>
              )}
              <div className="hud-backend-chat-pane">
                <ChatPage />
              </div>
            </div>
          );
        case 'agents':
          return <AgentsPage />;
        case 'connectors':
          return <DataSourcesPage />;
        case 'savings':
          return <DashboardPage isActive={isFocusedPortal} />;
        case 'telemetry':
          return <LogsPage />;
        case 'approvals':
          return <SettingsPage />;
      }
    },
    [
      chatSearch,
      createConversation,
      deepResearch,
      messages.length,
      modelLoading,
      selectedModel,
      serverInfo?.model,
      setCommandPaletteOpen,
    ]
  );

  // Renders the live, scaled-down miniature page inside each HUD card
  const renderLiveCardMiniApp = (id: HudWindowId, isDockThumb = false) => {
    if (!isDockThumb && activeWindow === id) {
      return <div className="hud-live-mini-app hud-mini-active-placeholder">[ ACTIVE IN STAGE ]</div>;
    }

    return (
      <div className={`hud-live-mini-app ${isDockThumb ? 'is-dock-thumb' : ''}`} aria-hidden="true">
        <div className="hud-live-mini-scale">{renderPageContent(id, false)}</div>
      </div>
    );
  };

  if (settings.startupMode === 'classic') {
    return (
      <div className="hud-classic-launch">
        <button onClick={() => useAppStore.getState().updateSettings({ startupMode: 'hud' })}>
          Open HUD Command Center
        </button>
        <ChatPage />
      </div>
    );
  }

  const portalWindow = activeWindow;
  const stagePortal =
    portalMounted && portalWindow
      ? createPortal(
          <div
            className={`hud-stage-portal ${pinnedWindow ? 'portal-pinned' : 'portal-preview'}`}
            onMouseEnter={clearHoverTimer}
            onMouseLeave={leavePortal}
          >
            <button className="portal-backdrop" aria-label="Return to HUD" onClick={clearFocus} />
            <aside className="portal-dock" aria-label="Stage Manager dock">
              {WINDOWS.filter((item) => item.id !== portalWindow).map((item) => (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  className="portal-thumb"
                  onClick={() => pinWindow(item.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      pinWindow(item.id);
                    }
                  }}
                >
                  <span className="portal-thumb-title">{item.label}</span>
                  {renderLiveCardMiniApp(item.id, true)}
                </div>
              ))}
            </aside>
            <main
              className="portal-stage"
              onClick={() => {
                if (!pinnedWindow) pinWindow(portalWindow);
              }}
            >
              <header className="portal-stage-header">
                <span>{WINDOWS.find((item) => item.id === portalWindow)?.label}</span>
                <button
                  className="portal-pin-toggle"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (pinnedWindow) clearFocus();
                    else pinWindow(portalWindow);
                  }}
                >
                  {pinnedWindow ? '[PINNED • ESC TO RETURN TO HUD]' : '[PREVIEW • CLICK TO PIN]'}
                </button>
              </header>
              <div className="portal-page-stack">
                {WINDOWS.map((item) => (
                  <section
                    key={item.id}
                    className={`portal-page ${
                      item.id === portalWindow ? 'portal-page-active' : 'portal-page-inactive'
                    }`}
                    aria-hidden={item.id !== portalWindow}
                  >
                    {item.id === portalWindow ? renderPageContent(item.id, true) : null}
                  </section>
                ))}
              </div>
            </main>
          </div>,
          portalRoot
        )
      : null;

  return (
    <section
      className={`hud-stage ${activeWindow ? 'is-focused' : 'is-overview'} ${
        pinnedWindow ? 'is-pinned' : activeWindow ? 'is-preview' : ''
      } ${hoveredWindow ? 'has-hover-preview' : ''}`}
      aria-label="JVMAI HUD Command Center"
    >
      <div className="hud-floor" aria-hidden="true" />

      <header className="hud-stage-topbar">
        <div className="hud-title-stack">
          <strong>TRON // JVMAI // QUANTUM ENCLAVE // V4.2.8</strong>
          <span className="hud-subtitle-pills">
            <i>[SYS: ATTESTED]</i>
            <i>[LINK: SECURE]</i>
            <i>[ENCLAVE: ACTIVE]</i>
            <i>[TEE: RSA-OAEP + AES-256-GCM]</i>
          </span>
        </div>
        <button className="hud-overview-pill" onClick={clearFocus}>
          [ HUD OVERVIEW ]
        </button>
        <span className="hud-shortcuts">⌘/CTRL + 1–6 OPEN &nbsp;·&nbsp; 0 OVERVIEW</span>
      </header>

      <div className="hud-crosshair hud-crosshair-one" aria-hidden="true">
        +
      </div>
      <div className="hud-crosshair hud-crosshair-two" aria-hidden="true">
        +
      </div>

      <div className="hud-window-grid hud-six-panel-grid">
        <div className="hud-column hud-column-left">
          {WINDOWS.slice(0, 3).map((item, index) => (
            <article
              key={item.id}
              onMouseEnter={() => previewWindow(item.id)}
              onMouseLeave={(event) => leaveCard(item.id, event)}
              onClick={() => pinWindow(item.id)}
              className={`hud-window window-${item.id} ${hoveredWindow === item.id ? 'card-hovered' : ''}`}
            >
              <header className="hud-window-header">
                <button
                  onClick={() => pinWindow(item.id)}
                  aria-label={`Open ${item.label}`}
                  className="hud-window-title"
                >
                  {item.label}
                </button>
                <span className="hud-window-index">0{index + 1}</span>
                <button className="hud-expand" onClick={() => pinWindow(item.id)} aria-label={`Open ${item.label}`}>
                  +
                </button>
              </header>
              <span className="hud-corner tl" />
              <span className="hud-corner tr" />
              <span className="hud-corner bl" />
              <span className="hud-corner br" />
              {renderLiveCardMiniApp(item.id)}
            </article>
          ))}
        </div>

        <div className="hud-column hud-column-right">
          {WINDOWS.slice(3).map((item, index) => (
            <article
              key={item.id}
              onMouseEnter={() => previewWindow(item.id)}
              onMouseLeave={(event) => leaveCard(item.id, event)}
              onClick={() => pinWindow(item.id)}
              className={`hud-window window-${item.id} ${hoveredWindow === item.id ? 'card-hovered' : ''}`}
            >
              <header className="hud-window-header">
                <button
                  onClick={() => pinWindow(item.id)}
                  aria-label={`Open ${item.label}`}
                  className="hud-window-title"
                >
                  {item.label}
                </button>
                <span className="hud-window-index">0{index + 4}</span>
                <button className="hud-expand" onClick={() => pinWindow(item.id)} aria-label={`Open ${item.label}`}>
                  +
                </button>
              </header>
              <span className="hud-corner tl" />
              <span className="hud-corner tr" />
              <span className="hud-corner bl" />
              <span className="hud-corner br" />
              {renderLiveCardMiniApp(item.id)}
            </article>
          ))}
        </div>
      </div>

       {!activeWindow && (
        <>
          <img
            src="/jvmai.png"
            alt="JVMAI"
            draggable={false}
            style={{
              position: 'fixed',
              top: '-6px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '440px',
              maxWidth: '34vw',
              height: 'auto',
              maxHeight: '155px',
              objectFit: 'contain',
              pointerEvents: 'none',
              userSelect: 'none',
              zIndex: 20,
              mixBlendMode: 'lighten',
              filter: 'contrast(1.4) brightness(1.1) drop-shadow(0 0 12px rgba(0, 240, 255, 0.6))',
            }}
          />
          <div className="hud-core-anchor">
            <JayCoreOrb />
          </div>
          <form className="hud-jay-voice-prompt" onSubmit={handleSendToJay}>
            <button
              type="button"
              className={`hud-jay-mic-toggle ${talkWithJ ? 'is-listening' : ''}`}
              onClick={() => setTalkWithJ(!talkWithJ)}
              title={talkWithJ ? 'Jay Hands-Free Voice: ON' : 'Enable Jay Hands-Free Voice'}
              aria-label="Toggle Jay Hands-Free Voice"
            >
              <Mic size={13} />
            </button>
            <input
              type="text"
              value={jayPrompt}
              onChange={(e) => setJayPrompt(e.target.value)}
              disabled={jayBusy}
              placeholder={
                jayBusy
                  ? 'Jay is responding...'
                  : talkWithJ
                    ? 'Jay listening... or type a command for Jay'
                    : 'Ask Jay anything or issue HUD command...'
              }
              aria-label="Talk with Jay"
            />
            <button type="submit" disabled={!jayPrompt.trim() || jayBusy} aria-label="Send to Jay">
              <Send size={12} />
            </button>
          </form>
        </>
      )}

      <DualVoiceSynthesizer />
      {stagePortal}
    </section>
  );
}
