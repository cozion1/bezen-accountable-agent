// minimal MCP (streamable HTTP) client
const URL_ = 'https://agent-registry-mcp.concordium.com/mcp';
let sid = null, id = 0;
async function rpc(method, params, notify=false) {
  const body = notify ? { jsonrpc:'2.0', method, params } : { jsonrpc:'2.0', id: ++id, method, params };
  const r = await fetch(URL_, { method:'POST', headers: { 'content-type':'application/json', accept:'application/json, text/event-stream', ...(sid?{'mcp-session-id':sid}:{}) }, body: JSON.stringify(body) });
  sid = r.headers.get('mcp-session-id') ?? sid;
  const t = await r.text(); if (notify) return;
  const line = t.includes('data:') ? t.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5)).pop() : t;
  const j = JSON.parse(line); if (j.error) throw new Error(JSON.stringify(j.error)); return j.result;
}
export async function connect(){ await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'bezen',version:'0.1'}}); await rpc('notifications/initialized',{},true); }
export async function tools(){ return (await rpc('tools/list',{})).tools; }
export async function call(name, args){ const r = await rpc('tools/call',{name, arguments:args}); const txt = r.content?.map(c=>c.text).join('\n'); if (r.isError) throw new Error(txt); try { return r.structuredContent ?? JSON.parse(txt); } catch { return txt; } }
