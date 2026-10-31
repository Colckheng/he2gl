/* Code-native diagnostic canvas only. Source files and the game are never changed. */
(async function () {
  const report=globalThis.IDLE_POSE_REVIEW, $=id=>document.getElementById(id);
  const backgrounds={dark:'#182337',light:'#eef2f7',green:'#175d3c'};
  let selected=0,frame=0,playing=false,scale=report.display.gameScale,background='dark',previous=null,elapsed=0;
  const records=[report.base,...report.candidates];
  try {
    const images=await Promise.all(records.map(record=>new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>{
        if(image.naturalWidth!==record.size[0]||image.naturalHeight!==record.size[1]) return reject(new Error(`尺寸与冻结元数据不符：${record.file}`));
        resolve(image);
      };image.onerror=()=>reject(new Error(`无法读取：${record.file}`));image.src=record.file;
    })));
    report.candidates.forEach((candidate,index)=>{
      const option=document.createElement('option');option.value=index;option.textContent=candidate.label;$('candidate').append(option);
    });
    records.forEach(record=>{
      const row=document.createElement('tr');
      for(const value of [record.label,`${record.mode} / ${record.size.join('×')}`,`${(100*record.transparentFraction).toFixed(2)}%`,record.technicalReady?'格式通过 / 美术待审':'不通过 / 不接入']) {
        const cell=document.createElement('td');cell.textContent=value;row.append(cell);
      }
      const cell=document.createElement('td'),original=document.createElement('a');original.href=record.file;original.textContent='原 PNG';cell.append(original);
      if(record.prompt){const prompt=document.createElement('a');prompt.href=record.prompt;prompt.textContent='提示词';cell.append(' · ',prompt);}
      row.append(cell);$('metadata').append(row);
    });
    function drawPanel(id,image){
      const canvas=$(id),size=768*scale;
      canvas.width=Math.ceil(size+48);canvas.height=Math.ceil(size+48);
      const ctx=canvas.getContext('2d');ctx.fillStyle=backgrounds[background];ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,24,24,size,size);
      ctx.save();ctx.translate(24,24);ctx.scale(scale,scale);ctx.lineWidth=1/scale;
      ctx.strokeStyle='#8ee6d4';
      for(const [x,y] of report.display.baseSoleGuides){ctx.beginPath();ctx.moveTo(x-8,y);ctx.lineTo(x+8,y);ctx.moveTo(x,y-8);ctx.lineTo(x,y+8);ctx.stroke();}
      ctx.strokeStyle='#efb77c';ctx.setLineDash([5/scale,5/scale]);ctx.strokeRect(...report.display.intendedEditRegion);ctx.restore();
    }
    function draw(){
      const candidate=report.candidates[selected];
      drawPanel('base',images[0]);drawPanel('proposed',images[selected+1]);drawPanel('blink',images[frame?selected+1:0]);
      $('candidate-caption').textContent=`${candidate.label} · 原画布 ${candidate.size.join('×')} · ${candidate.mode}`;
      $('phase').textContent=frame?'候选':'基准';$('step').textContent=frame?'切到基准':'切到候选';
      $('status').textContent=`${candidate.label} · ${candidate.technicalReady?'格式通过，美术待审':'格式门槛不通过，未接入'} · ${scale}× · ${playing?'每 600 ms 硬切闪看':'已暂停'}`;
    }
    function setPlaying(value){playing=Boolean(value);previous=null;elapsed=0;$('play').textContent=playing?'暂停':'交替闪看';draw();}
    function setCandidate(value){
      if(!Number.isInteger(value)||value<0||value>=report.candidates.length)throw new Error('Invalid candidate');
      selected=value;$('candidate').value=value;frame=0;setPlaying(false);
    }
    function setFrame(value){if(value!==0&&value!==1)throw new Error('Invalid frame');frame=value;setPlaying(false);}
    function setScale(value){if(![report.display.gameScale,1].includes(value))throw new Error('Invalid scale');scale=value;$('scale').value=value;draw();}
    function setBackground(value){if(!Object.hasOwn(backgrounds,value))throw new Error('Invalid background');background=value;$('background').value=value;draw();}
    $('candidate').addEventListener('change',()=>setCandidate(Number($('candidate').value)));
    $('scale').addEventListener('change',()=>setScale(Number($('scale').value)));
    $('background').addEventListener('change',()=>setBackground($('background').value));
    $('play').addEventListener('click',()=>setPlaying(!playing));$('step').addEventListener('click',()=>setFrame(1-frame));
    document.addEventListener('visibilitychange',()=>{previous=null;elapsed=0;});
    function tick(now){
      if(playing&&!document.hidden&&previous!==null){elapsed+=now-previous;const steps=Math.floor(elapsed/600);if(steps){frame=(frame+steps)%2;elapsed%=600;draw();}}
      previous=now;requestAnimationFrame(tick);
    }
    globalThis.silverWolfIdlePoseReview={ready:true,setCandidate,setPlaying,setFrame,setScale,setBackground,
      getState(){return{selected,frame,playing,scale,background,drawRect:[24,24,768*scale,768*scale],source:report.candidates[selected].file,
        sources:records.map(record=>({file:record.file,size:record.size,sha256:record.sha256})),runtimeModified:false};}};
    for(const control of document.querySelectorAll('button,select'))control.disabled=false;
    draw();requestAnimationFrame(tick);
  }catch(error){$('error').textContent=error.message;$('status').textContent='审查包加载失败';console.error(error);}
})();
