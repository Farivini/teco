import {gzipSync} from "node:zlib";
import {build} from "esbuild";
import {readFile,writeFile,mkdir} from "node:fs/promises";
await mkdir("dist",{recursive:true});
const out=await build({entryPoints:["src/client.mjs"],bundle:true,minify:true,format:"esm",platform:"browser",target:["es2020","safari15"],write:false});
const files={"/index.html":["text/html;charset=utf-8",await readFile("src/index.html")],"/style.css":["text/css;charset=utf-8",await readFile("src/style.css")],"/client.js":["application/javascript;charset=utf-8",Buffer.from(out.outputFiles[0].contents)]};
const assets=Object.fromEntries(Object.entries(files).map(([name,[type,buf]])=>[name,{type,data:gzipSync(buf).toString("base64")}]));
await build({entryPoints:["src/worker.mjs"],bundle:true,format:"esm",platform:"neutral",target:"es2022",outfile:"dist/worker.mjs",plugins:[{name:"embedded-assets",setup(b){b.onResolve({filter:/generated\.mjs$/},()=>({path:"generated",namespace:"embedded"}));b.onLoad({filter:/.*/,namespace:"embedded"},()=>({contents:"export const assets="+JSON.stringify(assets),loader:"js"}))}}]});
