const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

test('worksheet download uses learner, unit and Taiwan export time with safe filename characters',async()=>{
 const pane={innerHTML:'',contains:()=>true},downloads=[];
 let click;
 const document={
  getElementById:()=>pane,
  addEventListener:(name,handler)=>{click=handler;},
  body:{appendChild:()=>{}},
  createElement:()=>({click(){downloads.push(this.download);},remove(){}})
 };
 const fixedDate=class extends Date{constructor(){super('2026-12-08T16:05:09Z');}};
 const record={name:'測試/學員',unit_name:'分會:一組',updated_at:'2026/12/01 10:00:00',sections:[]};
 const context={window:{},document,state:{token:'test',activeAdminSubTab:'learning_sheets'},Date:fixedDate,Intl,
  URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:()=>{}},setTimeout:fn=>fn(),
  showToast:message=>assert.fail(message),
  fetch:async url=>({ok:true,json:async()=>url.endsWith('/responses/7')?record:[],blob:async()=>({})})};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../app/static/js/learning-sheet-admin.js'),'utf8'),context);
 const action=async dataset=>click({target:{closest:()=>({dataset})}});
 await action({sheet:'course',course:'13',title:'第13堂'});
 await action({sheet:'student',student:'7'});
 await action({sheet:'word',student:'7',name:record.name,unit:record.unit_name});
 assert.deepEqual(downloads,['學習單_第13堂_測試_學員_分會_一組_20261209000509.docx']);
 assert.match(pane.innerHTML,/data-name="測試\/學員"/);
 assert.match(pane.innerHTML,/data-unit="分會:一組"/);
});
