import { mount } from 'svelte';
import { Shell } from '@yawelo-idle/ui';
import '@yawelo-idle/ui/theme.css';

const target = document.getElementById('app');
if (target === null) {
  throw new Error('index.html has no #app element to mount into');
}

export default mount(Shell, { target });

// Cloudflare's cookieless visit counter, while the visitor counts (#1567),
// fetched after the first paint, which it is no part of (test/bundle.test.ts).
void import('@yawelo-idle/platform/visit-counter').then(
  ({ pageToken, startVisitCounter }) =>
    startVisitCounter(document, localStorage, pageToken(document)),
);
