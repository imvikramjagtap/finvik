export type AskStatusState =
  | 'off'
  | 'downloading'
  | 'loading'
  | 'ready'
  | 'error'
  | 'unsupported';

export type AskStatus =
  | { state: 'off' }
  | { state: 'downloading'; progress: number; loaded: number; total: number }
  | { state: 'loading' }
  | { state: 'ready' }
  | { state: 'error'; message: string }
  | { state: 'unsupported'; message: string };

export type AskChatMessage = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};
