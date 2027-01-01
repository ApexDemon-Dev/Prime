// Preview mode: used only until Supabase keys are added. Data stays in this browser.
const KEY='prime-preview';
let db={};try{db=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(db))}catch{}};
function from(t){let op='select',pay,f=[],one=false,ord;const o={select:()=>o,limit:()=>o,
 order(k,c){ord??=[k,c?.ascending===false?-1:1];return o},eq(k,v){f.push([k,v]);return o},
 single(){one=true;return o},maybeSingle(){one=true;return o},
 insert(p){op='insert';pay=p;return o},upsert(p){op='upsert';pay=p;return o},update(p){op='update';pay=p;return o},delete(){op='delete';return o},
 then(ok,no){const rows=db[t]??=[],m=r=>f.every(([k,v])=>r[k]===v);let data=null;
  if(op==='insert'||op==='upsert'){const a=[].concat(pay).map(r=>({id:crypto.randomUUID(),created_at:new Date().toISOString(),progress:0,...r}));db[t]=op==='upsert'?a:rows.concat(a);data=one?a[0]:a}
  else if(op==='delete'){if(t==='workouts'){const ids=rows.filter(m).map(r=>r.id);db.workout_sets=(db.workout_sets||[]).filter(s=>!ids.includes(s.workout_id))}db[t]=rows.filter(r=>!m(r))}
  else if(op==='update')rows.filter(m).forEach(r=>Object.assign(r,pay));
  else{data=rows.filter(m).map(r=>t==='workouts'?{...r,workout_sets:(db.workout_sets||[]).filter(s=>s.workout_id===r.id)}:{...r});if(ord)data.sort((a,b)=>String(a[ord[0]]).localeCompare(String(b[ord[0]]))*ord[1]);if(one)data=data[0]||null}
  if(op!=='select')save();return Promise.resolve({data,error:null}).then(ok,no)}};return o}
export const previewClient={from,
 rpc:async()=>{db={};save();return{error:null}},
 auth:{onAuthStateChange(cb){setTimeout(()=>cb('INITIAL_SESSION',{user:{id:'preview',email:'Preview mode (this browser only)'}}))},
  signOut:async o=>{o?location.reload():alert('Preview mode has no account to log out of.');return{error:null}},
  updateUser:async()=>({error:{message:'Passwords work after you connect Supabase.'}})}};
