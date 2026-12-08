import http from 'node:http'; import fs from 'node:fs';
http.createServer((req, res) => {
  if (req.url.startsWith('/save')) { let b=''; req.on('data',c=>b+=c); req.on('end',()=>{ fs.writeFileSync('state/code_uri.txt', b); res.end('ok'); console.log('saved', b.length); }); return; }
  res.setHeader('content-type','text/html');
  res.end(`<p id=s>saving...</p><script>fetch('/save',{method:'POST',body:decodeURIComponent(location.hash.split('#code_uri=')[1]||'')}).then(()=>document.getElementById('s').textContent='saved')</script>`);
}).listen(8787, () => console.log('listening 8787'));
