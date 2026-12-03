const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {execFile} = require('node:child_process');
const files = {'/':'index.html','/app.js':'app.js','/layout.js':'layout.js','/style.css':'style.css'};
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const server = http.createServer((req,res) => {
  const file = files[new URL(req.url,'http://localhost').pathname];
  if (!file || !['GET','HEAD'].includes(req.method)) { res.writeHead(404); return res.end(); }
  fs.readFile(path.join(__dirname,file),(err,data)=>{
    if(err){res.writeHead(500);return res.end('Unable to read application file');}
    res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:data);
  });
});
let port = Number(process.env.PORT)||8765;
server.on('error',err=>{if(err.code==='EADDRINUSE' && port<8790){server.listen(++port,'127.0.0.1');}else{console.error(err);process.exit(1);}});
server.on('listening',()=>{
  const url=`http://127.0.0.1:${port}`;
  console.log(`Collage is ready: ${url}\nKeep this window open. Press Ctrl+C to stop.`);
  if(!process.argv.includes('--no-open')) execFile('cmd.exe',['/c','start','',url]);
});
server.listen(port,'127.0.0.1');
