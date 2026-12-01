const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json',
  '.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'};

async function serve() {
  const server = http.createServer(async (req,res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const name = path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
      if (!name.startsWith(root+path.sep)) { res.writeHead(403).end(); return; }
      const data = await fs.readFile(name);
      res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream'}).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return {server,url:'http://127.0.0.1:'+server.address().port+'/'};
}

module.exports = serve;
