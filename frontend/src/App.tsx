import { useState, useCallback } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ChatPage } from './pages/ChatPage';
import { HudStageManager } from './components/HudStageManager';
import { DashboardPage } from './pages/DashboardPage';
import { SettingsPage } from './pages/SettingsPage';
import { GetStartedPage } from './pages/GetStartedPage';
import AgentsPage from './pages/AgentsPage';
import { DataSourcesPage } from './pages/DataSourcesPage';
import { LogsPage } from './pages/LogsPage';
import { CommandPalette } from './components/CommandPalette';
import { SetupScreen } from './components/SetupScreen';
import { Toaster } from './components/ui/sonner';
import { useAppStore } from './lib/store';
import { isTauri } from './lib/api';
import { UpdateChecker } from './components/Desktop/UpdateChecker';
import { track, hashId } from './lib/analytics';
import { useTheme } from './hooks/useTheme';
import { useOverlayImporter } from './hooks/useOverlayImporter';
import { useModelsLoader } from './hooks/useModelsLoader';
import { useServerInfo } from './hooks/useServerInfo';
import { useSavingsPoller } from './hooks/useSavingsPoller';
import { useModelChangeTracker } from './hooks/useModelChangeTracker';
import { useAppOpened } from './hooks/useAppOpened';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';

export default function App() {
  // For Tauri, always start with setupDone=true to show chat immediately
  const [setupDone, setSetupDone] = useState(true);
  const [startupPageSeen, setStartupPageSeen] = useState(
    !!localStorage.getItem('OpenTron-startup-page-seen')
  );
  const handleSetupReady = useCallback(() => {
    setSetupDone(true);
    // Only fire once per install — guard against setup screen re-appearing
    // on reinstalls or dev reloads.
    if (!localStorage.getItem('OpenTron-setup-completed')) {
      localStorage.setItem('OpenTron-setup-completed', '1');
      track('setup_completed', { preset: 'default' });
    }
  }, []);
  const handleStartupPageDismissed = useCallback(() => {
    setStartupPageSeen(true);
    localStorage.setItem('OpenTron-startup-page-seen', '1');
  }, []);
  const setModels = useAppStore((s) => s.setModels);
  const setModelsLoading = useAppStore((s) => s.setModelsLoading);
  const setSelectedModel = useAppStore((s) => s.setSelectedModel);
  const selectedModel = useAppStore((s) => s.selectedModel);
  const setServerInfo = useAppStore((s) => s.setServerInfo);
  const setSavings = useAppStore((s) => s.setSavings);
  const settings = useAppStore((s) => s.settings);
  const commandPaletteOpen = useAppStore((s) => s.commandPaletteOpen);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const savings = useAppStore((s) => s.savings);

  // Apply theme class to <html>
  useTheme();

  // Sync overlay conversations into the main app
  useOverlayImporter();

  // Fetch models on mount
  useModelsLoader();

  useServerInfo();

  useSavingsPoller();

  useModelChangeTracker();

  useAppOpened();

  const toggleSystemPanel = useAppStore((s) => s.toggleSystemPanel);

  useGlobalShortcuts();


  if (!setupDone) {
    return <SetupScreen onReady={handleSetupReady} />;
  }

  return (
    <>
      <UpdateChecker />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={startupPageSeen ? <HudStageManager /> : <GetStartedPage onDismiss={handleStartupPageDismissed} />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="get-started" element={<GetStartedPage onDismiss={handleStartupPageDismissed} />} />
          <Route path="data-sources" element={<DataSourcesPage />} />
          <Route path="agents" element={<AgentsPage />} />
          <Route path="logs" element={<LogsPage />} />
        </Route>
      </Routes>
      <Toaster position="bottom-right" />
      {commandPaletteOpen && <CommandPalette />}
    </>
  );
}

