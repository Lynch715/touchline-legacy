const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..'),web=fs.readFileSync(path.join(root,'index.html'),'utf8'),source=fs.readFileSync(path.join(root,'执掌绿茵.html'),'utf8'),manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/manifest.json'))),results=[];
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const noticePath='dadadagame-notice.js';
const noticeMarkup='<!-- DadadaGame player notice -->\n<script defer src="./'+noticePath+'"></script>\n';
const hasNotice=manifest.files.some(f=>f.path===noticePath);
function test(name,fn){fn();results.push({name,pass:true});console.log('PASS',name);}
test('网页版全部图片与离线版原始字节相同，覆盖全部内置资源',()=>{const data=[...source.matchAll(/data:image\/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)/g)];assert(data.length>=1273);assert.equal(manifest.images,data.length);for(const m of data){const bytes=Buffer.from(m[2],'base64'),ext=m[1]==='jpeg'?'jpg':m[1],url='assets/images/'+hash(bytes).slice(0,24)+'.'+ext;assert(web.includes(url),url);assert(fs.readFileSync(path.join(root,url)).equals(bytes),url);}});
test('还原图片和网页安装标记后，两种发行版的源码逐字节一致',()=>{
  const webHead=[
    '<meta name="touchline-distribution" content="web">',
    `<meta name="touchline-standalone-bytes" content="${Buffer.byteLength(source)}">`,
    '<link rel="manifest" href="manifest.webmanifest">',
    '<link rel="apple-touch-icon" href="assets/pwa/icon-192.png">',
    '<link rel="icon" type="image/png" href="assets/pwa/icon-192.png">'
  ].join('\n');
  assert(web.includes(webHead));
  const restored=web.replace(webHead,'<meta name="touchline-distribution" content="standalone">')
    .replace(noticeMarkup,'')
    .replace(/assets\/images\/[a-f0-9]{24}\.(webp|png|jpg)/g,(url,ext)=>
      'data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+fs.readFileSync(path.join(root,url)).toString('base64'));
  assert.equal(hash(restored),hash(source));
});
test('网页公告同源加载，离线版所需资源均内嵌',()=>{
  const scripts=[...web.matchAll(/<script[^>]*\bsrc="([^"]+)"[^>]*>/g)].map(m=>m[1]);
  assert.equal(hasNotice,fs.existsSync(path.join(root,noticePath)));
  assert.deepEqual(scripts,hasNotice?['./'+noticePath]:[]);
  if(hasNotice)assert(web.includes(noticeMarkup));
  assert(!/<script[^>]*src=/.test(source));
  assert(!source.includes('assets/images/'));
  assert(web.includes('download="执掌绿茵.html"'));
  assert(!/data:image\/\w+;base64,/.test(web));
});
test('资产清单中的每个文件均通过大小与SHA校验',()=>{for(const f of manifest.files){const bytes=fs.readFileSync(path.join(root,f.path));assert.equal(bytes.length,f.bytes,f.path);assert.equal(hash(bytes),f.sha256,f.path);}});
test('初始必要下载压缩体积减少至少85%',()=>{assert(manifest.webGzipBytes/manifest.sourceGzipBytes<.15);});
test('两种发行版的更新记录均包含当前版本和早期发布',()=>{
  const releases=JSON.parse(web.match(/\/\* RELEASE_NOTES_START \*\/([\s\S]*?)\/\* RELEASE_NOTES_END \*\//)[1]);
  assert.equal(releases[0].version,manifest.version);
  assert(releases.some(entry=>entry.version==='20261126.3'));
  assert(releases.some(entry=>entry.version.includes('v3 WebP')));
  assert(releases.every(entry=>entry.notes.length));
});
const stateProbe=`const fs=require('fs'),crypto=require('crypto');require(${JSON.stringify(path.join(__dirname,'shim.cjs'))});newWorld(4242,'Manchester City');SAVE_PAUSED=true;for(let w=0;w<4;w++){WORLD.day=w*7;for(const c of WORLD.clubs)trainClub(c);}console.log('STATE:'+crypto.createHash('sha256').update(JSON.stringify(WORLD)).digest('hex'));clearTimeout(SAVE_TIMER);process.exit(0);`;
const baselinePath=process.env.STARTUP_BASELINE_FILE;
const states=[];
test('同种子新档与四周训练的状态在两种发行版一致',()=>{for(const file of [baselinePath,path.join(root,'index.html'),path.join(root,'执掌绿茵.html')].filter(Boolean)){const r=cp.spawnSync(process.execPath,['-e',stateProbe],{cwd:root,env:{...process.env,FMFILE:file},encoding:'utf8',maxBuffer:1024*1024});assert.equal(r.status,0,r.stderr);const state=r.stdout.match(/STATE:([a-f0-9]+)/)?.[1];assert(state);states.push(state);}assert.equal(new Set(states).size,1);});
const report={passed:true,checks:results.length,baselinePath,baselineSha256:baselinePath?hash(fs.readFileSync(baselinePath)):undefined,webSha256:hash(web),standaloneSha256:hash(source),webBytes:manifest.webBytes,webGzipBytes:manifest.webGzipBytes,originalGzipBytes:manifest.sourceGzipBytes,initialTransferReduction:1-manifest.webGzipBytes/manifest.sourceGzipBytes,images:manifest.images,states,results};
const out=process.env.QA_REPORT||path.join(root,'output/startup-speed-20261023/assets-regression.json');
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,checks:results.length,reduction:report.initialTransferReduction}));
