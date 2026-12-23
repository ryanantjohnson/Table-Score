const {test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs');
const {JSDOM}=require('jsdom');
const read=name=>readFileSync('business/'+name,'utf8');
test('offline business preview can edit content, preview guest visibility, and preserve community score',()=>{
 const dom=new JSDOM(read('preview.html'),{runScripts:'outside-only',url:'https://preview.invalid/'});
 const w=dom.window,d=w.document,$=id=>d.getElementById(id);w.HTMLElement.prototype.scrollIntoView=function(){};
 try{w.eval(read('model.js'));w.eval(read('preview.js'));const nav=v=>d.querySelector(`[data-view="${v}"]`).click();const submit=f=>f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 assert.equal($('overview').hidden,false);assert.match($('metrics').textContent,/Sample/);nav('content');const f=$('postform'),fields=f.elements;fields.type.value='Announcement';fields.title.value='Test guest announcement';fields.body.value='<img src=x onerror=alert(1)> plain text';fields.start.value=w.TableRecBusinessModel.localDay();submit(f);
 assert.match($('postlist').textContent,/Test guest announcement/);nav('public');assert.match($('publicpage').textContent,/Test guest announcement/);assert(!d.querySelector('#publicpage img[src="x"]'));assert.doesNotMatch($('publicpage').textContent,/Friday live music/);
 nav('content');const post=[...$('postlist').querySelectorAll('article')].find(x=>x.textContent.includes('Test guest announcement'));post.querySelector('button:nth-child(2)').click();nav('public');assert.doesNotMatch($('publicpage').textContent,/Test guest announcement/);
 nav('profile');$('profileform').elements.bio.value='New fictional description';$('profileform').elements.accent.value='#295848';submit($('profileform'));assert.equal($('public').hidden,false);assert.match($('publicpage').textContent,/New fictional description/);assert.match($('publicpage').textContent,/not owner-editable/);assert.equal($('publicpage').querySelector('.guesthero').style.getPropertyValue('--accent'),'#295848');
 }finally{dom.window.close();}
});
