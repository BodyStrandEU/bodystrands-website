import assert from 'node:assert/strict';
import test from 'node:test';
process.env.GITHUB_TOKEN = 'mock-only';
const {stageProductImage,commitProductImages,isStagedProductImages}=await import('../lib/github.ts');
let count=0, calls=[], current='head1', conflict=false;
const response=(data,status=200)=>Response.json(data,{status});
global.fetch=async (url, opt={})=>{
 const path=url.split('/git/')[1], body=opt.body ? JSON.parse(opt.body):null;
 calls.push({path, body, method:opt.method});
 if(path==='blobs') return response({sha:(++count).toString(16).padStart(40,'0')});
 if(path==='ref/heads/main') return response({object:{sha:current}});
 if(path.startsWith('commits/')) return response({tree:{sha:'tree-'+current}});
 if(path==='trees') return response({sha:'new-tree'});
 if(path==='commits') return response({sha:'new-commit'});
 if(path==='refs/heads/main') {
   if(conflict){conflict=false;current='head2';return response({},422);}
   return response({});
 }
 throw Error(path);
};
test('staged filenames unique and ordered batch one ref update',async()=>{
 const image=()=>new File([new Uint8Array([255,216,255,0])],'same name.jpg',{type:'image/jpeg'});
 const staged=await Promise.all([image(),image(),image()].map(stageProductImage));
 assert.equal(new Set(staged.map(x=>x.filename)).size,3);
 assert.ok(isStagedProductImages(staged));
 const result=await commitProductImages(staged);
 assert.deepEqual(result,staged.map(x=>'/images/products/'+x.filename));
 assert.equal(calls.filter(x=>x.path==='refs/heads/main').length,1);
 assert.deepEqual(calls.find(x=>x.path==='trees').body.tree.map(x=>x.sha),staged.map(x=>x.sha));
 assert.equal(calls.find(x=>x.path==='refs/heads/main').body.force,false);
 const prev=calls.length;
 await assert.rejects(()=>commitProductImages([{...staged[0], sha:'f'.repeat(40)}]));
 await assert.rejects(()=>commitProductImages([{...staged[0], filename: staged[1].filename}]));
 await assert.rejects(()=>commitProductImages([{...staged[0], expires:Date.now()-1}]));
 await assert.rejects(()=>stageProductImage(new File(['not a jpeg'],'fake.jpg',{type:'image/jpeg'})));
 await assert.rejects(()=>commitProductImages([{sha:staged[0].sha,filename:'../bad.jpg'}]));
 assert.equal(calls.length,prev);
 await assert.rejects(()=>stageProductImage(new File(['bad'],'no.exe')));
});
test('conflict revisits newer main',async()=>{
 calls=[]; conflict=true;
 const staged=[await stageProductImage(new File(['RIFF0000WEBP'],'photo.webp',{type:'image/webp'}))];
 await commitProductImages(staged);
 assert.equal(calls.filter(x=>x.path==='refs/heads/main').length,2);
 assert.deepEqual(calls.filter(x=>x.path==='trees').map(x=>x.body.base_tree),['tree-head1','tree-head2']);
 assert.deepEqual(calls.filter(x=>x.path==='commits').map(x=>x.body.parents[0]),['head1','head2']);
});
