import type { Server } from 'node:http';

export interface ReviewOptions {
  /** The folder holding one `<course>.json` per course. */
  readonly dir: string;
  readonly host?: string;
  /** 0 picks a free port. */
  readonly port: number;
}

export function startReview(_options: ReviewOptions): Promise<Server> {
  return Promise.reject(new Error('startReview is not built'));
}
