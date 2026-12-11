export type AgentKind = 'claude' | 'codex' | 'agy' | 'shell';
export const AGENT_KINDS: AgentKind[] = ['claude', 'codex', 'agy', 'shell'];
export type Status = 'ready' | 'working' | 'waiting' | 'done' | 'exited';
export type Decision = 'allow' | 'deny' | null;
export type Language = 'tr' | 'en';

export interface Session {
  id: string;
  kind: AgentKind;
  project: string;
  number: number;
  status: Status;
  activity: string;
}

export interface Approval {
  id: string;
  session: string;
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
  onState(listener: (state: State) => void): () => void;
  onData(listener: (id: string, data: string) => void): () => void;
}
