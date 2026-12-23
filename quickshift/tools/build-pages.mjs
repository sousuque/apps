/* index.html と単機能ページを作る。画面の部品を直すときは tools/index.src.html を書き換えて npm run pages */
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
import path from "node:path";
import {ROUTES} from "../js/routes.js";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),src=readFileSync(path.join(root,"tools/index.src.html"),"utf8");
const HOME={title:"QuickShift — 画像・動画・音声の変換",desc:"画像・動画・音声を、ブラウザの中だけで変換・圧縮するツール。ファイルはどこにも送りません。",lead:"画像・動画・音声を、変換して軽くします。"};
const GROUP={image:"画像",video:"動画",audio:"音声"},fill=v=>src.replace(/\{\{(\w+)\}\}/g,(m,k)=>{if(!(k in v))throw new Error(k);return v[k]});
const links=(k,b)=>Object.entries(ROUTES).filter(([,r])=>r.kind===k).map(([s,r])=>`<li><a class="link" href="${b}${s}/">${r.title}</a></li>`).join("");
const page=(base,route,t)=>fill({base,route,title:t.title,desc:t.desc,lead:t.lead,imageLinks:links("image",base),videoLinks:links("video",base),audioLinks:links("audio",base)});
writeFileSync(path.join(root,"index.html"),page("./","",HOME));
for(const[s,r]of Object.entries(ROUTES)){mkdirSync(path.join(root,s),{recursive:true});writeFileSync(path.join(root,s,"index.html"),page("../",` data-route="${s}"`,{title:`${r.title} — QuickShift`,desc:r.lead+"ファイルはどこにも送りません。",lead:r.lead}))}
console.log(`index.html と ${Object.keys(ROUTES).length} ページを作りました（${Object.values(GROUP).join("・")}）`);
