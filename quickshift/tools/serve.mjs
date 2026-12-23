/* 手元で開くための小さなサーバー：npm start [-- ポート] */
import http from "node:http";
import {createReadStream,statSync} from "node:fs";
import {fileURLToPath} from "node:url";
import path from "node:path";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const MIME={html:"text/html; charset=utf-8",js:"text/javascript; charset=utf-8",mjs:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",json:"application/json",wasm:"application/wasm",svg:"image/svg+xml",png:"image/png",md:"text/markdown; charset=utf-8"};
export function serve(port){
  return new Promise((ok,ng)=>{const s=http.createServer((q,r)=>{
    let f=path.join(root,decodeURIComponent(new URL(q.url,"http://x").pathname));
    if(!f.startsWith(root)){r.writeHead(403).end();return}
    try{let st=statSync(f);if(st.isDirectory()){if(!q.url.split("?")[0].endsWith("/")){r.writeHead(301,{location:q.url+"/"}).end();return}f=path.join(f,"index.html");st=statSync(f)}
      r.writeHead(200,{"content-type":MIME[path.extname(f).slice(1)]||"application/octet-stream","content-length":st.size,"cache-control":"no-store"});createReadStream(f).pipe(r)}
    catch{r.writeHead(404,{"content-type":"text/plain"}).end("404")}
  });s.on("error",ng);s.listen(port,"127.0.0.1",()=>ok(s))});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const p=+process.argv[2]||5180;await serve(p);console.log(`http://localhost:${p}/`)}
