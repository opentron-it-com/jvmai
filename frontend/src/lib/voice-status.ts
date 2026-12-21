type VisibleMessage = { role: string; content: string; hiddenFromChatUI?: boolean; isJayMessage?: boolean };

const COORDINATOR_TARGET = /\b(agent|agents|worker|workers|coordinator|tron)\b/i;
const STATUS_INTENT = /\b(status|state|progress|working|doing|running|active|health|routing|complete|finished|thinking|generated|generation|see|show|read|happening|going on)\b/i;
const VISIBLE_PROGRESS = /(?:agent.*(?:thinking|routed|finished|complete|working)|routing request|routed to|coordination complete|coordinating with|coordinator.*(?:working|complete|thinking))/i;
const PROJECT_IMPLEMENTATION_INTENT = /\b(?:build|create|implement|make|develop|scaffold|write|start|solve|fix|code|refactor|add)\b/i;
const PROJECT_ARTIFACT = /\b(?:project|app|application|website|webpage|web app|api|service|script|program|feature|component|class|code|library|module|algorithm|bug|task|implementation|test|function|method|limiter)\b/i;
const PROJECT_REFERENT = /\b(?:it|this|that|the following)\b/i;

export function isProjectImplementationRequest(text: string): boolean {
  return PROJECT_IMPLEMENTATION_INTENT.test(text)
    && (PROJECT_ARTIFACT.test(text) || PROJECT_REFERENT.test(text));
}

export function isCoordinatorStatusQuestion(text: string): boolean {
  return COORDINATOR_TARGET.test(text) && STATUS_INTENT.test(text);
}

export function buildVisibleCoordinatorSnapshot(
  messages: VisibleMessage[],
  question: string,
  coordinatorRunning: boolean,
  phase: string,
): string {
  let lastUserIndex = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'user') {
      lastUserIndex = index;
      break;
    }
  }

  const lines = messages.slice(lastUserIndex + 1)
    .filter((message) => message.role === 'assistant' && !message.hiddenFromChatUI && !message.isJayMessage)
    .flatMap((message) => message.content.split('\n'))
    .map((line) => line.trim())
    .filter((line) => VISIBLE_PROGRESS.test(line));
  const uniqueLines = [...new Set(lines)].slice(-12);
  const target = question.match(/\b(backend|frontend|devops|qa|knowledge|coordinator)\b/i)?.[0];
  const selectedLines = target
    ? uniqueLines.filter((line) => line.toLowerCase().includes(target.toLowerCase()))
    : uniqueLines;
  const phaseLine = coordinatorRunning
    ? `Coordinator is active. Visible phase: ${phase || 'working'}.`
    : 'No coordinator stream is currently active.';
  const progress = selectedLines.length
    ? selectedLines.join('\n')
    : target
      ? `No visible progress line for ${target}.`
      : 'No agent progress lines are visible in the latest coordinator output.';

  return `${phaseLine}\n${progress}`;
}
