/* Real Phaser Canvas/WebGL registration proof using a deterministic atlas fixture. */
const fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..');
async function main(){
  const out=path.resolve(ROOT,process.argv[2]||`references/silverwolf/review/trimmed_3d_${Date.now()}`);
  await h.reserveOutput(out);
  const fixture=path.join(out,'fixture.html');
  await fs.writeFile(fixture,`<!doctype html><html><body style="margin:0"><script src="${pathToFileURL(path.join(ROOT,'public/vendor/phaser.min.js'))}"></script>
    <script src="${pathToFileURL(path.join(ROOT,'public/character-3d.js'))}"></script>
    <script src="${pathToFileURL(path.join(ROOT,'public/assets/data/silverwolf_runtime_v1.js'))}"></script>
    <script>new Phaser.Game({type:Number(new URLSearchParams(location.search).get('renderer')),width:600,height:600,
      backgroundColor:'#17212c',physics:{default:'arcade'},render:{preserveDrawingBuffer:true},
      scene:{create(){window.fixtureScene=this;}}});</script></body></html>`);
  const browser=await h.launchBrowser(),report={scope:'Synthetic native 768 fixture, fixed crop; actual Phaser Canvas and WebGL pixel/physics equivalence',renderers:[]};
  try{for(const [name,type]of [['Canvas',1],['WebGL',2]]){
    const page=await h.newPage(browser),part={name,errors:page.errors};report.renderers.push(part);
    try{
      await page.send('Page.navigate',{url:pathToFileURL(fixture).href+`?renderer=${type}`});
      await q.wait(page,'Boolean(window.fixtureScene)');
      part.result=await h.evaluate(page,`(async()=>{
        const s=fixtureScene,api=SilverWolf3DClips,scale=1.0926829268292684/2;
        const source=document.createElement('canvas');source.width=3072;source.height=768;
        const ctx=source.getContext('2d');
        for(let i=0;i<2;i++){ctx.fillStyle=i?'#ef923e':'#c6d7ff';ctx.fillRect(i*768+220,180,208,320);
          ctx.fillStyle='#36e7dc';ctx.fillRect(i*768+306,500,90,44);ctx.fillStyle='#aa55e8';ctx.fillRect(i*768+180,310,70,45);}
        const packed={x:112,y:156,width:544,height:512},cut=document.createElement('canvas');cut.width=2176;cut.height=512;
        for(let i=0;i<2;i++)cut.getContext('2d').drawImage(source,i*768+112,156,544,512,i*544,0,544,512);
        const base={texture:'fixture_full',path:source.toDataURL(),frameSize:768,logicalSize:768,columns:4,count:2,
          displayScale:scale,origin:{x:.5,y:.7}},trim={...base,texture:'fixture_trim',path:cut.toDataURL(),packedFrame:packed};
        const cache=new api.Cache(s.textures,{clips:{idle_unarmed:{}}});await cache.request(base);await cache.request(trim);
        const sprites=[base,trim].map(c=>{const p=s.physics.add.sprite(300,420,c.texture,0).setOrigin(.5,.7).setScale(scale);
          const r=api.registration(SILVERWOLF_CONFIG,c,0);p.body.setSize(r.width,r.height).setOffset(r.x,r.y);p.body.updateFromGameObject();return p;});
        const metadata=sprites.map(p=>({size:[p.width,p.height],display:[p.displayWidth,p.displayHeight],
          real:[p.frame.realWidth,p.frame.realHeight],trim:[p.frame.x,p.frame.y,p.frame.width,p.frame.height],
          footError:p.body.y+p.body.height/2-p.y,collider:[p.body.width,p.body.height],
          bounds:{x:p.getBounds().x,y:p.getBounds().y,width:p.getBounds().width,height:p.getBounds().height}}));
        const snapshot=async()=>{const data=await new Promise(resolve=>s.game.renderer.snapshot(img=>resolve(img.src)));
          const img=new Image();await new Promise(resolve=>{img.onload=resolve;img.src=data;});const c=document.createElement('canvas');c.width=600;c.height=600;
          const x=c.getContext('2d');x.drawImage(img,0,0);return x.getImageData(0,0,600,600).data;};
        let max=0,different=0;for(let frame=0;frame<2;frame++){
          sprites[0].setFrame(frame).setVisible(true);sprites[1].setFrame(frame).setVisible(false);const full=await snapshot();
          sprites[0].setVisible(false);sprites[1].setVisible(true);const cropped=await snapshot();
          for(let i=0;i<full.length;i++){const d=Math.abs(full[i]-cropped[i]);max=Math.max(max,d);if(d)different++;}}
        const sockets=[base,trim].map(c=>api.point(c,{x:300,y:420},{x:476,y:330}));
        return {renderer:s.game.renderer.type,metadata,maxChannelDifference:max,differentChannels:different,sockets};
      })()`);
      const r=part.result,m=r.metadata;
      // Different atlas dimensions create slightly different floating-point UVs in WebGL.
      // Permit one quantization step in <= 0.1% of channels; Canvas stays byte-exact.
      const pixelEquivalent=name==='Canvas' ? r.maxChannelDifference===0
        : r.maxChannelDifference<=1&&r.differentChannels<=600*600*4*2*.001;
      part.pass=r.renderer===type&&pixelEquivalent&&m.every(x=>x.size[0]===768&&x.size[1]===768&&Math.abs(x.footError)<1e-7)
        &&JSON.stringify(m[0].bounds)===JSON.stringify(m[1].bounds)&&JSON.stringify(m[0].collider)===JSON.stringify(m[1].collider)
        &&JSON.stringify(r.sockets[0])===JSON.stringify(r.sockets[1]);
      const shot=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,`${name}.png`),Buffer.from(shot.data,'base64'));
      console.log(name,part.pass?'PASS':'FAIL',JSON.stringify(r));
    }catch(error){part.error=error.stack;console.error(error);}finally{page.close();}
  }}finally{const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}
    if(browser.child.exitCode===null)browser.child.kill();await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
    if(report.renderers.some(p=>!p.pass||p.error||p.errors.length))process.exitCode=1;}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
