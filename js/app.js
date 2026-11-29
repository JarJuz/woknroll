// Ve formě – vstupní bod: vykreslení, obsluha tlačítek a událostí, synchronizace, aktualizace.
import { update, subscribe } from './store.js';
import { generateRecipes, parseRecipe, adaptRecipe, importRecipeUrl, estimateNutrition, readNutritionLabel, estimateFromPhoto, suggestNextMeal, suggestWorkout, translateSteps, estimateDay, canEatPregnant, analyzeNutrients } from './ai.js';
import { downloadBackup, readBackup, restoreBackup, autoPrune, docSize, DOC_LIMIT } from './backup.js';
import { initDiary, setDiarySync, flushDiary, diaryDump, diaryRestore, viewDiary, viewDiaryModal, diaryAction, diaryInput, diaryChange, diaryModalOpen, diaryKeydown, closeDiaryModal } from './diary.js';
import { VERSION } from './version.js';
import { lunchKcal, pregWeekNow } from './nutrition.js';
import { DAYS, QUICK_MIN, S, allRecipes, dealItems, deals, esc, fillWeek, filtered, getRecipe, isDoubleCook, listAsText, norm, num, pickRandom, setDay, shoppingList, tasteProfile, toast, todayISO, view, setRender, customAsItems } from './core.js';
import { recipeCard, viewModal, viewRecipes } from './view-recipes.js';
import { viewWeek } from './view-week.js';
import { viewShop } from './view-shop.js';
import { viewTips } from './view-tips.js';
import { viewSettings } from './view-settings.js';
import { setWakeLock, timers, unlockAudio, updateTimers, viewCook } from './cook.js';
import { isDictating, startDictation, stopDictation, dictation } from './dictation.js';

// ---------- render ----------
function render() {
  const main = document.getElementById('main');
  const views = { recipes: viewRecipes, week: viewWeek, shop: viewShop, diary: viewDiary, tips: viewTips, settings: viewSettings };
  main.innerHTML = views[view.tab]();
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === view.tab && b.closest('nav')));
  const planned = S().plan.filter(Boolean).length;
  document.querySelectorAll('.badge-week').forEach((b) => (b.textContent = planned ? planned : ''));
  if (view.cook && !getRecipe(view.cook.id)) { view.cook = null; setWakeLock(false); } // recept mezitím smazaný na druhém telefonu
  document.getElementById('modal-root').innerHTML = view.cook ? viewCook() : view.modal ? viewModal() : diaryModalOpen() ? viewDiaryModal() : '';
  document.body.classList.toggle('noscroll', !!(view.modal || view.cook || diaryModalOpen()));
  updateTimers();
  document.querySelectorAll('textarea.autosize').forEach(autosize);
}
// Textové pole tak vysoké, aby byl vidět celý text bez scrollování.
function autosize(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; }
function renderGrid() {
  const grid = document.getElementById('grid');
  if (grid) grid.innerHTML = filtered().map(recipeCard).join('') || '<p class="empty">Nic nenalezeno.</p>';
}
// Změna z druhého telefonu nesmí smazat, co zrovna píšu – překreslí se, až opustím pole.
const typing = () => { const a = document.activeElement; return !!a && a.closest?.('#main, #modal-root') && (a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'file'].includes(a.type))); };
let deferred = false;
const renderSafe = () => { if (typing()) { deferred = true; return; } deferred = false; render(); };
const flushDeferred = () => { if (deferred && !typing()) { deferred = false; render(); } };
document.addEventListener('focusout', () => setTimeout(flushDeferred, 50));
setInterval(flushDeferred, 1000); // pojistka, kdyby se focusout neposlal
subscribe((s, o) => (o?.remote ? renderSafe() : render()));

// ---------- události ----------
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action, id = el.dataset.id, day = +el.dataset.day;
  if (a === 'close-bg' && e.target !== el) return;
  if (a === 'check' || a === 'shop') return; // řeší change
  if (a === 'd-close-bg' && e.target !== el) return;
  e.stopPropagation();
  if (a.startsWith('d-')) { await diaryAction(a, el); return; }
  switch (a) {
    case 'signin': syncApi?.signIn(); break;
    case 'signout': if (confirm('Odhlásit? Data zůstanou v tomto zařízení i v cloudu.')) syncApi?.signOut(); break;
    case 'tab': view.tab = el.dataset.tab; view.modal = null; if (view.tab !== 'recipes') view.pickDay = null; render(); scrollTo(0, 0); break;
    case 'open':
      if (view.pickDay != null) { const d = view.pickDay; view.pickDay = null; view.tab = 'week'; update((s) => setDay(s, d, id)); toast(`Přidáno na ${DAYS[d]}`); }
      else { view.modal = id; render(); }
      break;
    case 'close-bg': if (document.getElementById('adapt-text')?.value || view.adapt.busy) break; // nesmazat rozepsané
    // fallthrough
    case 'close': view.modal = null; render(); break;
    case 'fav': update((s) => { s.favs = s.favs.includes(id) ? s.favs.filter((x) => x !== id) : [...s.favs, id]; }); break;
    case 'hide': update((s) => { s.hidden.push(id); s.plan.forEach((x, i) => { if (x === id) setDay(s, i, null); }); }); view.modal = null; render(); toast('Recept skryt'); break;
    case 'delete': update((s) => { s.aiRecipes = s.aiRecipes.filter((r) => r.id !== id); s.plan.forEach((x, i) => { if (x === id) setDay(s, i, null); }); }); view.modal = null; render(); break;
    case 'unhide': update((s) => { s.hidden = []; }); break;
    case 'plan': {
      const removing = S().plan[day] === id;
      update((s) => setDay(s, day, removing ? null : id, { double: view.double }));
      toast(removing ? `${DAYS[day]}: odebráno` : `${DAYS[day]}${view.double && day < 6 ? ` + ${DAYS[day + 1].toLowerCase()} (zbytky)` : ''}: ${getRecipe(id).name}`);
      break;
    }
    case 'rate': update((s) => { const v = +el.dataset.v; if (s.ratings[id] === v) delete s.ratings[id]; else s.ratings[id] = v; }); break;
    case 'cook': {
      const d = el.dataset.day != null ? +el.dataset.day : S().plan.findIndex((x, i) => x === id && !S().leftover[i]);
      view.cook = { id, step: 0, factor: d >= 0 && isDoubleCook(S(), d) ? 2 : 1, showIng: true };
      view.modal = null; setWakeLock(true); render(); break;
    }
    case 'cook-close': view.cook = null; setWakeLock(false); render(); break;
    case 'cook-ing': view.cook.showIng = !view.cook.showIng; render(); break;
    case 'cook-step': view.cook.step += +el.dataset.v; view.cook.showIng = false; render(); break;
    case 'cook-done': { const cid = view.cook.id; update((s) => { s.cooked[cid] = (s.cooked[cid] || 0) + 1; { const rr = getRecipe(cid); s.history.push({ d: todayISO(), id: cid, name: rr?.name, kcal: rr?.kcal, p: rr?.p }); } if (s.history.length > 400) s.history.splice(0, s.history.length - 400); }, { silent: true }); view.cook = null; setWakeLock(false); view.modal = cid; render(); toast('Dobrou chuť! Ohodnoťte, jak chutnalo 👇'); break; }
    case 'timer': {
      unlockAudio();
      timers.push({ id: String(Date.now()), label: `${el.dataset.label} · ${el.dataset.min} min`, end: Date.now() + +el.dataset.min * 60000, done: false });
      updateTimers(); toast(`⏱ Časovač ${el.dataset.min} min spuštěn`); break;
    }
    case 'timer-del': { const ti = timers.findIndex((t) => t.id === id); if (ti >= 0) timers.splice(ti, 1); updateTimers(); break; }
    case 'add-custom': addCustom(); break;
    case 'shop-freq': update((s) => { s.customItems.push({ id: Date.now().toString(36), name: el.dataset.name, shop: 'Kdekoli' }); }); toast(`🛒 Přidáno: ${el.dataset.name}`); break;
    case 'backup-dl': {
      const r = await downloadBackup(diaryDump);
      if (r === 'downloaded') toast('💾 Záloha stažená (složka Stažené soubory)'); else if (r === 'shared') toast('💾 Záloha připravená');
      break;
    }
    case 'check-update': {
      toast('Kontroluji…');
      try {
        const txt = await (await fetch(`js/version.js?t=${Date.now()}`, { cache: 'no-store' })).text();
        const n = +(txt.match(/n:\s*(\d+)/) || [])[1];
        if (n > VERSION.n) { toast(`Načítám verzi ${n}…`); await Promise.all(APP_FILES.map((f) => fetch(f, { cache: 'reload' }).catch(() => {}))); location.reload(); }
        else toast(`✓ Máte nejnovější verzi ${VERSION.n}. (Nová verze se na web nahrává asi minutu – když jsem ji právě ohlásil, zkus to za chvíli.)`);
      } catch (e) { toast(navigator.onLine ? `Nejde ověřit verzi: ${e.message}` : 'Nejde ověřit – jste offline.'); }
      break;
    }
    case 'person-add': update((s) => { s.settings.people = [...(s.settings.people || []), { id: `osoba${Date.now().toString(36)}`, name: '', sex: 'f', age: 30, height: 170, weight: 70, activity: 1.35, goal: 'keep' }]; s.settings.portions = s.settings.people.length; }); break;
    case 'person-del': update((s) => { s.settings.people.splice(+el.dataset.i, 1); s.settings.portions = s.settings.people.length; }); break;
    case 'own-toggle': view.own.open = !view.own.open; if (!view.own.open) stopDictation(); render(); break;
    case 'web-search': {
      const q = (document.getElementById('web-q').value || '').trim();
      view.own.q = q;
      const sites = ['recepty.cz', 'toprecepty.cz', 'vareni.cz', 'kuchynelidlu.cz', 'labuznik.cz'].map((x) => `site:${x}`).join(' OR ');
      window.open(`https://www.google.com/search?q=${encodeURIComponent(`${q || 'fit oběd'} recept (${sites})`)}`, '_blank', 'noopener');
      break;
    }
    case 'web-paste':
      try { const t = (await navigator.clipboard.readText()).trim(); document.getElementById('web-url').value = t; view.own.url = t; }
      catch { toast('Schránku nejde přečíst – vlož odkaz podržením prstu v poli'); }
      break;
    case 'web-import': {
      const o = view.own;
      o.url = document.getElementById('web-url').value.trim();
      o.q = document.getElementById('web-q').value;
      let u; try { u = new URL(o.url); } catch { o.webErr = 'Vlož celý odkaz na recept (začíná https://).'; render(); break; }
      o.webBusy = true; o.webErr = ''; render();
      try {
        const rec = await importRecipeUrl({ settings: S().settings, url: u.href });
        update((s) => { s.aiRecipes = [rec, ...s.aiRecipes]; });
        o.url = ''; view.modal = rec.id; toast(`🌐 Uloženo z ${rec.sourceSite}`);
      } catch (err) { o.webErr = err.message; }
      o.webBusy = false; render();
      break;
    }
    case 'dictate': { const t = el.dataset.target || 'own-text'; isDictating(t) ? stopDictation() : startDictation(t); break; }
    case 'own-parse': {
      const o = view.own;
      stopDictation();
      o.text = document.getElementById('own-text').value.trim();
      if (o.text.length < 20) { o.err = 'Vlož prosím celý recept (suroviny a postup).'; render(); break; }
      o.busy = true; o.err = ''; render();
      try {
        const rec = await parseRecipe({ settings: S().settings, text: o.text });
        update((s) => { s.aiRecipes = [rec, ...s.aiRecipes]; });
        o.text = ''; o.open = false; view.modal = rec.id; toast('Recept uložen 📝');
      } catch (err) { o.err = err.message; }
      o.busy = false; render();
      break;
    }
    case 'subst': {
      const r = getRecipe(id);
      const ing = r.ingredients[+el.dataset.i];
      update((s) => { s.replaced[ing.name] = (s.replaced[ing.name] || 0) + 1; }, { silent: true });
      await doAdapt(r, `Nemám / nechci surovinu „${ing.name}“. Nahraď ji něčím vhodným a běžně dostupným (případně ji vynech, pokud není potřeba).`);
      break;
    }
    case 'adapt': {
      const text = document.getElementById('adapt-text').value.trim();
      if (!text) { document.getElementById('adapt-text').focus(); break; }
      await doAdapt(getRecipe(id), text);
      break;
    }
    case 'del-custom': update((s) => { s.customItems = s.customItems.filter((c) => c.id !== id); delete s.checked['c:' + id]; }); break;
    case 'home': update((s) => { const k = el.dataset.key; if (s.atHome[k]) delete s.atHome[k]; else s.atHome[k] = true; }); break;
    case 'toggle': view[el.dataset.k] = !view[el.dataset.k]; render(); break;
    case 'set': view[el.dataset.k] = view[el.dataset.k] === el.dataset.v ? '' : el.dataset.v; render(); break;
    case 'pick': view.pickDay = day; view.tab = 'recipes'; render(); scrollTo(0, 0); break;
    case 'cancel-pick': view.pickDay = null; view.tab = 'week'; render(); break;
    case 'reroll': update((s) => {
      const prev = s.plan[day - 1] && getRecipe(s.plan[day - 1]);
      setDay(s, day, pickRandom(s.plan.filter(Boolean), prev?.protein, s.plan.filter(Boolean).map((x) => getRecipe(x)?.cuisine)));
    }); break;
    case 'unplan': update((s) => setDay(s, day, null)); break;
    case 'quick': {
      let picked = null;
      update((s) => {
        const prev = s.plan[day - 1] && getRecipe(s.plan[day - 1]);
        picked = pickRandom(s.plan.filter(Boolean), prev?.protein, [], (r) => r.time <= QUICK_MIN);
        if (picked) setDay(s, day, picked);
      });
      toast(picked ? `⚡ ${DAYS[day]}: ${getRecipe(picked).name} (${getRecipe(picked).time} min)` : 'Žádné další rychlé jídlo nemám – nech si vymyslet nové ✨');
      break;
    }
    case 'fill': fillWeek(true); break;
    case 'fill-all': fillWeek(false); break;
    case 'clear': update((s) => { for (let i = 0; i < 7; i++) setDay(s, i, null); s.checked = {}; }); break;
    case 'uncheck': update((s) => { s.customItems = s.customItems.filter((c) => !s.checked['c:' + c.id]); s.checked = {}; }); break;
    case 'reset-shops': update((s) => { s.shopOverride = {}; }); toast('Vše přiřazeno k nejlevnějším obchodům'); break;
    case 'copy':
      try { await navigator.clipboard.writeText(listAsText([...shoppingList(), ...customAsItems()])); toast('Zkopírováno. Vlož si to do Poznámek nebo pošli zprávou.'); }
      catch { toast('Kopírování se nepovedlo'); }
      break;
    case 'gen-toggle': view.gen.open = !view.gen.open; render(); break;
    case 'generate': {
      const g = view.gen;
      const fromDeals = !!el.dataset.deals;
      g.ing = document.getElementById('gen-ing').value; g.cuisine = document.getElementById('gen-cuisine').value; g.count = +document.getElementById('gen-count').value;
      g.busy = true; g.err = ''; render();
      try {
        const st = S();
        const recipes = await generateRecipes({ settings: st.settings, count: g.count, ingredients: g.ing, cuisine: g.cuisine, existingNames: allRecipes().map((r) => r.name), dealItems: fromDeals ? dealItems() : [], taste: tasteProfile() });
        update((s) => { s.aiRecipes = [...recipes, ...s.aiRecipes]; });
        autoPrune();
        view.aiOnly = false; view.q = ''; view.cuisine = ''; view.protein = '';
        toast(`Nové recepty: ${recipes.length} ${fromDeals ? '🏷️' : '✨'}`);
      } catch (err) { g.err = err.message; }
      g.busy = false; render();
      break;
    }
  }
});

// Co se v receptu změnilo: porovnáme suroviny (spolehlivé) a přidáme vysvětlení od Gemini.
function describeChanges(oldR, newR) {
  const key = (i) => norm(i.name);
  const oldMap = new Map(oldR.ingredients.map((i) => [key(i), i]));
  const newMap = new Map(newR.ingredients.map((i) => [key(i), i]));
  const removed = oldR.ingredients.filter((i) => !newMap.has(key(i))).map((i) => i.name);
  const added = newR.ingredients.filter((i) => !oldMap.has(key(i))).map((i) => i.name);
  let diff;
  if (removed.length === 1 && added.length === 1) diff = `${removed[0]} → ${added[0]}`;
  else diff = [removed.length ? `Odebráno: ${removed.join(', ')}` : '', added.length ? `Přidáno: ${added.join(', ')}` : ''].filter(Boolean).join(' · ');
  const ai = newR.changes && newR.changes.length < 300 ? newR.changes : '';
  return ai ? (diff && !ai.includes(added[0] || '§') ? `${ai} (${diff})` : ai) : diff || 'Upraveno množství nebo postup';
}
// Upravený recept: u vlastních/AI receptů nahradí původní, u základních vznikne nová varianta.
// V plánu se původní recept vymění za upravený.
async function doAdapt(r, instruction) {
  view.adapt = { busy: true, err: '' }; render();
  try {
    const n = await adaptRecipe({ settings: S().settings, recipe: r, instruction });
    n.changeNote = describeChanges(r, n);
    delete n.changes;
    update((s) => {
      const i = s.aiRecipes.findIndex((x) => x.id === r.id);
      if (r.source !== 'seed' && i >= 0) s.aiRecipes[i] = n; else s.aiRecipes.unshift(n);
      s.plan = s.plan.map((x) => (x === r.id ? n.id : x));
      if (s.plan.includes(n.id)) s.lastPlanned[n.id] = todayISO();
      if (s.ratings[r.id]) s.ratings[n.id] = s.ratings[r.id];
      if (s.favs.includes(r.id)) s.favs.push(n.id);
    });
    view.modal = n.id;
    toast(`✏️ ${n.changeNote}`);
  } catch (e) { view.adapt.err = e.message; }
  view.adapt.busy = false; render();
}
function addCustom() {
  const inp = document.getElementById('custom-name');
  const name = inp?.value.trim();
  if (!name) return inp?.focus();
  const shop = document.getElementById('custom-shop').value;
  update((s) => { s.customItems.push({ id: Date.now().toString(36), name, shop }); });
  setTimeout(() => document.getElementById('custom-name')?.focus(), 0);
}
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.id === 'backup-file' && el.files?.[0]) {
    try {
      const data = await readBackup(el.files[0]);
      const when = new Date(data.created).toLocaleString('cs-CZ');
      if (confirm(`Obnovit zálohu z ${when}?\n\nRecepty, plán, nákup a nastavení se nahradí zálohou (na obou telefonech). Deník a tréninky ze zálohy se doplní.`)) {
        const n = restoreBackup(data, diaryRestore); autoPrune(); toast(`✓ Záloha obnovena (${n} dní deníku a tréninků)`);
      }
    } catch (err) { toast(err.message); }
    el.value = ''; return;
  }
  if (el.closest?.('#modal-root, #main') && (el.id?.startsWith('d-') || el.id?.startsWith('t-') || el.dataset?.t)) { diaryChange(e); return; }
  if (el.id === 'double-toggle') { view.double = el.checked; return; }
  if (/^(psex|ppreg)-/.test(el.name || '')) { document.querySelector('#settings [type=submit]')?.click(); return; }
  if (el.id === 'f-protein') { view.protein = el.value; render(); return; }
  if (el.id === 'f-cuisine') { view.cuisine = el.value; render(); return; }
  if (el.dataset.action === 'check') {
    const it = shoppingList().find((i) => i.key === el.dataset.key);
    update((s) => {
      s.checked[el.dataset.key] = el.checked;
      if (it && it.price) {
        const m = todayISO().slice(0, 7); const sign = el.checked ? 1 : -1;
        const cur = s.spend[m] || { spent: 0, saved: 0 };
        s.spend[m] = { spent: Math.max(0, cur.spent + sign * it.price), saved: Math.max(0, cur.saved + sign * (it.saving || 0)) };
      }
    });
  }
  if (el.dataset.action === 'shop') update((s) => { s.shopOverride[el.dataset.key] = el.value; });
});
document.addEventListener('input', (e) => {
  if (e.target.matches?.('textarea.autosize')) autosize(e.target);
  if (e.target.id === 'own-text') view.own.text = e.target.value;
  if (e.target.id === 'web-url') view.own.url = e.target.value;
  diaryInput(e);
  if (e.target.id === 'web-q') view.own.q = e.target.value;
  if (e.target.id === 'search') { view.q = e.target.value; renderGrid(); }
  if (e.target.id === 'tips-search') {
    view.tipsQ = e.target.value;
    const tmp = document.createElement('div'); tmp.innerHTML = viewTips();
    document.getElementById('tips-list').replaceWith(tmp.querySelector('#tips-list'));
    document.querySelector('.tips-jump').replaceWith(tmp.querySelector('.tips-jump'));
  }
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'settings') return;
  e.preventDefault();
  const f = new FormData(e.target);
  update((s) => {
    const people = (s.settings.people || []).map((p, i) => {
      const sex = f.get(`psex-${i}`) === 'f' ? 'f' : 'm';
      const preg = sex === 'f' && !!f.get(`ppreg-${i}`);
      const wk = +f.get(`pweek-${i}`);
      const keepDue = preg && p.dueDate && (!wk || wk === pregWeekNow(p)); // změněný týden ručně → termín porodu už neplatí
      return {
        ...p, dueDate: keepDue ? p.dueDate : null, lunchKcal: null, // zachová i další údaje osoby (nevolnost, váha před těhotenstvím…)
        id: p.id || `osoba${Date.now().toString(36)}${i}`,
        name: (f.get(`pname-${i}`) || '').trim() || `Osoba ${i + 1}`, sex,
        age: +f.get(`page-${i}`) || p.age, height: +f.get(`ph-${i}`) || p.height, weight: +f.get(`pw-${i}`) || p.weight,
        activity: +f.get(`pact-${i}`) || p.activity, goal: f.get(`pgoal-${i}`) || p.goal, addTraining: !!f.get(`paddt-${i}`),
        // týden přepisovat jen při ruční změně (jinak by každé uložení vrátilo těhotenství na začátek týdne)
        preg, ...(preg && (!p.preg || (wk && wk !== pregWeekNow(p))) ? { pregWeek: wk || 6, pregDate: todayISO() } : {}),
        ...(+f.get(`plunch-${i}`) ? { lunchKcal: +f.get(`plunch-${i}`) } : {}),
      };
    });
    const portions = people.length;
    s.settings = { ...s.settings, people, portions, shops: f.get('shops').split(',').map((x) => x.trim()).filter(Boolean), avoid: f.get('avoid'), likes: f.get('likes'), equipment: f.get('equipment'), city: (f.get('city') || '').trim(), geminiKey: f.get('geminiKey').trim(), geminiModel: f.get('geminiModel').trim() || 'auto' };
  });
  toast('Uloženo');
});
// Zavření detailu receptu tažením dolů (jako u listů v iOS). Funguje, když je detail odscrollovaný úplně nahoru.
const swipe = { y0: 0, dy: 0, active: false, el: null };
document.addEventListener('touchstart', (e) => {
  const m = e.target.closest('.modal');
  if (!m || m.scrollTop > 0 || e.touches.length !== 1) return;
  Object.assign(swipe, { y0: e.touches[0].clientY, dy: 0, active: true, el: m });
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!swipe.active) return;
  swipe.dy = e.touches[0].clientY - swipe.y0;
  if (swipe.dy <= 0 || swipe.el.scrollTop > 0) { swipe.el.style.transform = ''; if (swipe.dy < -5) swipe.active = false; return; }
  e.preventDefault(); // místo scrollování stránky táhneme detail
  swipe.el.style.transition = 'none';
  swipe.el.style.transform = `translateY(${swipe.dy}px)`;
  swipe.el.parentElement.style.background = `rgba(20, 12, 6, ${Math.max(0, 0.55 - swipe.dy / 600)})`;
}, { passive: false });
document.addEventListener('touchend', () => {
  if (!swipe.active) return;
  swipe.active = false;
  const m = swipe.el;
  m.style.transition = 'transform .2s ease';
  if (swipe.dy > 110) {
    m.style.transform = 'translateY(100%)';
    setTimeout(() => { if (diaryModalOpen()) closeDiaryModal(); view.modal = null; render(); }, 180);
  } else {
    m.style.transform = '';
    m.parentElement.style.background = '';
  }
});

document.addEventListener('keydown', (e) => {
  if (diaryKeydown(e)) return;
  if (e.key === 'Enter' && e.target.id === 'custom-name') { e.preventDefault(); addCustom(); }
  if (e.key === 'Enter' && e.target.id === 'web-q') { e.preventDefault(); document.querySelector('[data-action=web-search]')?.click(); }
  if (e.key === 'Enter' && e.target.id === 'web-url') { e.preventDefault(); document.querySelector('[data-action=web-import]')?.click(); }
  if (e.key === 'Enter' && e.target.id === 'adapt-text') { e.preventDefault(); document.querySelector('[data-action=adapt]')?.click(); }
  if (e.key === 'Escape' && view.cook) { view.cook = null; setWakeLock(false); render(); }
  else if (e.key === 'Escape' && view.modal) { view.modal = null; render(); }
  else if (e.key === 'Escape' && diaryModalOpen()) { closeDiaryModal(); render(); }
});

// ---------- synchronizace (Firebase) ----------
let syncApi = null;
let lastSyncErr = '';
function renderSync(st) {
  const el = document.getElementById('sync');
  if (!el) return;
  if (st?.status === 'error' && st.msg !== lastSyncErr) toast(`⚠️ Neuloženo do cloudu: ${st.msg}`);
  lastSyncErr = st?.status === 'error' ? st.msg : '';
  if (!st || st.status === 'off') { el.innerHTML = `<button class="btn small" data-action="signin">☁️ Přihlásit a sdílet</button>`; return; }
  const icon = { loading: '⏳', saving: '↻', ok: '✓', error: '⚠️', offline: '📴' }[st.status] || '';
  const tip = st.status === 'error' ? st.msg : st.status === 'ok' ? `Synchronizováno · ${st.user?.email}` : st.status === 'offline' ? 'Offline – změny se uloží a odešlou po připojení' : 'Synchronizuji…';
  el.innerHTML = `<button class="sync-pill ${st.status}" data-action="signout" title="${esc(tip)} (klikni pro odhlášení)">
    ${st.user?.photo ? `<img src="${esc(st.user.photo)}" alt="" referrerpolicy="no-referrer">` : '👤'}<span>${icon}</span></button>
    ${st.status === 'error' ? `<span class="sync-err">${esc(st.msg)}</span>` : ''}`;
}
renderSync(null);
let diaryFlushed = false; // deník: po přihlášení jednou dopošli, co je jen v tomto zařízení
import('./sync.js').then((m) => { syncApi = m; setDiarySync(m); m.initSync((st) => { renderSync(st); if (st.status === 'ok') { if (!diaryFlushed) { diaryFlushed = true; flushDiary(); } if (view.tab === 'diary') renderSafe(); } if (st.status === 'off') diaryFlushed = false; }); })
  .catch((e) => { console.warn('Synchronizace nedostupná', e); document.getElementById('sync').innerHTML = '<span class="sync-err" title="Bez připojení – data se ukládají jen v tomto zařízení">offline</span>'; });

// ---------- automatická aktualizace ----------
// GitHub Pages dovoluje prohlížeči držet soubory 10 minut. Při otevření appky zkontrolujeme, jestli je na webu
// novější verze (index.html má po každém nasazení nové Last-Modified), stáhneme čerstvé soubory a obnovíme.
// seznam souborů appky (stejný jako offline paměť v sw.js – jediné místo, kde se udržuje)
const APP_FILES = ['index.html', 'manifest.json', 'css/app.css', 'data/deals.json', 'icons/logo.svg',
  ...['app', 'ai', 'store', 'sync', 'catalog', 'seed', 'tips', 'nutrition', 'diary', 'version', 'core', 'view-recipes', 'view-week',
    'view-shop', 'view-tips', 'view-settings', 'cook', 'dictation', 'training', 'exercises', 'foods-basic', 'exercise-steps-cs', 'pregnancy', 'backup', 'firebase-config'].map((m) => `js/${m}.js`)];
async function checkUpdate() {
  if (view.cook || typing() || view.own.busy || view.gen.busy || view.adapt.busy) return; // při vaření, psaní a čekání na AI nerušit
  try {
    const r = await fetch('index.html', { method: 'HEAD', cache: 'no-store' });
    const ver = r.headers.get('last-modified') || r.headers.get('etag');
    if (!ver) return;
    let prev = null;
    try { prev = localStorage.getItem('woknroll-ver'); localStorage.setItem('woknroll-ver', ver); } catch { return; }
    if (!prev || prev === ver) return;
    await Promise.all(APP_FILES.map((f) => fetch(f, { cache: 'reload' }).catch(() => {})));
    location.reload();
  } catch {}
}
checkUpdate();
// Místo v cloudu: promazat staré nepoužívané recepty a upozornit, kdyby to nestačilo
autoPrune();
if (docSize() > DOC_LIMIT * 0.85) setTimeout(() => toast('⚠️ Místo v cloudu se plní – v Nastavení stáhni zálohu a smaž nepotřebné recepty.'), 1500);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker', e));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });

initDiary({ S, update, render: () => render(), toast, esc, num, todayISO, getRecipe, rerenderIf: (tab) => { if (view.tab === tab) render(); },
  estimate: (text) => estimateNutrition({ settings: S().settings, text }),
  readLabel: (imageB64) => readNutritionLabel({ settings: S().settings, imageB64 }),
  photoEstimate: (imageB64, note) => estimateFromPhoto({ settings: S().settings, imageB64, note }),
  suggest: (o) => suggestNextMeal({ settings: S().settings, ...o }),
  isDictating: (t) => isDictating(t),
  suggestWorkout: (o) => suggestWorkout({ settings: S().settings, ...o }),
  translate: (steps) => translateSteps({ settings: S().settings, steps }),
  estimateDay: (o) => estimateDay({ settings: S().settings, ...o }),
  canEat: (o) => canEatPregnant({ settings: S().settings, ...o }),
  nutrients: (o) => analyzeNutrients({ settings: S().settings, ...o }) });

document.getElementById('ver').textContent = `v${VERSION.n}`;
setRender(render);
render();
window.addEventListener('resize', () => document.querySelectorAll('textarea.autosize').forEach(autosize));
