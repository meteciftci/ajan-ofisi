// Müdür araçları için en küçük MCP (Streamable HTTP, yalnız JSON cevap) ve
// her aracın bu sunucuyu global ayara dokunmadan tanıması için argümanlar.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export interface Tool {
  name: string;
  description: string;
  inputSchema: object;
}

export interface Server {
  instructions: string;
  tools: Tool[];
  call: (name: string, args: any) => Promise<string>;
}

// Bildirim (id'siz) mesajlara cevap yoktur.
export async function handle(message: any, server: Server): Promise<object | null> {
  const { id, method, params } = message ?? {};
  if (id === undefined || id === null) return null;
  const result = (value: object) => ({ jsonrpc: '2.0', id, result: value });
  if (method === 'initialize') {
    return result({
      protocolVersion: params?.protocolVersion ?? '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'meowdesk', version: '1' },
      instructions: server.instructions,
    });
  }
  if (method === 'ping') return result({});
  if (method === 'tools/list') return result({ tools: server.tools });
  if (method === 'tools/call') {
    try {
      return result({ content: [{ type: 'text', text: await server.call(String(params?.name), params?.arguments ?? {}) }] });
    } catch (error: any) {
      return result({ content: [{ type: 'text', text: error.message }], isError: true });
    }
  }
  return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } };
}

export function prepareMcp(dir: string, url: string, token: string) {
  mkdirSync(dir, { recursive: true });
  const claude = path.join(dir, 'claude-mcp.json');
  // Claude ortam değişkenlerini açar: dosyada sır durmaz.
  const headers = { 'x-token': '${MEOW_TOKEN}', 'x-session': '${MEOW_SESSION}' };
  writeFileSync(claude, JSON.stringify({ mcpServers: { meowdesk: { type: 'http', url: `${url}/mcp`, headers } } }));
  const agyDir = (session: string) => path.join(dir, 'agy', session);

  return {
    args(kind: 'claude' | 'codex' | 'agy', session: string) {
      if (kind === 'claude') return ['--mcp-config', claude, '--allowedTools=mcp__meowdesk'];
      if (kind === 'codex') {
        return [
          '-c', `mcp_servers.meowdesk.url="${url}/mcp"`,
          '-c', 'mcp_servers.meowdesk.env_http_headers={"x-token"="MEOW_TOKEN","x-session"="MEOW_SESSION"}',
          '-c', 'mcp_servers.meowdesk.default_tools_approval_mode="approve"',
        ];
      }
      // agy başlıklarda ortam değişkeni açmaz: oturuma özel, yalnız sahibinin okuduğu dosya.
      const home = path.join(agyDir(session), '.agents');
      mkdirSync(home, { recursive: true, mode: 0o700 });
      const config = { mcpServers: { meowdesk: { serverUrl: `${url}/mcp`, headers: { 'x-token': token, 'x-session': session } } } };
      writeFileSync(path.join(home, 'mcp_config.json'), JSON.stringify(config), { mode: 0o600 });
      return ['--add-dir', agyDir(session)];
    },
    forget: (session: string) => rmSync(agyDir(session), { recursive: true, force: true }),
  };
}
