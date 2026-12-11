export type AgentKind = 'claude' | 'codex' | 'agy' | 'shell';
export const AGENT_KINDS: AgentKind[] = ['claude', 'codex', 'agy', 'shell'];
export type Status = 'ready' | 'working' | 'waiting' | 'done' | 'exited';
export type Decision = 'allow' | 'deny' | null;
export type Language = 'tr' | 'en';

export interface Entry {
  kind: 'prompt' | 'tool' | 'reply';
  text: string;
  at: number;
}

export interface Todo {
  content: string;
  status: string;
}

export interface Subagent {
  id: string;
  type: string;
  status: 'running' | 'completed';
  activity: string;
  tools: number;
}

export interface GitInfo {
  branch: string;
  count: number;
  files: string[];
  commits: string[][];
}

export interface Session {
  id: string;
  kind: AgentKind;
  project: string;
  number: number;
  status: Status;
  activity: string;
  since: number;
  tools: number;
  timeline: Entry[];
  todos: Todo[];
  subagents: Subagent[];
}

export interface Approval {
  id: string;
  session: string;
  // İzni isteyen alt ajan; ana ajan istiyorsa boş.
  subagent?: string;
  tool: string;
  detail: string;
}

export interface Settings {
  language: Language;
  gateAgy: boolean;
}

export interface State {
  projects: string[];
  sessions: Session[];
  approvals: Approval[];
  settings: Settings;
}

export interface Api {
  getState(): Promise<State>;
  addProject(): Promise<string | null>;
  removeProject(project: string): Promise<void>;
  startSession(project: string, kind: AgentKind, cols: number, rows: number): Promise<string | null>;
  closeSession(id: string): Promise<void>;
  input(id: string, data: string): void;
  resize(id: string, cols: number, rows: number): void;
  answer(approval: string, decision: Decision): void;
  setSettings(settings: Partial<Settings>): void;
  git(project: string): Promise<GitInfo | null>;
  onState(listener: (state: State) => void): () => void;
  onData(listener: (id: string, data: string) => void): () => void;
}
