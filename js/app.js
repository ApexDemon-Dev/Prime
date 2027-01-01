import { sb, configured } from './supabase.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const view = $('#view'), authEl = $('#auth'), shell = $('#shell'), menuBtn = $('#menuBtn');
let user = null, tick = null, recovery = false, seq = 0;

const msg = (el, t, ok) => { el.textContent = t; el.className = 'msg ' + (ok ? 'ok' : 'err'); };
const loading = () => { view.innerHTML = '<p class="muted">Loading…</p>'; const mine = seq; return () => mine !== seq; };
const retry = fn => { view.innerHTML = '<div class="card"><p class="err">Could not load your data. Check your connection and try again.</p><button class="btn primary" id="rt">Try again</button></div>'; $('#rt').onclick = fn; };

/* ---------- Auth ---------- */
function authView(mode = 'login') {
  shell.hidden = true; authEl.hidden = false;
  const t = { login: 'Log in', signup: 'Create account', forgot: 'Send reset link', reset: 'Save new password' }[mode];
  authEl.innerHTML = `<form class="card auth" novalidate><img src="assets/logo.png" alt="PRIME logo" class="logo-l"><h1>${t}</h1>
  ${mode !== 'reset' ? '<label>Email<input name="email" type="email" autocomplete="email" required></label>' : ''}
  ${mode !== 'forgot' ? `<label>${mode === 'reset' ? 'New password' : 'Password'} (8+ characters)<input name="password" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required></label>` : ''}
  <button class="btn primary" type="submit">${t}</button><p class="msg" role="status"></p>
  <p class="links">${mode === 'login' ? '<a href="#" data-m="signup">Create account</a> · <a href="#" data-m="forgot">Forgot password?</a>' : '<a href="#" data-m="login">Back to log in</a>'}</p></form>`;
  authEl.querySelectorAll('[data-m]').forEach(a => a.onclick = e => { e.preventDefault(); authView(a.dataset.m); });
  const f = $('form', authEl), m = $('.msg', f), b = $('button', f);
  f.onsubmit = async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    if (d.email !== undefined && !/^\S+@\S+\.\S+$/.test(d.email.trim())) return msg(m, 'Enter a valid email address.');
    if (d.password !== undefined && d.password.length < 8) return msg(m, 'Password must be at least 8 characters.');
    b.disabled = true; msg(m, 'Working…', true);
    let r;
    try {
      if (mode === 'login') r = await sb.auth.signInWithPassword({ email: d.email.trim(), password: d.password });
      else if (mode === 'signup') r = await sb.auth.signUp({ email: d.email.trim(), password: d.password });
      else if (mode === 'forgot') r = await sb.auth.resetPasswordForEmail(d.email.trim(), { redirectTo: location.origin + location.pathname });
      else r = await sb.auth.updateUser({ password: d.password });
    } catch (x) { r = { error: x }; }
    b.disabled = false;
    if (r.error) return msg(m, r.error.message || 'Something went wrong. Try again.');
    if (mode === 'reset') { recovery = false; route(); }
    else if (mode === 'signup' && !r.data.session) msg(m, 'Check your email to confirm your account, then log in.', true);
    else if (mode === 'forgot') msg(m, 'If that email has an account, a reset link is on its way.', true);
  };
}

/* ---------- Pages ---------- */
async function pHome() {
  const stale = loading();
  const [w, p, g, bl] = await Promise.all([
    sb.from('workouts').select('name,performed_on,duration_min').order('performed_on', { ascending: false }).limit(1000),
    sb.from('profiles').select('display_name').maybeSingle(),
    sb.from('goals').select('title,target,progress,unit').order('created_at', { ascending: false }).limit(4),
    sb.from('body_logs').select('kind,logged_on')]);
  if (stale()) return;
  if (w.error) return retry(pHome);
  const rows = w.data, now = new Date(), days = new Set(rows.map(r => r.performed_on));
  const back = n => { const d = new Date(now); d.setDate(d.getDate() - n); return d; };
  let streak = 0, i = days.has(ymd(now)) ? 0 : 1;
  while (days.has(ymd(back(i++)))) streak++;
  let best = 0, run = 0, prev = 0;
  [...days].sort().forEach(k => { const t = Date.parse(k); run = t - prev === 864e5 ? run + 1 : 1; prev = t; best = Math.max(best, run); });
  const month = rows.filter(r => r.performed_on.startsWith(ymd(now).slice(0, 7))), mins = month.reduce((a, r) => a + r.duration_min, 0);
  const monday = (now.getDay() + 6) % 7, wk = [...Array(monday + 1)].filter((_, n) => days.has(ymd(back(n)))).length;
  const xp = rows.length * 100, h = now.getHours();
  const last = planLibrary.findIndex(x => x.name === rows.find(r => planLibrary.some(q => q.name === r.name))?.name);
  const next = (last + 1) % 5, f = planLibrary[next];
  const week = [...Array(7)].map((_, n) => { const d = back(6 - n), k = ymd(d); return { l: d.toLocaleDateString(undefined, { weekday: 'short' }), m: rows.filter(r => r.performed_on === k).reduce((a, r) => a + r.duration_min, 0) }; });
  const max = Math.max(30, ...week.map(x => x.m));
  const water = (bl.data || []).filter(x => x.kind === 'water' && x.logged_on === ymd(now)).length;
  const cal = [...Array(7)].map((_, n) => { const d = back(monday - n), k = ymd(d); return { d, k, m: rows.filter(r => r.performed_on === k).reduce((a, r) => a + r.duration_min, 0) }; });
  const total = cal.reduce((a, x) => a + x.m, 0), top = Math.max(30, ...cal.map(x => x.m)), nm = esc(p.data?.display_name || 'athlete');
  const short = (d, o) => d.toLocaleDateString('en-US', o);
  const line = (icon, v, l, pc, to) => `<a class="mrow" href="#/${to}"><i>${icon}</i><span><b>${v}</b><small>${l}</small></span><em class="ring" style="--p:${Math.min(100, Math.round(pc))}"><b>${Math.min(100, Math.round(pc))}%</b></em></a>`;
  const phone = `<div class="m">
  <header><a class="av" href="#/settings" aria-label="Profile settings">${nm[0].toUpperCase()}</a><p>PRIME<strong>Get ready 🔥</strong></p><a class="av" href="#/achievements" aria-label="Achievements">🏆</a></header>
  <div class="next"><i>🏋️</i><p><b>${esc(f.name)}</b><small>${esc(f.focus)}</small></p><button data-plan="${next}">Start</button></div>
  <a class="days" href="#/calendar">${cal.map(x => `<span class="${x.k === ymd(now) ? 'now' : x.m ? 'did' : ''}">${short(x.d, { weekday: 'short' })}<b>${x.d.getDate()}</b></span>`).join('')}</a>
  <a class="hcard" href="#/history"><span class="tag">${wk} of 5 days</span><div><p>Training time<strong>${total} min</strong><small>this week</small></p><div class="pills">${cal.map(x => `<span><i style="height:${18 + x.m / top * 62}px"></i>${short(x.d, { weekday: 'narrow' })}</span>`).join('')}</div></div></a>
  ${line('⏱️', week[6].m + ' min', 'Trained today', week[6].m / 45 * 100, 'log')}${line('💧', water + ' glasses', 'Water today (goal 8)', water / 8 * 100, 'nutrition')}
  </div>`;
  const stat = (l, v, sub) => `<div class="card"><span>${l}</span><b>${v}</b><small>${sub}</small></div>`;
  view.innerHTML = phone + `<form id="find" role="search"><input type="search" name="q" placeholder="Search exercises" aria-label="Search exercises"></form>
  <div class="dash"><div>
  <section class="hero card"><p>Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'},</p><h1>${esc(p.data?.display_name || 'athlete')}</h1><p>Small steps every day lead to big results.</p><p class="chips"><span>${streak} day streak</span><span>Level ${Math.floor(xp / 500) + 1}, ${xp % 500} / 500 XP</span></p></section>
  <section class="stats"><div class="card"><span>This week</span><div class="ring" style="--p:${Math.min(100, wk * 20)}"><b>${wk}/5</b></div></div>${stat('Workouts', month.length, 'this month')}${stat('Streak', streak + 'd', 'best ' + best + 'd')}${stat('Time', `${Math.floor(mins / 60)}h ${mins % 60}m`, 'this month')}</section>
  <section class="card"><h2>Minutes trained, last 7 days</h2><div class="bars">${week.map(x => `<div><small>${x.m}</small><i style="height:${x.m / max * 70}%"></i><small>${x.l}</small></div>`).join('')}</div></section>
  <section class="card"><h2>Workout plans</h2><div class="stats">${planLibrary.slice(0, 5).map((x, n) => `<div class="plan"><b>${esc(x.name)}</b><small>${esc(x.focus)}</small><button class="btn" data-plan="${n}">Start</button></div>`).join('')}</div></section>
  </div><aside>
  <section class="card focus"><h2>Up next</h2><h3>${esc(f.name)}</h3><p class="muted">${esc(f.focus)}</p><button class="btn primary" data-plan="${next}">Start workout</button></section>
  <section class="card"><h2>Quick actions</h2><div class="quick"><a class="btn" href="#/log">Log workout</a><a class="btn" href="#/exercises">Exercises</a><a class="btn" href="#/goals">Set a goal</a><a class="btn" href="#/timer">Rest timer</a></div></section>
  <section class="card"><h2>Current goals</h2>${g.error ? '<p class="err">Goals could not load.</p>' : g.data.map(x => `<p class="row"><span>${esc(x.title)}</span><span class="muted">${x.progress}/${x.target} ${esc(x.unit)}</span></p><progress value="${x.progress}" max="${x.target}"></progress>`).join('') || '<p class="muted">No goals yet. <a href="#/goals">Create one</a></p>'}</section>
  <section class="card"><h2>Recent activity</h2>${rows.slice(0, 5).map(r => `<p class="row"><span>${esc(r.name)}</span><span class="muted">${esc(r.performed_on)}, ${r.duration_min} min</span></p>`).join('') || '<p class="muted">Nothing logged yet.</p>'}</section>
  </aside></div>`;
  view.querySelectorAll('[data-plan]').forEach(x => x.onclick = () => { sessionStorage.setItem('prime-plan-index', x.dataset.plan); location.hash = '#/session'; });
  $('#find').onsubmit = e => { e.preventDefault(); sessionStorage.setItem('prime-q', e.target.q.value); location.hash = '#/exercises'; };
}

function pLog() {
  const t = ymd(new Date());
  view.innerHTML = `<h1>Log workout</h1><form class="card" id="lf" novalidate>
  <label>Workout name<input name="name" maxlength="80" required></label>
  <label>Date<input name="date" type="date" value="${t}" max="${t}" required></label>
  <label>Duration (minutes)<input name="dur" type="number" min="1" max="600" required></label>
  <fieldset><legend>Exercises (optional)</legend><div id="ex"></div><button type="button" class="btn" id="addEx">Add exercise</button></fieldset>
  <label>Notes<textarea name="notes" maxlength="500" rows="3"></textarea></label>
  <button class="btn primary" type="submit">Save workout</button><p class="msg" role="status"></p></form>`;
  const ex = $('#ex');
  const add = () => {
    const r = document.createElement('div'); r.className = 'exrow';
    r.innerHTML = '<input placeholder="Exercise" maxlength="80" aria-label="Exercise name"><input type="number" min="1" max="50" placeholder="Sets" aria-label="Sets"><input type="number" min="1" max="1000" placeholder="Reps" aria-label="Reps"><button type="button" class="btn" aria-label="Remove exercise">✕</button>';
    $('button', r).onclick = () => r.remove(); ex.append(r);
  };
  $('#addEx').onclick = add; add();
  const f = $('#lf'), m = $('.msg', f);
  f.onsubmit = async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)), name = d.name.trim(), dur = Number(d.dur);
    if (!name) return msg(m, 'Give your workout a name.');
    if (!d.date || d.date > ymd(new Date())) return msg(m, 'Pick today or an earlier date.');
    if (!Number.isInteger(dur) || dur < 1 || dur > 600) return msg(m, 'Duration must be a whole number from 1 to 600 minutes.');
    const sets = [];
    for (const r of ex.children) {
      const [a, b, c] = r.querySelectorAll('input'), n = a.value.trim();
      if (!n && !b.value && !c.value) continue;
      const s = Number(b.value), p = Number(c.value);
      if (!n || !Number.isInteger(s) || s < 1 || s > 50 || !Number.isInteger(p) || p < 1 || p > 1000) return msg(m, 'Each exercise needs a name, sets (1–50) and reps (1–1000). Remove empty rows.');
      sets.push({ exercise: n, sets: s, reps: p });
    }
    const btn = $('button[type=submit]', f); btn.disabled = true; msg(m, 'Saving…', true);
    const w = await sb.from('workouts').insert({ name, performed_on: d.date, duration_min: dur, notes: d.notes.trim() || null }).select('id').single();
    if (w.error) { btn.disabled = false; return msg(m, 'Could not save: ' + w.error.message); }
    if (sets.length) {
      const s = await sb.from('workout_sets').insert(sets.map(x => ({ ...x, workout_id: w.data.id })));
      if (s.error) { await sb.from('workouts').delete().eq('id', w.data.id); btn.disabled = false; return msg(m, 'Could not save exercises: ' + s.error.message); }
    }
    location.hash = '#/history';
  };
}

async function pHistory() {
  const stale = loading();
  const r = await sb.from('workouts').select('id,name,performed_on,duration_min,notes,workout_sets(exercise,sets,reps)').order('performed_on', { ascending: false }).order('created_at', { ascending: false }).limit(200);
  if(stale())return;if (r.error) return retry(pHistory);
  view.innerHTML = '<h1>History</h1>' + (r.data.length ? r.data.map(w => `<article class="card"><div class="row"><b>${esc(w.name)}</b><span class="muted">${esc(w.performed_on)} · ${w.duration_min} min</span></div>${w.workout_sets.map(s => `<p class="muted">${esc(s.exercise)}: ${s.sets} × ${s.reps}</p>`).join('')}${w.notes ? `<p>${esc(w.notes)}</p>` : ''}<button class="btn" data-del="${esc(w.id)}">Delete workout</button></article>`).join('') : '<div class="card"><p class="muted">No workouts yet.</p><a class="btn primary" href="#/log">Log your first workout</a></div>');
  view.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('Delete this workout?')) return;
    b.disabled = true;
    const d = await sb.from('workouts').delete().eq('id', b.dataset.del);
    if (d.error) { b.disabled = false; alert('Could not delete: ' + d.error.message); } else pHistory();
  });
}

function pTimer() {
  let total = 90, left = 90, run = false;
  view.innerHTML = `<h1>Rest timer</h1><div class="card"><div id="t" class="big" role="timer">1:30</div>
  <label>Rest length (seconds, 5–600)<input id="secs" type="number" min="5" max="600" value="90"></label>
  <div class="btns"><button class="btn primary" id="go">Start</button><button class="btn" id="rs">Reset</button></div><p class="msg" id="tm" role="status"></p></div>`;
  const t = $('#t'), go = $('#go'), tm = $('#tm'), secs = $('#secs');
  const show = () => { t.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; };
  const stop = () => { clearInterval(tick); run = false; };
  const label = () => { go.textContent = run ? 'Pause' : (left < total && left > 0 ? 'Resume' : 'Start'); };
  go.onclick = () => {
    if (run) { stop(); label(); return; }
    if (left <= 0) left = total;
    const end = Date.now() + left * 1000; run = true; tm.textContent = ''; label();
    tick = setInterval(() => {
      left = Math.max(0, Math.ceil((end - Date.now()) / 1000)); show();
      if (left === 0) { stop(); label(); msg(tm, 'Rest over. Time for the next set.', true); navigator.vibrate?.([200, 100, 200]); }
    }, 250);
  };
  $('#rs').onclick = () => { stop(); left = total; tm.textContent = ''; show(); label(); };
  secs.onchange = () => { const v = Math.min(600, Math.max(5, Math.round(Number(secs.value)) || 90)); secs.value = v; stop(); total = left = v; show(); label(); };
}

async function pSettings() {
  const stale = loading();
  const p = await sb.from('profiles').select('display_name').maybeSingle();
  if(stale())return;if (p.error) return retry(pSettings);
  view.innerHTML = `<h1>Settings</h1>
  <form class="card" id="pf"><h2>Profile</h2><label>Display name<input name="n" maxlength="40" value="${esc(p.data?.display_name || '')}"></label><button class="btn primary">Save profile</button><p class="msg" role="status"></p></form>
  <form class="card" id="pw"><h2>Change password</h2><label>New password (8+ characters)<input name="p" type="password" autocomplete="new-password"></label><button class="btn primary">Update password</button><p class="msg" role="status"></p></form>
  <section class="card"><h2>Your data</h2><p class="muted">Signed in as ${esc(user.email)}</p><div class="btns"><button class="btn" id="ex">Export my data</button><button class="btn" id="lo">Log out</button></div><p class="msg" id="em" role="status"></p></section>
  <section class="card danger"><h2>Delete account</h2><p class="muted">Permanently deletes your account and every workout. This can't be undone.</p><button class="btn" id="del">Delete my account</button></section>`;
  const pf = $('#pf');
  pf.onsubmit = async e => {
    e.preventDefault(); const m = $('.msg', pf);
    const r = await sb.from('profiles').upsert({ id: user.id, display_name: new FormData(pf).get('n').trim() || null });
    r.error ? msg(m, 'Could not save: ' + r.error.message) : msg(m, 'Profile saved.', true);
  };
  const pw = $('#pw');
  pw.onsubmit = async e => {
    e.preventDefault(); const m = $('.msg', pw), v = new FormData(pw).get('p');
    if (v.length < 8) return msg(m, 'Password must be at least 8 characters.');
    const r = await sb.auth.updateUser({ password: v });
    if (r.error) return msg(m, r.error.message);
    pw.reset(); msg(m, 'Password updated.', true);
  };
  const em = $('#em');
  $('#ex').onclick = async () => {
    const [w, pr, gl, bl] = await Promise.all([sb.from('workouts').select('*,workout_sets(*)'), sb.from('profiles').select('*').maybeSingle(), sb.from('goals').select('*'), sb.from('body_logs').select('*')]);
    if (w.error || gl.error) return msg(em, 'Export failed: ' + (w.error || gl.error).message);
    const url = URL.createObjectURL(new Blob([JSON.stringify({ exported_at: new Date().toISOString(), profile: pr.data, workouts: w.data, goals: gl.data, logs: bl.data || [] }, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'prime-data.json' }); a.click(); URL.revokeObjectURL(url);
    msg(em, 'Export downloaded.', true);
  };
  $('#lo').onclick = () => sb.auth.signOut();
  $('#del').onclick = async () => {
    if (prompt('Type DELETE to permanently delete your account and data.') !== 'DELETE') return;
    const r = await sb.rpc('delete_my_account');
    if (r.error) return msg(em, 'Could not delete account: ' + r.error.message);
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    user = null; route();
  };
}


/* ---------- Extended fitness features ---------- */
const planLibrary = [
 {name:'Push Day',level:'Beginner',focus:'Chest · Shoulders · Triceps',items:[['Push-ups',3,8],['Incline push-ups',3,10],['Pike push-ups',2,6],['Bench/chair dips',2,8]]},
 {name:'Pull Day',level:'Beginner',focus:'Back · Biceps',items:[['Scapular pulls',3,8],['Backpack rows',3,10],['Reverse snow angels',2,12],['Biceps curls (backpack)',2,10]]},
 {name:'Leg Day',level:'Beginner',focus:'Quads · Hamstrings · Glutes',items:[['Bodyweight squats',3,12],['Reverse lunges',3,8],['Glute bridges',3,12],['Calf raises',3,15]]},
 {name:'Core Builder',level:'Beginner',focus:'Core · Stability',items:[['Dead bug',3,8],['Plank (seconds as reps)',3,20],['Bird dog',3,8],['Reverse crunch',2,10]]},
 {name:'Full Body',level:'Beginner',focus:'Full body · Foundation',items:[['Bodyweight squats',3,12],['Push-ups',3,8],['Backpack rows',3,10],['Glute bridges',2,12],['Plank (seconds as reps)',2,20]]},
 {name:'Mobility & Recovery',level:'Easy',focus:'Mobility · Recovery',items:[['Cat-cow',2,10],['World’s greatest stretch',2,5],['Hip flexor stretch (seconds)',2,30],['Wall slides',2,10]]}
];
const exerciseLibrary = [
 ['Push-ups','Chest, triceps','Beginner','None','Keep body in a straight line; lower with control.'],
 ['Incline push-ups','Chest, triceps','Beginner','Bench or sturdy surface','Use a stable surface and keep your body aligned.'],
 ['Pike push-ups','Shoulders, triceps','Intermediate','None','Keep hips high and lower your head between your hands.'],
 ['Bodyweight squats','Quads, glutes','Beginner','None','Keep feet planted and knees tracking in line with toes.'],
 ['Reverse lunges','Quads, glutes','Beginner','None','Step back under control and keep the front foot planted.'],
 ['Glute bridges','Glutes, hamstrings','Beginner','None','Lift hips without over-arching your lower back.'],
 ['Plank','Core','Beginner','None','Keep hips level and breathe normally.'],
 ['Dead bug','Core','Beginner','None','Move slowly while keeping your lower back controlled.'],
 ['Backpack rows','Back, biceps','Beginner','Loaded backpack','Use a secure, light load and pull without jerking.'],
 ['Scapular pulls','Back, shoulders','Beginner','Pull-up bar optional','Move shoulder blades smoothly; use a safe setup.'],
 ['Calf raises','Calves','Beginner','None','Rise slowly and pause briefly at the top.'],
 ['Bird dog','Core, back','Beginner','None','Reach opposite arm and leg without rotating your hips.'],
 ['Reverse snow angels','Upper back, shoulders','Beginner','None','Move slowly and stay within a comfortable range.'],
 ['Cat-cow','Spine mobility','Easy','None','Move gently with your breathing; do not force range.'],
 ['Wall slides','Shoulders, upper back','Easy','Wall','Keep movements comfortable and controlled.']
];
function pPlans() {
 view.innerHTML = `<h1>Workout plans</h1><p class="muted">Choose a simple bodyweight-friendly session. Adjust reps to your current ability and rest when needed.</p><div class="stats">${planLibrary.map((p,i)=>`<article class="card"><p class="muted">${esc(p.level)} · ${p.items.length} exercises</p><h2>${esc(p.name)}</h2><p>${esc(p.focus)}</p><p class="muted">${p.items.map(x=>esc(x[0])).join(' · ')}</p><button class="btn primary" data-plan="${i}">Start this plan</button></article>`).join('')}</div>`;
 view.querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>{sessionStorage.setItem('prime-plan-index',b.dataset.plan);location.hash='#/session';});
}
function pExercises() {
 view.innerHTML = `<h1>Exercise library</h1><div class="card"><label>Search exercises<input id="exSearch" type="search" placeholder="Search by exercise or muscle group"></label><label>Difficulty<select id="exLevel"><option value="">All levels</option><option>Beginner</option><option>Intermediate</option><option>Easy</option></select></label></div><div id="exList"></div>`;
 const draw=()=>{const q=$('#exSearch').value.toLowerCase(),lev=$('#exLevel').value;const rows=exerciseLibrary.filter(x=>(!lev||x[2]===lev)&&x.join(' ').toLowerCase().includes(q));$('#exList').innerHTML=rows.length?rows.map(x=>`<article class="card"><div class="row"><h2>${esc(x[0])}</h2><span class="muted">${esc(x[2])}</span></div><p><b>Target muscles:</b> ${esc(x[1])}</p><p><b>Equipment:</b> ${esc(x[3])}</p><p class="muted">${esc(x[4])}</p></article>`).join(''):'<div class="card muted">No exercises match your search.</div>';};
 $('#exSearch').value=sessionStorage.getItem('prime-q')||'';sessionStorage.removeItem('prime-q');$('#exSearch').oninput=draw;$('#exLevel').onchange=draw;draw();
}
function pSession() {
 const ix=Number(sessionStorage.getItem('prime-plan-index')||0),plan=planLibrary[ix]||planLibrary[0];
 let items=plan.items.map(x=>({exercise:x[0],sets:x[1],reps:x[2]})), started=Date.now();
 view.innerHTML=`<div class="row"><div><h1>${esc(plan.name)}</h1><p class="muted">${esc(plan.focus)}</p></div><a class="btn" href="#/plans">Change plan</a></div><p class="muted">Edit sets and reps to suit your ability. Stop if you feel pain or dizziness.</p><form id="sessionForm"><div id="sessionRows"></div><button type="button" class="btn" id="sessionAdd">Add exercise</button><div class="card"><label>Workout notes<textarea id="sessionNotes" rows="2" maxlength="500"></textarea></label><button class="btn primary" type="submit">Complete & save workout</button><p class="msg" id="sessionMsg" role="status"></p></div></form>`;
 const sync=()=>{items=items.map((x,i)=>({exercise:$(`[data-name="${i}"]`).value,sets:$(`[data-sets="${i}"]`).value,reps:$(`[data-reps="${i}"]`).value}));};
 const draw=()=>{$('#sessionRows').innerHTML=items.map((x,i)=>`<article class="card"><div class="row"><h2>${esc(x.exercise)}</h2><button type="button" class="btn" data-remove="${i}">Remove</button></div><label>Exercise<input data-name="${i}" maxlength="80" value="${esc(x.exercise)}" required></label><div class="stats"><label>Sets<input data-sets="${i}" type="number" min="1" max="50" value="${x.sets}" required></label><label>Reps / seconds<input data-reps="${i}" type="number" min="1" max="1000" value="${x.reps}" required></label></div></article>`).join('');$('#sessionRows').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{sync();items.splice(Number(b.dataset.remove),1);draw();});};
 draw();$('#sessionAdd').onclick=()=>{sync();items.push({exercise:'',sets:3,reps:8});draw();};
 $('#sessionForm').onsubmit=async e=>{e.preventDefault();const m=$('#sessionMsg'),btn=$('button[type=submit]',e.currentTarget);items=items.map((x,i)=>({exercise:$(`[data-name="${i}"]`).value.trim(),sets:Number($(`[data-sets="${i}"]`).value),reps:Number($(`[data-reps="${i}"]`).value)}));if(!items.length||items.some(x=>!x.exercise||!Number.isInteger(x.sets)||x.sets<1||x.sets>50||!Number.isInteger(x.reps)||x.reps<1||x.reps>1000))return msg(m,'Add valid exercises, sets, and reps.');btn.disabled=true;msg(m,'Saving workout…',true);const dur=Math.min(600,Math.max(1,Math.round((Date.now()-started)/60000)));const w=await sb.from('workouts').insert({name:plan.name,performed_on:ymd(new Date()),duration_min:dur,notes:$('#sessionNotes').value.trim()||null}).select('id').single();if(w.error){btn.disabled=false;return msg(m,'Could not save: '+w.error.message);}const r=await sb.from('workout_sets').insert(items.map(x=>({...x,workout_id:w.data.id})));if(r.error){await sb.from('workouts').delete().eq('id',w.data.id);btn.disabled=false;return msg(m,'Could not save exercises: '+r.error.message);}sessionStorage.removeItem('prime-plan-index');location.hash='#/history';};
}
async function pGoals() {
 const stale = loading();const r=await sb.from('goals').select('*').order('created_at',{ascending:false});if(stale())return;if(r.error)return retry(pGoals);
 view.innerHTML=`<h1>Fitness goals</h1><form class="card" id="goalForm"><label>Goal name<input name="title" maxlength="100" required placeholder="e.g. Complete 3 workouts this week"></label><label>Target number<input name="target" type="number" min="1" max="100000" value="3" required></label><label>Unit<input name="unit" maxlength="24" value="workouts" required></label><button class="btn primary">Create goal</button><p class="msg" role="status"></p></form><div id="goalList"></div>`;
 const draw=()=>{$('#goalList').innerHTML=r.data.length?r.data.map(g=>`<article class="card"><div class="row"><h2>${esc(g.title)}</h2><button class="btn" data-gdel="${g.id}">Delete</button></div><p>${g.progress}/${g.target} ${esc(g.unit)}</p><progress value="${g.progress}" max="${g.target}" style="width:100%"></progress><div class="btns"><button class="btn" data-gminus="${g.id}">−</button><button class="btn" data-gplus="${g.id}">+1 progress</button></div></article>`).join(''):'<div class="card muted">No goals yet. Create your first goal above.</div>';$('#goalList').querySelectorAll('[data-gdel]').forEach(b=>b.onclick=async()=>{const x=await sb.from('goals').delete().eq('id',b.dataset.gdel);if(x.error)return alert('Could not delete goal: '+x.error.message);pGoals();});$('#goalList').querySelectorAll('[data-gplus],[data-gminus]').forEach(b=>b.onclick=async()=>{const g=r.data.find(x=>x.id===b.dataset.gplus||x.id===b.dataset.gminus);const progress=Math.max(0,Math.min(g.target,g.progress+(b.dataset.gplus?1:-1)));const x=await sb.from('goals').update({progress}).eq('id',g.id);if(x.error)return alert('Could not update goal: '+x.error.message);pGoals();});};
 draw();const f=$('#goalForm');f.onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(f)),m=$('.msg',f),target=Number(d.target);if(!d.title.trim()||!Number.isInteger(target)||target<1)return msg(m,'Enter a goal and valid target.');const x=await sb.from('goals').insert({title:d.title.trim(),target,unit:d.unit.trim()||'times',progress:0});if(x.error)return msg(m,'Could not save goal: '+x.error.message);pGoals();};
}
async function pAchievements() {
 const stale = loading();const r=await sb.from('workouts').select('id,performed_on,duration_min').order('performed_on',{ascending:false}).limit(1000);if(stale())return;if(r.error)return retry(pAchievements);
 const rows=r.data,days=new Set(rows.map(x=>x.performed_on)),totalMin=rows.reduce((a,x)=>a+x.duration_min,0),streakTargets=[1,3,7,14,30],badges=[['First Rep',rows.length>=1,'Log your first workout'],['Getting Consistent',rows.length>=5,'Complete 5 workouts'],['Ten Strong',rows.length>=10,'Complete 10 workouts'],['Hour of Power',totalMin>=60,'Train for 60 total minutes'],['Week Warrior',streakTargets.some(n=>n>=7&&rows.length>=7),'Log at least 7 workouts'],['Three-Day Streak',(()=>{let d=new Date(),n=0;if(!days.has(ymd(d)))d.setDate(d.getDate()-1);while(days.has(ymd(d))){n++;d.setDate(d.getDate()-1);}return n>=3;})(),'Train on 3 consecutive days']];
 view.innerHTML=`<h1>Achievements</h1><div class="stats"><div class="card"><span>Total workouts</span><b>${rows.length}</b></div><div class="card"><span>Total training time</span><b>${Math.floor(totalMin/60)}h ${totalMin%60}m</b></div><div class="card"><span>XP earned</span><b>${rows.length*100}</b></div><div class="card"><span>Level</span><b>${Math.floor(rows.length*100/500)+1}</b></div></div><div class="stats">${badges.map(b=>`<article class="card"><div style="font-size:1.8rem">${b[1]?'🏆':'🔒'}</div><h2>${esc(b[0])}</h2><p class="muted">${esc(b[2])}</p><b>${b[1]?'Unlocked':'Locked'}</b></article>`).join('')}</div><p class="muted">XP is calculated as 100 per saved workout. Badges are based on your saved workout records.</p>`;
}
async function pCalendar() {
 const stale = loading();const r=await sb.from('workouts').select('id,name,performed_on,duration_min').order('performed_on',{ascending:false}).limit(1000);if(stale())return;if(r.error)return retry(pCalendar);
 const today=new Date(),month=new Date(today.getFullYear(),today.getMonth(),1),first=month.getDay(),n=new Date(today.getFullYear(),today.getMonth()+1,0).getDate(),by={};r.data.forEach(w=>(by[w.performed_on]??=[]).push(w));
 view.innerHTML=`<h1>Workout calendar</h1><div class="card"><div class="row"><button class="btn" id="prevMonth">← Previous</button><h2>${month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h2><button class="btn" id="nextMonth">Next →</button></div><div class="calgrid">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>`<b>${x}</b>`).join('')}${Array.from({length:first},()=>'<span></span>').join('')}${Array.from({length:n},(_,i)=>{const day=i+1,k=`${month.getFullYear()}-${String(month.getMonth()+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;return `<button class="calday ${by[k]?'has-workout':''}" data-date="${k}">${day}${by[k]?`<small>${by[k].length} workout${by[k].length>1?'s':''}</small>`:''}</button>`;}).join('')}</div></div><div id="dayWorkouts"></div>`;
 let offset=0;const redraw=()=>{const d=new Date(today.getFullYear(),today.getMonth()+offset,1),f=d.getDay(),count=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();view.querySelector('h2').textContent=d.toLocaleDateString(undefined,{month:'long',year:'numeric'});const cal=$('.calgrid');cal.innerHTML=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>`<b>${x}</b>`).join('')+Array.from({length:f},()=>'<span></span>').join('')+Array.from({length:count},(_,i)=>{const day=i+1,k=ymd(new Date(d.getFullYear(),d.getMonth(),day));return `<button class="calday ${by[k]?'has-workout':''}" data-date="${k}">${day}${by[k]?`<small>${by[k].length} workout${by[k].length>1?'s':''}</small>`:''}</button>`;}).join('');cal.querySelectorAll('[data-date]').forEach(b=>b.onclick=()=>{$('#dayWorkouts').innerHTML=`<div class="card"><h2>${esc(b.dataset.date)}</h2>${(by[b.dataset.date]||[]).map(w=>`<p>${esc(w.name)} · ${w.duration_min} min</p>`).join('')||'<p class="muted">No workouts logged on this day.</p>'}</div>`;});};
 $('#prevMonth').onclick=()=>{offset--;redraw();};$('#nextMonth').onclick=()=>{offset++;redraw();};redraw();
}

/* ---------- Router + menu ---------- */
const logForm = (id, html) => `<form class="card" id="${id}">${html}<button class="btn primary">Save</button><p class="msg" role="status"></p></form>`;
async function logPage(fn, title, kinds, top) {
  const stale = loading();
  const r = await sb.from('body_logs').select('*').order('logged_on', { ascending: false }).limit(200);
  if (stale()) return;
  if (r.error) { view.innerHTML = `<h1>${title}</h1><p class="err card">Could not load. If you connected Supabase, run db/002_logs.sql first.</p>`; return; }
  const list = r.data.filter(x => kinds.includes(x.kind));
  view.innerHTML = `<h1>${title}</h1>${top(list)}<section class="card"><h2>Entries</h2>${list.map(x => `<p class="row"><span>${esc(x.logged_on)}: ${x.kind === 'weight' ? Number(x.value) + ' kg' : x.kind === 'water' ? 'Glass of water' : esc(x.note)}</span><button class="btn" data-x="${x.id}">Delete</button></p>`).join('') || '<p class="muted">Nothing logged yet.</p>'}</section>`;
  const done = async q => { const { error } = await q; if (error) alert(error.message); else if (!stale()) fn(); };
  const add = row => done(sb.from('body_logs').insert({ logged_on: ymd(new Date()), ...row }));
  view.querySelectorAll('[data-x]').forEach(b => b.onclick = () => done(sb.from('body_logs').delete().eq('id', b.dataset.x)));
  const w = $('#wf'), m = $('#mf'), g = $('#water');
  if (w) w.onsubmit = e => { e.preventDefault(); add({ kind: 'weight', value: Number(w.kg.value) }); };
  if (m) m.onsubmit = e => { e.preventDefault(); if (m.note.value.trim()) add({ kind: 'meal', note: m.note.value.trim() }); };
  if (g) g.onclick = () => add({ kind: 'water', value: 1 });
}
const pProgress = () => logPage(pProgress, 'Progress', ['weight'], list => { const last = list.slice(0, 10).reverse(), max = Math.max(...last.map(x => x.value), 1);
  return logForm('wf', '<label>Weight (kg)<input name="kg" type="number" min="20" max="300" step="0.1" required></label>') + (last.length ? `<section class="card"><h2>Weight, last ${last.length} entries</h2><div class="bars">${last.map(x => `<div><small>${Number(x.value)}</small><i style="height:${x.value / max * 70}%"></i><small>${esc(x.logged_on.slice(5))}</small></div>`).join('')}</div></section>` : ''); });
const pNutrition = () => logPage(pNutrition, 'Nutrition', ['meal', 'water'], list => `<section class="card"><h2>Water today: ${list.filter(x => x.kind === 'water' && x.logged_on === ymd(new Date())).length} glasses</h2><button class="btn primary" id="water">Add a glass</button></section>` + logForm('mf', '<label>What did you eat?<input name="note" maxlength="200" required></label>'));

const pages = { progress: pProgress, nutrition: pNutrition, home: pHome, log: pLog, history: pHistory, plans: pPlans, session: pSession, exercises: pExercises, goals: pGoals, achievements: pAchievements, calendar: pCalendar, timer: pTimer, settings: pSettings };
const setMenu = o => { document.body.classList.toggle('menu-open', o); menuBtn.setAttribute('aria-expanded', String(o)); };

function route() {
  clearInterval(tick); seq++;
  if (!user) return authView('login');
  if (recovery) return authView('reset');
  authEl.hidden = true; shell.hidden = false;
  const name = (location.hash.match(/^#\/(\w+)/) || [])[1], key = pages[name] ? name : 'home';
  if (!pages[name]) window.history.replaceState(null, '', '#/home');
  document.querySelectorAll('#nav a, #tabs a').forEach(a => a.classList.toggle('on', a.dataset.r === key));
  setMenu(false); pages[key](); view.focus({ preventScroll: true });
}

const icons = { more:'M4 6h16M4 12h16M4 18h16', home:'M3 11l9-8 9 8v10h-6v-6H9v6H3z', log:'M12 5v14M5 12h14', history:'M12 7v5l3 2M3 12a9 9 0 1 0 3-7L3 8V3', plans:'M5 4h14v17H5zM9 9h6M9 14h6', session:'M7 4l13 8-13 8z', exercises:'M3 9v6M7 6v12M7 12h10M17 6v12M21 9v6', goals:'M12 3a9 9 0 1 0 .1 0M12 8a4 4 0 1 0 .1 0', progress:'M4 19h16M5 15l5-5 4 3 5-7', nutrition:'M12 8c-9-5-10 12-3 13 2 0 2-1 3-1s1 1 3 1c7-1 6-18-3-13zM12 8V4', achievements:'M7 4h10v5a5 5 0 0 1-10 0zM12 14v6M8 20h8', calendar:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4', timer:'M12 6a8 8 0 1 0 .1 0M12 10v4M9 2h6', settings:'M4 7h16M4 17h16M9 4v6M15 14v6' };
document.querySelectorAll('#nav a, #tabs a, #more').forEach(a => a.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[a.dataset.r]}"/></svg>`));

menuBtn.onclick = () => setMenu(!document.body.classList.contains('menu-open'));
$('#more').onclick = () => setMenu(true);
$('#scrim').onclick = () => setMenu(false);
$('#nav').addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
addEventListener('hashchange', route);

if (!configured) {
  authEl.hidden = false;
  authEl.innerHTML = '<div class="card auth"><h1>Setup needed</h1><p>Add your Supabase URL and anon key to <code>js/config.js</code>. See README.md.</p></div>';
} else {
  sb.auth.onAuthStateChange((ev, s) => {
    const prev = user?.id; user = s?.user ?? null;
    if (ev === 'PASSWORD_RECOVERY') recovery = true;
    else if (ev === 'TOKEN_REFRESHED' || ev === 'USER_UPDATED' || (ev === 'SIGNED_IN' && prev === user?.id)) return;
    setTimeout(route, 0);
  });
}
