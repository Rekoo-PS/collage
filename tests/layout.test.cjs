const test=require('node:test');
const assert=require('node:assert/strict');
const {arrange,cropRect}=require('../layout.js');
const {preview,movePhoto}=require('../layout.js');
test('all layout modes stay inside the print sheet without overlapping',()=>{
  for(const layoutMode of ['grid','masonry','mosaic'])for(const n of [1,2,7,40,76])for(const [width,height] of [[50,70],[70,50]]){
    const photos=Array.from({length:n},(_,i)=>({image:{width:i%3?1200:800,height:i%3?800:1200}}));
    const l=require('../layout.js').layoutFor(photos,{width,height,margin:1,gap:.3,min:.1,layoutMode});
    assert.ok(!l.error);assert.equal(l.positions.length,n);
    l.positions.forEach((p,i)=>{
      assert.ok(p.width>0&&p.height>0&&p.x>=1-1e-6&&p.y>=1-1e-6&&p.x+p.width<=width-1+1e-6&&p.y+p.height<=height-1+1e-6);
      l.positions.slice(i+1).forEach(q=>assert.ok(p.x+p.width<=q.x+1e-6||q.x+q.width<=p.x+1e-6||p.y+p.height<=q.y+1e-6||q.y+q.height<=p.y+1e-6));
    });
  }
});
test('rectangular crops keep aspect and stay within source at zoom and position extremes',()=>{
  for(const [w,h] of [[1200,800],[800,1200]])for(const aspect of [.4,1,2.5])for(const zoom of [1,4])for(const x of [0,1])for(const y of [0,1]){
    const r=cropRect(w,h,{x,y,zoom},aspect);assert.ok(Math.abs(r.width/r.height-aspect)<1e-10);
    assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=w+1e-8&&r.y+r.height<=h+1e-8);
  }
});
test('drag insertion shifts intermediate photos and keeps original crop objects',()=>{
  const items=Array.from({length:5},(_,i)=>({id:i,crop:{x:i/5,y:.5,zoom:2}}));
  const moved=movePhoto(items,4,1);
  assert.deepEqual(moved.map(p=>p.id),[0,4,1,2,3]);
  moved.forEach(p=>assert.equal(p.crop,items[p.id].crop));
  assert.deepEqual(movePhoto(items,1,4).map(p=>p.id),[0,2,3,4,1]);
  assert.deepEqual(items.map(p=>p.id),[0,1,2,3,4]);
});
test('raising minimum changes preview size and marks overflow without hiding it from state',()=>{
  const cfg={width:50,height:70,margin:1,gap:.3,min:5};
  const a=preview(40,cfg),b=preview(40,{...cfg,min:10});
  assert.ok(a.size<10);assert.equal(a.positions.length,40);
  assert.equal(b.size,10);assert.equal(b.positions.length,24);assert.equal(b.overflow,16);assert.equal(b.tooSmall,true);
  const c=preview(40,{...cfg,min:100});assert.equal(c.positions.length,0);assert.equal(c.overflow,40);
});
test('exact size mode reacts to smaller values and remains within margins',()=>{
  const cfg={width:50,height:70,margin:1,gap:.3,min:5,sizeMode:'exact'};
  for(const min of [3,5,7,10]){
    const l=preview(40,{...cfg,min});assert.equal(l.size,min);
    l.positions.forEach(p=>assert.ok(p.x>=1-1e-8&&p.y>=1-1e-8&&p.x+min<=49+1e-8&&p.y+min<=69+1e-8));
  }
});
test('40 photos on a 50 × 70 cm sheet fit the 5 cm minimum',()=>{
  const l=arrange(40,{width:50,height:70,margin:1,gap:.3,min:5});
  assert.equal(l.tooSmall,false);assert.equal(l.positions.length,40);assert.ok(l.size>=5);
});
test('layout stays inside margins, never overlaps, and maximizes uniform grid size',()=>{
  for(const [width,height] of [[50,70],[70,50],[10,10],[120,30]])for(const n of [1,2,7,40,101]){
    const cfg={width,height,margin:1,gap:.3,min:5},l=arrange(n,cfg);
    assert.equal(l.positions.length,n);
    l.positions.forEach((p,i)=>{
      assert.ok(p.x>=1-1e-8&&p.y>=1-1e-8&&p.x+l.size<=width-1+1e-8&&p.y+l.size<=height-1+1e-8);
      l.positions.slice(i+1).forEach(q=>assert.ok(Math.abs(p.x-q.x)>=l.size+.3-1e-8||Math.abs(p.y-q.y)>=l.size+.3-1e-8));
    });
    for(let c=1;c<=n;c++){const r=Math.ceil(n/c),s=Math.min((width-2-.3*(c-1))/c,(height-2-.3*(r-1))/r);assert.ok(l.size>=s-1e-8);}
  }
});
test('minimum and invalid settings',()=>{
  const cfg={width:10,height:10,margin:0,gap:0,min:5};
  assert.equal(arrange(4,cfg).tooSmall,false);assert.equal(arrange(5,cfg).tooSmall,true);assert.equal(arrange(5,cfg).capacity,4);
  assert.ok(arrange(1,{...cfg,width:NaN}).error);assert.ok(arrange(1,{...cfg,margin:6}).error);assert.equal(arrange(0,cfg).positions.length,0);
});
test('square crop stays within landscape and portrait sources at all extremes',()=>{
  for(const [w,h] of [[1200,800],[800,1200],[900,900]])for(const zoom of [1,2,4])for(const x of [0,.5,1])for(const y of [0,.5,1]){
    const r=cropRect(w,h,{x,y,zoom});assert.ok(r.x>=0&&r.y>=0&&r.x+r.side<=w&&r.y+r.side<=h);assert.equal(r.side,Math.min(w,h)/zoom);
  }
});
