exports.boot=async(chromium,file)=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1500,height:950}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,300)));
await p.goto('file://'+file);await p.waitForTimeout(3500);
try{await p.getByRole('button',{name:'Done'}).click({timeout:3000});}catch(e){}
await p.evaluate(()=>{const cv=document.getElementById('cv');cv.setPointerCapture=()=>{};cv.releasePointerCapture=()=>{};
 window.__ev=(t,x,y,o={})=>{const r=cv.getBoundingClientRect();cv.dispatchEvent(new PointerEvent(t,Object.assign({pointerId:7,pointerType:'mouse',bubbles:true,cancelable:true,clientX:r.left+x,clientY:r.top+y,button:0,buttons:t==='pointerup'?0:1},o)));};
 window.__drag=async(x0,y0,x1,y1,o={})=>{__ev('pointermove',x0,y0,{buttons:0});await new Promise(r=>setTimeout(r,60));__ev('pointerdown',x0,y0,o);for(let i=1;i<=8;i++){__ev('pointermove',x0+(x1-x0)*i/8,y0+(y1-y0)*i/8,o);await new Promise(r=>setTimeout(r,30));}await new Promise(r=>setTimeout(r,200));};
 window.__up=(x,y,o={})=>__ev('pointerup',x,y,o);});
return {b,p,errs};};
