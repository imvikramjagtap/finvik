export type AiStatusState =
  | 'off'
  | 'downloading'
  | 'loading'
  | 'ready'
  | 'error'
  | 'unsupported';

export type AiStatus =
  | { state: 'off' }
  | { state: 'downloading'; progress: number; loaded: number; total: number }
  | { state: 'loading' }
  | { state: 'ready' }
  | { state: 'error'; message: string }
  | { state: 'unsupported'; message: string };

export type AiWorkerRequest =
  | { id: string; type: 'init' }
  | { id: string; type: 'embed'; texts: string[] }
  | { id: string; type: 'dispose' };

export type AiWorkerResponse =
  | { id: string; type: 'progress'; progress: number; loaded: number; total: number }
  | { id: string; type: 'ready'; device: 'webgpu' | 'wasm' }
  | { id: string; type: 'embed'; vectors: number[][] }
  | { id: string; type: 'disposed' }
  | { id: string; type: 'error'; message: string };

/** Reserved for a later task (e.g. smart category) without reshaping the client. */
export type AiTask = 'embed';
