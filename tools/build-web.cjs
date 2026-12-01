// 完整离线版为源文件；网页版替换图片表示，并生成独立于存档的资源缓存。
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'..'),sourcePath=path.join(root,'执掌绿茵.html');
const build='20261130.2';
const original=fs.readFileSync(sourcePath,'utf8');
const notesMarker=/\/\* RELEASE_NOTES_START \*\/[\s\S]*?\/\* RELEASE_NOTES_END \*\//;
const sections=fs.readFileSync(path.join(root,'README.md'),'utf8').split(/^## /m);
const releaseSection=sections.find(section=>/^发布内容\r?\n/.test(section));
const releases=[];
let current;
for(const line of (releaseSection||'').split(/\r?\n/)){
 const header=line.match(/^### (.+)$/), inline=line.match(/^- (\d{8}\.\d+)[：:]\s*(.+)$/);
 if(header||inline){
   current={version:(header||inline)[1],notes:[]};
   releases.push(current);
 }
 const note=inline?.[2]||line.match(/^- (.+)$/)?.[1];
 if(note&&current)current.notes.push(note.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\`/g,''));
}
if(releases[0]?.version!==build||releases.some(r=>!r.notes.length)||new Set(releases.map(r=>r.version)).size!==releases.length){
 throw Error('README 的发布内容缺失、重复，或与当前版本不符');
}
if(!notesMarker.test(original))throw Error('缺少更新记录标识');
const releaseJSON=JSON.stringify(releases,null,2).replace(/</g,'\\u003c');
let source=original.replace(notesMarker,()=> '/* RELEASE_NOTES_START */\n'+releaseJSON+'\n/* RELEASE_NOTES_END */');
source=source.replace(/<meta name="touchline-build" content="[^"]*">/,'<meta name="touchline-build" content="'+build+'">');
if(!source.includes('<meta name="touchline-build" content="'+build+'">'))throw Error('缺少游戏版本标识');
if(source!==original)fs.writeFileSync(sourcePath,source);
const out=path.join(root,'assets','images');fs.mkdirSync(out,{recursive:true});
const seen=new Map(),files=[];
let web=source.replace(/data:image\/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)/g,(uri,type,b64)=>{
 if(seen.has(uri))return seen.get(uri);
 const data=Buffer.from(b64,'base64'),hash=crypto.createHash('sha256').update(data).digest('hex'),ext=type==='jpeg'?'jpg':type;
 const file='assets/images/'+hash.slice(0,24)+'.'+ext;
 fs.writeFileSync(path.join(root,file),data);seen.set(uri,file);files.push({path:file,bytes:data.length,sha256:hash});return file;
});
web=web.replace('<meta name="touchline-distribution" content="standalone">','<meta name="touchline-distribution" content="web">');
web=web.replace('<meta name="touchline-distribution" content="web">','<meta name="touchline-distribution" content="web">\n<meta name="touchline-standalone-bytes" content="'+Buffer.byteLength(source)+'">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="assets/pwa/icon-192.png">\n<link rel="icon" type="image/png" href="assets/pwa/icon-192.png">');
if(!web.includes('content="web"'))throw Error('缺少发行形式标识');
const notice = fs.existsSync(path.join(root, 'dadadagame-notice.js'));
if (notice) {
  web = web.replace('</head>', '<!-- DadadaGame player notice -->\n<script defer src="./dadadagame-notice.js"></script>\n</head>');
}
fs.writeFileSync(path.join(root,'index.html'),web);
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const appFiles=['manifest.webmanifest','assets/pwa/icon-192.png','assets/pwa/icon-512.png','assets/pwa/icon-maskable-512.png',...(notice ? ['dadadagame-notice.js'] : [])].map(file=>{const data=fs.readFileSync(path.join(root,file));return {path:file,bytes:data.length,sha256:sha(data)};});
const worker=fs.readFileSync(path.join(__dirname,'resource-worker.js'),'utf8').replace('__BUILD__',build).replace('__WEB_SHA__',sha(web)).replace('__ASSETS__',JSON.stringify(files)).replace('__APP_FILES__',JSON.stringify(appFiles));
fs.writeFileSync(path.join(root,'sw.js'),worker);
const manifest={version:build,source:'执掌绿茵.html',sourceSha256:sha(source),sourceBytes:Buffer.byteLength(source),webBytes:Buffer.byteLength(web),sourceGzipBytes:zlib.gzipSync(source).length,webGzipBytes:zlib.gzipSync(web).length,images:files.length,imageBytes:files.reduce((n,f)=>n+f.bytes,0),files:[{path:'sw.js',bytes:Buffer.byteLength(worker),sha256:sha(worker)},{path:'index.html',bytes:Buffer.byteLength(web),sha256:sha(web)},{path:'执掌绿茵.html',bytes:Buffer.byteLength(source),sha256:sha(source)},...appFiles,...files]};
fs.writeFileSync(path.join(root,'assets','manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({webBytes:manifest.webBytes,webGzipBytes:manifest.webGzipBytes,standaloneBytes:manifest.sourceBytes,images:manifest.images,imageBytes:manifest.imageBytes}));
