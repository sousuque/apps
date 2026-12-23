/* vendor/ を作る：npm のライブラリを、ビルドなしのページから読める 1 ファイルずつにまとめる */
import {build} from "esbuild";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import path from "node:path";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),nm=p=>path.join(root,"node_modules",p),out=p=>path.join(root,"vendor",p);
mkdirSync(out(""),{recursive:true});

/* それぞれの入口。WASM は同じ vendor/ の中から読む */
const ENTRIES={
  "enc-jpeg":`import f from "@jsquash/jpeg/codec/enc/mozjpeg_enc.js";import{defaultOptions as d}from "@jsquash/jpeg/meta.js";
    let m;export async function encode(i,o){m??=f({noInitialRun:true,locateFile:p=>new URL(p,import.meta.url).href});const r=(await m).encode(i.data,i.width,i.height,{...d,...o});if(!r)throw new Error("encode");return new Uint8Array(r)}`,
  "enc-webp":`import f from "@jsquash/webp/codec/enc/webp_enc.js";import{defaultOptions as d}from "@jsquash/webp/meta.js";
    let m;export async function encode(i,o){m??=f({noInitialRun:true,locateFile:p=>new URL(p,import.meta.url).href});const r=(await m).encode(i.data,i.width,i.height,{...d,...o});if(!r)throw new Error("encode");return new Uint8Array(r)}`,
  "enc-avif":`import f from "@jsquash/avif/codec/enc/avif_enc.js";import{defaultOptions as d}from "@jsquash/avif/meta.js";
    let m;export async function encode(i,o){m??=f({noInitialRun:true,locateFile:p=>new URL(p,import.meta.url).href});const r=(await m).encode(new Uint8Array(i.data.buffer),i.width,i.height,{...d,...o});if(!r)throw new Error("encode");return new Uint8Array(r)}`,
  "enc-png":`import init,{optimise}from "@jsquash/oxipng/codec/pkg/squoosh_oxipng.js";
    let m;export async function optimisePng(b,level=2){m??=init(new URL("squoosh_oxipng_bg.wasm",import.meta.url));await m;return optimise(new Uint8Array(b),level,false,false)}`,
  "gif":`export{GIFEncoder,quantize,applyPalette}from "gifenc";export{GifReader}from "omggif";`,
  "tiff":`export{default}from "utif2";`,
  "zip":`export{downloadZip}from "client-zip";`,
  "media":`export{Input,Output,Conversion,BlobSource,BufferTarget,ALL_FORMATS,CanvasSink,CanvasSource,Quality,canEncodeVideo,canEncodeAudio,Mp4OutputFormat,MovOutputFormat,WebMOutputFormat,MkvOutputFormat,Mp3OutputFormat,WavOutputFormat,OggOutputFormat,FlacOutputFormat,AdtsOutputFormat}from "mediabunny";
    export{registerMp3Encoder}from "@mediabunny/mp3-encoder";export{registerFlacEncoder}from "@mediabunny/flac-encoder";export{registerAacEncoder}from "@mediabunny/aac-encoder";`
};
await Promise.all(Object.entries(ENTRIES).map(([name,contents])=>build({
  stdin:{contents,resolveDir:root},outfile:out(name+".js"),bundle:true,format:"esm",minify:true,target:"es2022",platform:"browser",legalComments:"none",logLevel:"error",
  external:["node:*","fs","path","url","module","worker_threads"],define:{"process.env.NODE_ENV":'"production"'}
})));
for(const f of ["jpeg/codec/enc/mozjpeg_enc.wasm","webp/codec/enc/webp_enc.wasm","avif/codec/enc/avif_enc.wasm","oxipng/codec/pkg/squoosh_oxipng_bg.wasm"])copyFileSync(nm("@jsquash/"+f),out(path.basename(f)));

/* FFmpeg の core は大きく GPL なので置かない。版とハッシュだけを書く */
const v=JSON.parse(readFileSync(nm("@ffmpeg/core/package.json"))).version,hash=f=>"sha384-"+createHash("sha384").update(readFileSync(nm("@ffmpeg/core/dist/esm/"+f))).digest("base64");
const cdn=`https://cdn.jsdelivr.net/npm/@ffmpeg/core@${v}/dist/esm/`;
writeFileSync(out("ffmpeg-core.js"),`/* tools/build-vendor.mjs が作る */\nexport const CORE=${JSON.stringify({js:cdn+"ffmpeg-core.js",jsHash:hash("ffmpeg-core.js"),wasm:cdn+"ffmpeg-core.wasm",wasmHash:hash("ffmpeg-core.wasm")},null,1)};\n`);

/* 許諾の一覧 */
let md="# vendor/ のライブラリ\n\n`tools/build-vendor.mjs` が npm のパッケージから作ったもの。手で書き換えない。\n";
for(const p of ["mediabunny","@mediabunny/mp3-encoder","@mediabunny/flac-encoder","@mediabunny/aac-encoder","@jsquash/jpeg","@jsquash/webp","@jsquash/avif","@jsquash/oxipng","gifenc","omggif","utif2","client-zip"]){
  const j=JSON.parse(readFileSync(nm(p+"/package.json"))),repo=typeof j.repository==="string"?j.repository:j.repository?.url||"";
  md+=`\n## ${p} ${j.version}\n\n- 許諾：${j.license}\n- 入手先：https://www.npmjs.com/package/${p}\n${repo?`- ソース：${repo.replace(/^git\+/,"")}\n`:""}`;
  const l=["LICENSE","LICENSE.md","LICENSE.txt","license"].find(f=>existsSync(nm(p+"/"+f)));
  if(l&&j.license==="MIT")md+="\n```\n"+readFileSync(nm(p+"/"+l),"utf8").trim()+"\n```\n";
}
md+=`\nMP3 のエンコーダーは LAME（LGPL-2.0 以降）、AAC のエンコーダーは FFmpeg、FLAC のエンコーダーは libFLAC をもとにしたもの。詳しくは各パッケージの README にある。\n\n## FFmpeg.wasm core ${v}（ここには含めない）\n\n- 許諾：GPL-2.0-or-later\n- 必要なときだけ ${cdn} から読む\n`;
writeFileSync(out("LICENSES.md"),md);
console.log("vendor/ を作りました");
