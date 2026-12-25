import {once} from 'node:events';
import {companionServer, capabilities} from '../../companion/main.mjs';

const origin = process.env.HUMANOIT_EDITOR_ORIGIN || 'http://127.0.0.1:5848';
const server = companionServer({port:0});
server.listen(0, '127.0.0.1');
await once(server, 'listening');

try {
  const port = server.address().port;
  const response = await fetch(`http://127.0.0.1:${port}/v1/status`, {
    headers: {Origin: origin}
  });
  if (!response.ok) throw new Error(`Companion status returned HTTP ${response.status}.`);
  const status = await response.json();
  const mcp = await capabilities('mcp');
  const result = {
    platform: process.platform,
    node: process.versions.node,
    companion: status.service,
    paired: status.paired,
    mcp,
    editorOrigin: origin,
    engineReadiness: 'not-ready-no-project-owned-character-package'
  };
  console.log(JSON.stringify(result, null, 2));
  if (status.service !== 'humanoit-companion') throw new Error('Unexpected Companion service identity.');
} finally {
  await new Promise(resolve => server.close(resolve));
}
