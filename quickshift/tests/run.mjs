/* 本物の Chrome で動かす確認。npm test [-- 組の名前…]。組どうしは別のページで並べて走らせる */
import puppeteer from "puppeteer-core";
import {existsSync,mkdirSync,readdirSync,rmSync} from "node:fs";
import path from "node:path";
import {serve} from "../tools/serve.mjs";
import {fixtures} from "./fixtures.js";
import {SUITES} from "./suites.mjs";
const chrome=[process.env.CHROME,"C:/Program Files/Google/Chrome/Application/chrome.exe","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome"].find(p=>p&&existsSync(p));
if(!chrome){console.error("Chrome が見つかりません。CHROME=… で場所を渡してください");process.exit(2)}
const profile="tests/out/chrome-"+process.pid;for(const d of existsSync("tests/out")?readdirSync("tests/out"):[])if(d.startsWith("chrome-"))try{rmSync("tests/out/"+d,{recursive:true,force:true})}catch{} /* 前回のプロフィール。使用中なら残す */
mkdirSync(profile,{recursive:true});
const names=process.argv.slice(2),run=Object.entries(SUITES).filter(([n])=>names.length?names.includes(n):!n.startsWith("x-")),server=await serve(0),base=`http://127.0.0.1:${server.address().port}/`;
const browser=await puppeteer.launch({executablePath:chrome,headless:true,userDataDir:path.resolve(profile),args:["--autoplay-policy=no-user-gesture-required"]});
const T=Date.now(),lap=m=>process.env.LAP&&console.log(`[${((Date.now()-T)/1000).toFixed(1)}] ${m}`);browser.on("disconnected",()=>lap("Chrome との接続が切れた"));browser.process().on("exit",(c,g)=>lap(`Chrome が終わった ${c} ${g}`));let ng=0;
/* 一度に走らせる組の数。4 コアの PC でも固まらないように 2 つまで（JOBS=… で変えられる） */
const queue=[...run],JOBS=+process.env.JOBS||2,each=async([name,f])=>{
  const t0=Date.now(),ctx=await browser.createBrowserContext(),page=await ctx.newPage(),log=[],lines=[],ext=[];
  /* 書体は確かめる対象ではないので、待たない（通信したことは記録する） */
  await page.setRequestInterception(true);await page.setViewport({width:1440,height:900});page.on("pageerror",e=>log.push("pageerror "+e.message));page.on("console",m=>{if((m.type()==="error"||m.type()==="warn")&&!/ERR_FAILED/.test(m.text()))log.push(m.text().slice(0,400))});
  page.on("request",r=>{if(!r.url().startsWith(base)&&!/^(blob|data):/.test(r.url()))ext.push(r.method()+" "+r.url());/fonts\.(googleapis|gstatic)/.test(r.url())&&!name.startsWith("x-")?r.abort():r.continue()});page.on("dialog",d=>d.accept());
  const ok=(c,m,x="")=>{lines.push(`  ${c?"ok":"NG"} ${process.env.LAP?"["+((Date.now()-t0)/1000).toFixed(1)+"] ":""}${m}${c?"":" "+JSON.stringify(x)}`);if(!c)ng++};
  const open=async(p="")=>{await page.goto(base+p,{waitUntil:"load"});await page.waitForFunction(()=>window.quickshift);await page.evaluate(`window.fx=(${fixtures})()`);lap(name+" 開いた")};
  try{await Promise.race([f({page,ok,open,ext,base,log}),new Promise((_,b)=>setTimeout(()=>b(new Error("90 秒で終わらない")),90000))])}catch(e){ok(false,"途中で止まった",String(e.message).slice(0,600))}
  console.log(`${name}（${((Date.now()-t0)/1000).toFixed(1)} 秒）\n${lines.join("\n")}${log.length?"\n  記録: "+log.slice(0,6).join("\n        "):""}`);await ctx.close().catch(()=>{});
};
await Promise.all(Array.from({length:JOBS},async()=>{while(queue.length)await each(queue.shift())}));
lap("組が終わった");/* Windows では browser.close() が 30 秒ほど戻らないので、終了を頼んだら待たない */
const gone=new Promise(a=>browser.process().once("exit",a)),s0=await browser.target().createCDPSession().catch(()=>null);if(s0)await Promise.race([s0.send("Browser.close").catch(()=>{}),new Promise(a=>setTimeout(a,2000))]);await Promise.race([gone,new Promise(a=>setTimeout(a,1500))]);process.removeAllListeners("exit");lap("閉じた");server.close();console.log(ng?`失敗 ${ng}`:"すべて通りました");process.exit(ng?1:0);
