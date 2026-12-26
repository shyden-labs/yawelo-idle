/**
 * Every request the sync Worker serves, as its entry hands it on (index.ts):
 * behind the door (#784 AC4), marked noindex off the production host (#39),
 * through the route table (routes.ts, #164), and, after the answer, a read
 * of any body it left unread (#1352, drain.ts). Kept apart from the entry so
 * a Node test can call it: Node has no Workers types.
 */
import { markApiRequest } from '@yawelo-idle/lockdown';
import { behindDoor, type OriginEnv } from '../../door/worker/origin';
import { answerThenDrain, type AfterAnswer } from './drain';
import { route, type SyncEnv } from './routes';

export function serve(
  request: Request,
  env: SyncEnv & OriginEnv,
  context: AfterAnswer,
): Promise<Response> {
  return answerThenDrain(request, context, (answered) =>
    behindDoor(answered, env, (admitted) =>
      markApiRequest(admitted, (marked) => route(marked, env)),
    ),
  );
}
