import { useEffect, useState } from 'react';
import { useStorage } from '../hooks/useStorage';
import '../styles/AgentsPage.css';

interface Agent {
  name: string;
  subtitle: string;
  skills: string[];
}

export default function AgentsPage() {
  const [agents, setAgents] = useState<Record<string, Agent>>({});
  const [loading, setLoading] = useState(true);
  const { makeRequest } = useStorage();

  const loadAgents = async () => {
    try {
      const response = await makeRequest('/v1/agents/status') as { agents?: Record<string, unknown> } | Record<string, unknown> | null;
      const rawAgents = response && typeof response === 'object' && 'agents' in response && response.agents && typeof response.agents === 'object'
        ? response.agents as Record<string, unknown>
        : response && typeof response === 'object' ? response as Record<string, unknown> : {};
      const normalized: Record<string, Agent> = {};
      for (const [id, value] of Object.entries(rawAgents)) {
        const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
        normalized[id] = {
          name: typeof raw.name === 'string' ? raw.name : id,
          subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : typeof raw.name === 'string' ? raw.name : id,
          skills: Array.isArray(raw.skills) ? raw.skills.filter((skill): skill is string => typeof skill === 'string') : [],
        };
      }
      setAgents(normalized);
    } catch (error) {
      console.error('Failed to load agents:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadAgents(); }, []);

  if (loading) return <div className="agents-page">Loading agent statuses…</div>;

  const allAgents = Object.entries(agents).sort(([left], [right]) => left.localeCompare(right));
  return (
    <div className="agents-page hud-agents-page">
      <h1>Agent Statuses</h1>
      <div className="agents-grid">
        {allAgents.map(([id, agent]) => (
          <article key={id} className={`agent-card specialist-card ${id.toLowerCase() === 'coordinator' ? 'coordinator-agent-card' : ''}`}>
            <header className="agent-header">
              <h3>{agent.name || id}</h3>
              <p className="agent-subtitle">{agent.subtitle || id}</p>
            </header>
            <div className="skills-container">
              {agent.skills.length > 0 ? agent.skills.map((skill) => <span key={`${id}-${skill}`} className="skill-tag">{skill}</span>) : <span className="agent-no-skills">No skills reported</span>}
            </div>
          </article>
        ))}
      </div>
      <button onClick={() => void loadAgents()} className="refresh-btn">Refresh</button>
    </div>
  );
}
