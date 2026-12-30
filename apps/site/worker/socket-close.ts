/** Stub so the test compiles: today's behaviour, echoing every code (#1535). */
export function answerClose(
  ws: Pick<WebSocket, 'close'>,
  code: number,
  reason: string,
): void {
  ws.close(code, reason);
}
