window.LearningSheetAdmin=(()=>{
 const root=()=>document.getElementById('adminSubPane_learning_sheets');
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const button=(label,action,attrs='')=>`<button type="button" class="ds-button ds-button-secondary" data-sheet="${action}" ${attrs}>${label}</button>`;
 let generation=0,selected=null,downloading=false;
 const active=(g,token)=>g===generation&&token===state.token&&state.activeAdminSubTab==='learning_sheets';
 async function request(path,binary=false){
  const token=state.token,response=await fetch('/api/learning-sheet-admin'+path,{headers:{Authorization:'Bearer '+token}});
  if(token!==state.token)throw new Error('帳號已切換，請重新載入');
  if(!response.ok){const body=await response.json();throw new Error(body.detail||'學習單暫時無法讀取');}
  return binary?response.blob():response.json();
 }
 function header(title,back){return `<div class="sheet-admin-heading"><h2>${esc(title)}</h2>${back||''}</div>`;}
 async function render(title,back,fetchData,markup){
  const g=++generation,token=state.token;root().innerHTML=header(title,back)+'<p role="status">正在讀取資料…</p>';
  try{const data=await fetchData();if(active(g,token))root().innerHTML=header(title,back)+markup(data);}
  catch(error){if(active(g,token)){const p=document.createElement('p');p.setAttribute('role','alert');p.textContent=error.message;root().replaceChildren();root().innerHTML=header(title,back);root().appendChild(p);}}
 }
 function load(){
  selected=null;
  return render('學習單管理','',()=>request('/courses'),rows=>rows.length?`<div class="sheet-table-wrap"><table><thead><tr><th>課程編號</th><th>課程名稱</th><th>課程日期</th><th>課程時間</th><th>簽到時間</th><th>學習單代碼</th><th>操作</th></tr></thead><tbody>${rows.map(c=>`<tr><td>第 ${esc(c.id)} 堂</td><td>${esc(c.title)}</td><td>${esc(c.course_date)}</td><td>${esc(c.course_time)}</td><td>${esc(c.checkin_start)}–${esc(c.checkin_end)}</td><td>${esc(c.worksheet_code)}</td><td>${button('檢視','course',`data-course="${Number(c.id)}" data-title="${esc(c.title)}"`)}</td></tr>`).join('')}</tbody></table></div>`:'<p role="status">本學年度尚無設定學習單代碼的課程。</p>');
 }
 function responses(course){
  selected=course;
  return render(course.title,button('← 返回課程清單','courses'),()=>request(`/courses/${course.id}/responses`),rows=>rows.length?`<p>學習單填寫紀錄（${rows.length} 筆）</p><div class="sheet-table-wrap"><table><thead><tr><th>學員姓名</th><th>所屬分會／分團／童軍團</th><th>填寫日期時間</th><th>操作</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.unit_name||'未提供')}</td><td>${esc(r.updated_at)}</td><td>${button('檢視','student',`data-student="${Number(r.student_id)}"`)}</td></tr>`).join('')}</tbody></table></div>`:'<p role="status">這堂課目前尚無學員填答紀錄。</p>');
 }
 function detail(studentId){
  const course=selected;
  return render('學員學習單',button('← 返回填寫紀錄','responses'),()=>request(`/courses/${course.id}/responses/${studentId}`),r=>`<section class="sheet-record"><h3>${esc(course.title)}</h3><dl><div><dt>學員姓名</dt><dd>${esc(r.name)}</dd></div><div><dt>所屬分會／分團／童軍團</dt><dd>${esc(r.unit_name||'未提供')}</dd></div><div><dt>填寫日期時間</dt><dd>${esc(r.updated_at)}</dd></div><div><dt>首次送出時間</dt><dd>${esc(r.submitted_at)}</dd></div><div><dt>學習單代碼</dt><dd>${esc(r.worksheet_code)}</dd></div></dl>${button('匯出 Word','word',`data-student="${studentId}" data-name="${esc(r.name)}" data-unit="${esc(r.unit_name)}"`)}${r.sections.map(s=>`<section class="sheet-answer-group"><h3>${esc(s.title)}</h3><p>${esc(s.prompt)}</p>${s.questions.map(q=>`<h4>${esc(q.label)}</h4><p class="sheet-answer">${esc(q.answer)}</p>`).join('')}</section>`).join('')}</section>`);
 }
 document.addEventListener('click',async event=>{
  const target=event.target.closest('[data-sheet]');if(!target||!root().contains(target))return;
  switch(target.dataset.sheet){
   case 'courses':return load();
   case 'course':return responses({id:Number(target.dataset.course),title:target.dataset.title});
   case 'responses':return responses(selected);
   case 'student':return detail(Number(target.dataset.student));
   case 'word':{
    if(downloading)return;downloading=true;target.disabled=true;
    const course=selected,g=generation,token=state.token;
    try{
     const blob=await request(`/courses/${course.id}/responses/${Number(target.dataset.student)}/word`,true);
     if(!active(g,token))return;
     const stamp=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date()).replace(/\D/g,'');
     const filename=`學習單_第${course.id}堂_${target.dataset.name}_${target.dataset.unit}_${stamp}.docx`.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_');
     const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(error){if(active(g,token))showToast(error.message,'error');}
    finally{downloading=false;target.disabled=false;}
   }
  }
 });
 return {load};
})();
