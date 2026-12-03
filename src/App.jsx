import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  Home, Inbox as InboxIcon, CalendarDays, LayoutGrid, Settings as Cog, Bell, Search, Folder,
  Check, CheckCheck, Trash2, X, Pencil, ChevronLeft, ChevronRight, ChevronDown, Clock, Star,
  Briefcase, Plus,
} from 'lucide-react';

const Bridge = registerPlugin('NotifBridge');
const native = Capacitor.isNativePlatform();

/* ---------- defaults ---------- */
const DEFAULT_CATS = [
  { id: 'messaging', name: 'Messaging' },
  { id: 'email', name: 'Email' },
  { id: 'payments', name: 'Payments' },
  { id: 'news', name: 'News' },
  { id: 'downloads', name: 'Downloads' },
  { id: 'google', name: 'Google' },
  { id: 'social', name: 'Social' },
  { id: 'other', name: 'Other' },
];
const RULES = [
  [/whatsapp|telegram|signal|messaging|mms/i, 'messaging'],
  [/\.gm$|outlook|\.mail|email/i, 'email'],
  [/paisa|phonepe|paytm|upi|bank|paypal/i, 'payments'],
  [/eterno|dailyhunt|magazines|news/i, 'news'],
  [/download|chrome/i, 'downloads'],
  [/instagram|facebook|katana|twitter|snapchat|linkedin/i, 'social'],
  [/maps|youtube|googlequicksearchbox|google/i, 'google'],
];
const autoCat = (pkg) => (RULES.find(([re]) => re.test(pkg)) || [0, 'other'])[1];

const CFG_KEY = 'notifyhub.cfg.v2';
const READ_KEY = 'notifyhub.read.v1';
const loadCfg = () => {
  const base = { cats: DEFAULT_CATS, appMap: {}, theme: 'dark', blur: true, paused: false, off: {}, rules: [] };
  try { return { ...base, ...JSON.parse(localStorage.getItem(CFG_KEY)) }; } catch (e) { return base; }
};
const loadRead = () => { try { return new Set(JSON.parse(localStorage.getItem(READ_KEY)) || []); } catch (e) { return new Set(); } };

/* ---------- helpers ---------- */
const DAY = 86400000;
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const fmtTime = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fmtDate = (t) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });
const fmtFull = (t) => new Date(t).toLocaleString([], { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const SENSITIVE = /\botp\b|\b\d{4,8}\b|password|verification code|cvv|pin\b/i;
const PALETTE = ['#d9468f', '#0ea5a4', '#f59e0b', '#6366f1', '#10b981', '#e5484d', '#3b82f6', '#a855f7'];
const hue = (s = '') => PALETTE[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length];
const initials = (s = '') => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
const describeRule = (r) => {
  const parts = [];
  if (r.pkg) parts.push(`App ${r.appName || r.pkg}`);
  if (r.title) parts.push(`Title ${r.titleRx ? 'matches' : 'contains'} "${r.title}"`);
  if (r.text) parts.push(`Text ${r.textRx ? 'matches' : 'contains'} "${r.text}"`);
  return parts.join(' · ') || 'Any notification';
};
const groupItems = (list) => {
  const m = new Map();
  list.forEach((n) => { const k = n.pkg + '|' + n.title; if (!m.has(k)) m.set(k, { key: k, first: n, list: [] }); m.get(k).list.push(n); });
  return [...m.values()];
};

const demo = () => {
  const now = Date.now();
  const m = (mins, pkg, app, title, text) => ({ id: pkg + title + mins, pkg, app, title, text, time: now - mins * 60000 });
  return [
    m(2, 'com.whatsapp', 'WhatsApp', 'Rahul', 'Bring the notes tomorrow'),
    m(6, 'com.whatsapp', 'WhatsApp', 'Rahul', 'Class starts at 9'),
    m(15, 'com.google.android.gm', 'Gmail', 'Placement cell', 'Interview schedule updated'),
    m(40, 'com.google.android.apps.nbu.paisa.user', 'GPay', 'Payment received', '250 rupees received from Aman'),
    m(75, 'com.eterno', 'Dailyhunt', 'Top story', 'ISRO announces next launch window'),
    m(130, 'com.android.providers.downloads', 'Download Manager', 'Download complete', 'MTH165_notes.pdf'),
    m(300, 'com.instagram.android', 'Instagram', 'New follower', 'robo_club started following you'),
    m(1600, 'org.telegram.messenger', 'Telegram', 'Class group', 'Assignment deadline extended'),
    m(1700, 'com.bank.sms', 'SMS Organizer', 'Bank alert', 'Your OTP is 482913. Do not share.'),
    m(3000, 'com.google.android.gm', 'Gmail', 'Hackathon team', 'Submission closes tonight'),
  ];
};

/* ---------- small UI ---------- */
const Switch = ({ on, onChange, locked }) => (
  <button className={'sw' + (on ? ' on' : '')} aria-pressed={on} onClick={locked ? undefined : onChange} />
);
const Seg = ({ value, options, onChange }) => (
  <div className="sg">{options.map(([v, l]) => <span key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</span>)}</div>
);

/* ---------- app ---------- */
export default function App() {
  const [tab, setTab] = useState('home');
  const [cfg, setCfg] = useState(loadCfg);
  const [read, setRead] = useState(loadRead);
  const [items, setItems] = useState([]);
  const [enabled, setEnabled] = useState(!native);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState(null);
  const [ruleDraft, setRuleDraft] = useState(null);

  useEffect(() => {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
    document.documentElement.dataset.theme = cfg.theme;
  }, [cfg]);
  useEffect(() => { try { localStorage.setItem(READ_KEY, JSON.stringify([...read].slice(-4000))); } catch (e) {} }, [read]);
  useEffect(() => {
    if (!native) return;
    Bridge.setRules({ rules: cfg.rules }).catch(() => {});
    Bridge.setPaused({ paused: cfg.paused }).catch(() => {});
  }, [cfg.rules, cfg.paused]);

  const refresh = useCallback(async () => {
    if (!native) { setItems((p) => (p.length ? p : demo())); return; }
    try {
      const { enabled: en } = await Bridge.isEnabled();
      setEnabled(en);
      const { items: list } = await Bridge.getNotifications();
      setItems(list || []);
    } catch (e) { console.error(e); }
  }, []);

  useEffect(() => {
    refresh();
    let handle;
    if (native) Bridge.addListener('notification', (n) => setItems((p) => [n, ...p.filter((x) => x.id !== n.id)])).then((h) => (handle = h));
    const vis = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); handle && handle.remove(); };
  }, [refresh]);

  const catOf = useCallback((n) => {
    const id = cfg.appMap[n.pkg] || autoCat(n.pkg);
    return cfg.cats.find((c) => c.id === id) || cfg.cats.find((c) => c.id === 'other') || cfg.cats[0];
  }, [cfg]);

  /* categories switched off: drop only notifications that arrive after the switch-off time */
  useEffect(() => {
    const bad = items.filter((n) => { const s = cfg.off[catOf(n).id]; return s && n.time >= s; });
    if (!bad.length) return;
    setItems((p) => p.filter((n) => !bad.includes(n)));
    if (native) bad.forEach((n) => Bridge.deleteNotification({ id: n.id }).catch(() => {}));
  }, [items, cfg.off, catOf]);

  const isRead = (n) => read.has(n.id);
  const markRead = (ids) => setRead((p) => { const s = new Set(p); ids.forEach((i) => s.add(i)); return s; });
  const remove = (ids) => {
    setItems((p) => p.filter((x) => !ids.includes(x.id)));
    if (native) ids.forEach((id) => Bridge.deleteNotification({ id }).catch(() => {}));
  };
  const clearAll = () => { setItems([]); if (native) Bridge.clearAll().catch(() => {}); };
  const moveApp = (pkg, catId) => setCfg((c) => ({ ...c, appMap: { ...c.appMap, [pkg]: catId } }));
  const addRule = (r) => setCfg((c) => ({ ...c, rules: [...c.rules, { ...r, id: 'r' + Date.now() }] }));

  const ctx = { cfg, setCfg, items, catOf, isRead, markRead, remove, clearAll, moveApp, enabled, filter, setFilter, q, setQ, setTab, setDetail, setRuleDraft, addRule };

  return (
    <div className="app">
      {!enabled && (
        <div className="ban"><span>Notification access is off.</span><button onClick={() => Bridge.openSettings()}>Enable</button></div>
      )}
      <main>
        {tab === 'home' && <HomeScreen {...ctx} />}
        {tab === 'inbox' && <InboxScreen {...ctx} />}
        {tab === 'calendar' && <CalendarScreen {...ctx} />}
        {tab === 'manage' && <ManageScreen {...ctx} />}
        {tab === 'settings' && <SettingsScreen {...ctx} />}
      </main>
      <nav>
        {[['home', Home, 'Home'], ['inbox', InboxIcon, 'Inbox'], ['calendar', CalendarDays, 'Calendar'], ['manage', LayoutGrid, 'Manage'], ['settings', Cog, 'Settings']].map(([k, I, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><I size={20} />{l}</button>
        ))}
      </nav>
      {detail && <DetailDialog n={detail} ctx={ctx} />}
      {ruleDraft && <RuleDialog draft={ruleDraft} ctx={ctx} />}
    </div>
  );
}

/* ---------- notification row ---------- */
function Row({ g, ctx, edit, sel, toggleSel }) {
  const { cfg, catOf, isRead, markRead, remove, moveApp } = ctx;
  const n = g.first, cat = catOf(n);
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState(false);
  const ids = g.list.map((x) => x.id);
  const checked = sel && ids.every((i) => sel.has(i));
  const unread = g.list.some((x) => !isRead(x));
  const sensitive = cfg.blur && SENSITIVE.test(`${n.title} ${n.text}`) && !show;
  return (
    <div className="n" onClick={() => { if (edit) { toggleSel(ids); return; } setOpen(!open); markRead(ids); }}>
      {edit && <span className={'cb' + (checked ? ' k' : '')}>{checked && <Check size={12} />}</span>}
      <div className="pic" style={{ background: hue(n.app) }}>{initials(n.title || n.app)}</div>
      <div className="b">
        <div className="r"><b>{n.title || n.app}</b><span className="mu">{fmtTime(n.time)}{unread && <span className="dot" />}</span></div>
        <div className={'x' + (sensitive ? ' blur' : '')} onClick={(e) => { if (sensitive) { e.stopPropagation(); setShow(true); } }}>{n.text}</div>
        <span className="tag">{n.app}</span><span className="tag">{cat.name}</span>
        {open && !edit && (
          <div onClick={(e) => e.stopPropagation()}>
            {g.list.slice(1, 6).map((x) => <div key={x.id} className="old"><span className="mu">{fmtDate(x.time)} {fmtTime(x.time)}</span> {x.text}</div>)}
            {g.list.length > 6 && <div className="mu">+{g.list.length - 6} more</div>}
            <div className="acts">
              <select value={cat.id} onChange={(e) => moveApp(n.pkg, e.target.value)}>
                {cfg.cats.map((c) => <option key={c.id} value={c.id}>Move {n.app} to {c.name}</option>)}
              </select>
              <button className="btn s dg" onClick={() => remove(ids)}><Trash2 size={14} /></button>
            </div>
          </div>
        )}
      </div>
      {g.list.length > 1 ? <span className="cnt">{g.list.length}</span> : !unread && <Check size={16} className="chk" />}
    </div>
  );
}

/* ---------- Home ---------- */
function HomeScreen(p) {
  const { items, cfg, catOf, isRead, setFilter, setTab, setQ, q } = p;
  const today = startOfDay(Date.now());
  const todays = items.filter((n) => n.time >= today).length;
  const h = new Date().getHours();
  return (
    <>
      <div className="top">
        <div className="who"><div className="pic big">N</div><div><div className="mu">{h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}</div><b>Your notifications</b></div></div>
        <div className="ic"><Bell size={18} /></div>
      </div>
      <div className="two">
        <div><div className="mu">Today</div><b className="lg">{new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}</b></div>
        <div style={{ textAlign: 'right' }}><div className="mu">Captured</div><b className="lg">{todays} today</b></div>
      </div>
      <div className="srch"><Search size={16} /><input placeholder="Search by app, title or text" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setTab('inbox')} /></div>
      <div className="lbl">Categories</div>
      {cfg.cats.map((c) => {
        const un = items.filter((n) => catOf(n).id === c.id && !isRead(n)).length;
        return (
          <div key={c.id} className="fold" onClick={() => { setFilter(c.id); setTab('inbox'); }}>
            <Folder size={18} /><b>{c.name}</b><span className="rd">{un ? `${un} to read` : 'All read'}</span>
          </div>
        );
      })}
      <div className="lbl">Latest</div>
      {groupItems(items.slice(0, 12)).slice(0, 3).map((g) => <Row key={g.key} g={g} ctx={p} />)}
      {!items.length && <p className="empty">No notifications captured yet.</p>}
    </>
  );
}

/* ---------- Inbox ---------- */
function InboxScreen(p) {
  const { items, cfg, catOf, isRead, filter, setFilter, q, setQ, remove } = p;
  const [sort, setSort] = useState('new');
  const [edit, setEdit] = useState(false);
  const [sel, setSel] = useState(new Set());
  const list = useMemo(() => {
    let l = items.filter((n) => {
      if (filter === 'unread' && isRead(n)) return false;
      if (filter !== 'all' && filter !== 'unread' && catOf(n).id !== filter) return false;
      return `${n.app} ${n.title} ${n.text}`.toLowerCase().includes(q.toLowerCase());
    });
    if (sort === 'old') l = [...l].reverse();
    if (sort === 'app') l = [...l].sort((a, b) => a.app.localeCompare(b.app));
    return groupItems(l);
  }, [items, filter, q, sort, catOf, isRead]);
  const unreadAll = items.filter((n) => !isRead(n)).length;
  const allIds = list.flatMap((g) => g.list.map((x) => x.id));
  const toggleSel = (ids) => setSel((s) => { const x = new Set(s); const all = ids.every((i) => x.has(i)); ids.forEach((i) => (all ? x.delete(i) : x.add(i))); return x; });
  const exit = () => { setEdit(false); setSel(new Set()); };
  return (
    <>
      <div className="top">
        <span className="link" onClick={() => (edit ? exit() : setEdit(true))}>{edit ? 'Done' : 'Edit'}</span>
        <h1>App Notifications</h1>
        {edit ? <X size={22} className="xb" onClick={exit} /> : <Pencil size={18} className="acc" onClick={() => setEdit(true)} />}
      </div>
      <div className="srch"><Search size={16} /><input placeholder="Search notifications" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest</option><option value="old">Oldest</option><option value="app">App</option></select></div>
      <div className="tabs">
        <span className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All</span>
        <span className={filter === 'unread' ? 'on' : ''} onClick={() => setFilter('unread')}>Unread <i className="cnt pu">{unreadAll}</i></span>
        {cfg.cats.map((c) => <span key={c.id} className={filter === c.id ? 'on' : ''} onClick={() => setFilter(c.id)}>{c.name}</span>)}
      </div>
      {edit && (
        <div className="sel">
          <span className="mu">Select all ({allIds.length})</span>
          <span className="ic">
            <CheckCheck size={18} onClick={() => setSel(sel.size === allIds.length ? new Set() : new Set(allIds))} />
            <Trash2 size={18} className="red" onClick={() => { if (sel.size) { remove([...sel]); setSel(new Set()); } }} />
          </span>
        </div>
      )}
      {list.map((g) => <Row key={g.key} g={g} ctx={p} edit={edit} sel={sel} toggleSel={toggleSel} />)}
      {!list.length && <p className="empty">Nothing here.</p>}
    </>
  );
}

/* ---------- Calendar ---------- */
function CalendarScreen(p) {
  const { items, catOf } = p;
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [range, setRange] = useState(() => { const t = startOfDay(Date.now()); return [t, t]; });
  const counts = useMemo(() => { const m = {}; items.forEach((n) => { const k = startOfDay(n.time); m[k] = (m[k] || 0) + 1; }); return m; }, [items]);
  const y = month.getFullYear(), mo = month.getMonth();
  const blanks = (new Date(y, mo, 1).getDay() + 6) % 7;
  const dim = new Date(y, mo + 1, 0).getDate();
  const [s, e] = range;
  const pick = (t) => (s === e && t > s ? setRange([s, t]) : setRange([t, t]));
  const sel = useMemo(() => items.filter((n) => n.time >= s && n.time < e + DAY), [items, s, e]);
  const topApp = useMemo(() => { const m = {}; sel.forEach((n) => (m[n.app] = (m[n.app] || 0) + 1)); return Object.entries(m).sort((a, b) => b[1] - a[1])[0]; }, [sel]);
  const catSummary = useMemo(() => { const m = {}; sel.forEach((n) => { const c = catOf(n).name; m[c] = (m[c] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, k]) => `${c} ${k}`).join(', '); }, [sel, catOf]);
  const title = s === e ? new Date(s).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) : `${fmtDate(s)} – ${fmtDate(e)}`;
  return (
    <>
      <div className="top"><span /><h1>Calendar</h1><span /></div>
      <div className="mon">
        <ChevronLeft size={18} onClick={() => setMonth(new Date(y, mo - 1, 1))} />
        <span>{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</span>
        <ChevronRight size={18} onClick={() => setMonth(new Date(y, mo + 1, 1))} />
      </div>
      <div className="cg">
        {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((d) => <b key={d}>{d}</b>)}
        {Array.from({ length: blanks }).map((_, i) => <span key={'b' + i} />)}
        {Array.from({ length: dim }, (_, i) => {
          const t = new Date(y, mo, i + 1).getTime();
          const cls = (counts[t] ? 'hasn ' : '') + (t >= s && t <= e ? 'in ' : '') + (t === s ? 's ' : '') + (t === e ? 'e' : '');
          return <span key={i} className={cls} onClick={() => pick(t)}>{i + 1}</span>;
        })}
      </div>
      <div className="dt">{title}</div>
      <div className="card">
        <div className="cr"><div className="cc" style={{ background: '#111' }}><Clock size={16} /></div><div><div className="t">{sel.length} notifications</div><div className="x">{s === e ? 'Whole day' : `${Math.round((e - s) / DAY) + 1} days selected`}</div></div></div>
        <div className="cr"><div className="cc pu"><Star size={16} /></div><div><div className="t">Most active</div><div className="x">{topApp ? `${topApp[0]} (${topApp[1]})` : 'No activity'}</div></div></div>
        <div className="cr"><div className="cc" style={{ background: '#16b5e8' }}><Briefcase size={16} /></div><div><div className="t">Categories</div><div className="x">{catSummary || 'Nothing captured'}</div></div></div>
      </div>
      <div className="lbl">Notifications</div>
      {groupItems(sel).map((g) => <Row key={g.key} g={g} ctx={p} />)}
    </>
  );
}

/* ---------- Manage ---------- */
function ManageScreen(p) {
  const { cfg, setCfg, items, setDetail, setRuleDraft } = p;
  const [tab, setTab] = useState('apps');
  const [open, setOpen] = useState({});
  const [name, setName] = useState('');
  const apps = useMemo(() => {
    const m = {};
    items.forEach((n) => { (m[n.pkg] = m[n.pkg] || { pkg: n.pkg, app: n.app, list: [] }).list.push(n); });
    return Object.values(m).sort((a, b) => b.list.length - a.list.length);
  }, [items]);
  const add = () => {
    const t = name.trim(); if (!t) return;
    setCfg((c) => {
      const other = c.cats.find((x) => x.id === 'other');
      return { ...c, cats: [...c.cats.filter((x) => x.id !== 'other'), { id: 'c' + Date.now(), name: t }, ...(other ? [other] : [])] };
    });
    setName('');
  };
  const rename = (id, v) => setCfg((c) => ({ ...c, cats: c.cats.map((x) => (x.id === id ? { ...x, name: v } : x)) }));
  const del = (id) => setCfg((c) => {
    const appMap = {}; Object.entries(c.appMap).forEach(([k, v]) => (appMap[k] = v === id ? 'other' : v));
    return { ...c, cats: c.cats.filter((x) => x.id !== id), appMap };
  });
  const catName = (pkg) => { const id = cfg.appMap[pkg] || autoCat(pkg); return (cfg.cats.find((c) => c.id === id) || cfg.cats.find((c) => c.id === 'other') || cfg.cats[0]).name; };
  const appCount = (id) => apps.filter((a) => (cfg.appMap[a.pkg] || autoCat(a.pkg)) === id).length;
  return (
    <>
      <div className="top"><h1>Manage</h1></div>
      <div className="tabs">
        <span className={tab === 'apps' ? 'on' : ''} onClick={() => setTab('apps')}>Apps ({apps.length})</span>
        <span className={tab === 'cats' ? 'on' : ''} onClick={() => setTab('cats')}>Categories</span>
        <span className={tab === 'rules' ? 'on' : ''} onClick={() => setTab('rules')}>Rules ({cfg.rules.length})</span>
      </div>
      {tab === 'apps' && (
        <>
          <p className="hint">Your notification history. Tap an app to see its notifications, then tap one to create a rule or move it.</p>
          {apps.map((a) => (
            <div key={a.pkg} className={'app' + (open[a.pkg] ? ' open' : '')}>
              <div onClick={() => setOpen({ ...open, [a.pkg]: !open[a.pkg] })}>
                <b>{a.app} ({a.list.length})</b><span className="pill">{catName(a.pkg)}</span><ChevronDown size={16} />
              </div>
              {open[a.pkg] && <div className="sub">{a.list.slice(0, 8).map((n) => (
                <div key={n.id} onClick={() => setDetail(n)}><span>{n.title || n.text}</span><span className="mu">{fmtTime(n.time)}</span></div>
              ))}</div>}
            </div>
          ))}
          {!apps.length && <p className="empty">Apps appear here once they send a notification.</p>}
        </>
      )}
      {tab === 'cats' && (
        <>
          {cfg.cats.map((c) => (
            <div className="row" key={c.id}>
              <Folder size={18} className="acc" />
              <input className="plain" value={c.name} onChange={(e) => rename(c.id, e.target.value)} />
              <span className="mu">{appCount(c.id)} apps</span>
              {c.id !== 'other' && <X size={18} className="red" onClick={() => del(c.id)} />}
            </div>
          ))}
          <div className="row"><input className="plain" placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn s" onClick={add}><Plus size={14} /> Add</button></div>
        </>
      )}
      {tab === 'rules' && (
        <>
          <p className="hint">Rules block or allow notifications by app, title or text. Allow wins over block.</p>
          {cfg.rules.map((r) => (
            <div className="row" key={r.id}>
              <span className={'pill ' + (r.mode === 'allow' ? 'ok' : 'bad')}>{r.mode === 'allow' ? 'Allow' : 'Block'}</span>
              <span className="g">{describeRule(r)}</span>
              <Trash2 size={16} className="mu" onClick={() => setCfg((c) => ({ ...c, rules: c.rules.filter((x) => x.id !== r.id) }))} />
            </div>
          ))}
          <button className="btn" onClick={() => setRuleDraft({})}><Plus size={14} /> Add rule</button>
        </>
      )}
    </>
  );
}

/* ---------- Settings ---------- */
function SettingsScreen({ cfg, setCfg, enabled, clearAll }) {
  const toggleOff = (id) => setCfg((c) => { const off = { ...c.off }; if (off[id]) delete off[id]; else off[id] = Date.now(); return { ...c, off }; });
  return (
    <>
      <div className="top"><h1>Settings</h1></div>
      <div className="row top-a">
        <Bell size={18} className="acc" />
        <div className="g"><b>Enable notification capture</b>
          <div className="mu">{enabled ? 'Records stay on this device.' : 'Notification Access is off.'}</div>
          {!enabled && <button className="btn s" onClick={() => Bridge.openSettings()}>Open access settings</button>}
          {enabled && native && <div className="link" onClick={() => Bridge.openSettings()}>Manage access</div>}
        </div>
        <Switch on={!cfg.paused} onChange={() => setCfg({ ...cfg, paused: !cfg.paused })} />
      </div>
      <div className="lbl h">Privacy</div>
      <div className="row"><span className="g">Hide OTPs and codes</span><Switch on={cfg.blur} onChange={() => setCfg({ ...cfg, blur: !cfg.blur })} /></div>
      <div className="row"><span className="g">Keep records on device only</span><Switch on locked /></div>
      <div className="lbl h">Appearance</div>
      <div className="row"><span className="g">Light theme</span><Switch on={cfg.theme === 'light'} onChange={() => setCfg({ ...cfg, theme: cfg.theme === 'light' ? 'dark' : 'light' })} /></div>
      <div className="lbl h">Categories to capture</div>
      <div className="mu sp">Turn a category off to stop saving its new notifications. Existing records stay.</div>
      {cfg.cats.map((c) => <div className="row" key={c.id}><span className="g">{c.name}</span><Switch on={!cfg.off[c.id]} onChange={() => toggleOff(c.id)} /></div>)}
      <button className="btn dg" onClick={() => confirm('Delete all stored notifications?') && clearAll()}><Trash2 size={14} /> Clear all records</button>
    </>
  );
}

/* ---------- dialogs ---------- */
function DetailDialog({ n, ctx }) {
  const { cfg, catOf, moveApp, setDetail, setRuleDraft, addRule } = ctx;
  return (
    <div className="dlg" onClick={() => setDetail(null)}>
      <div onClick={(e) => e.stopPropagation()}>
        <b className="dh">Notification details</b>
        <table><tbody>
          <tr><td>App</td><td>{n.app}</td></tr>
          <tr><td>Title</td><td>{n.title}</td></tr>
          <tr><td>Text</td><td>{n.text}</td></tr>
          <tr><td>Time</td><td>{fmtFull(n.time)}</td></tr>
          <tr><td>Move</td><td><select value={catOf(n).id} onChange={(e) => moveApp(n.pkg, e.target.value)}>{cfg.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></td></tr>
        </tbody></table>
        <div className="two2">
          <button className="btn g" onClick={() => setDetail(null)}>Close</button>
          <button className="btn" onClick={() => { setDetail(null); setRuleDraft({ pkg: n.pkg, appName: n.app, title: n.title }); }}>Create rule</button>
        </div>
        <div className="link c" onClick={() => { addRule({ mode: 'block', pkg: n.pkg, appName: n.app }); setDetail(null); }}>Stop monitoring {n.app}</div>
      </div>
    </div>
  );
}

function RuleDialog({ draft, ctx }) {
  const { setRuleDraft, addRule } = ctx;
  const [mode, setMode] = useState('block');
  const [title, setTitle] = useState(draft.title || '');
  const [titleRx, setTitleRx] = useState(false);
  const [text, setText] = useState('');
  const [textRx, setTextRx] = useState(false);
  const [err, setErr] = useState('');
  const save = () => {
    const t = title.trim(), x = text.trim();
    if (!t && !x && !draft.pkg) { setErr('Enter a title or text filter.'); return; }
    try { if (titleRx && t) new RegExp(t); if (textRx && x) new RegExp(x); } catch (e) { setErr('That regex isn\'t valid.'); return; }
    addRule({ mode, pkg: draft.pkg || '', appName: draft.appName || '', title: t, titleRx, text: x, textRx });
    setRuleDraft(null);
  };
  return (
    <div className="dlg" onClick={() => setRuleDraft(null)}>
      <div onClick={(e) => e.stopPropagation()}>
        <b className="dh">Add new rule{draft.appName ? ` (${draft.appName})` : ''}</b>
        <Seg value={mode} onChange={setMode} options={[['block', 'BLOCK'], ['allow', 'ALLOW']]} />
        <div className="mu">Title filter (optional)</div>
        <input value={title} onChange={(e) => { setTitle(e.target.value); setErr(''); }} />
        <Seg value={titleRx ? 'rx' : 'c'} onChange={(v) => setTitleRx(v === 'rx')} options={[['c', 'CONTAINS'], ['rx', 'REGEX']]} />
        <div className="mu">Text filter (optional)</div>
        <input value={text} placeholder="Tap for more options" onChange={(e) => { setText(e.target.value); setErr(''); }} />
        <Seg value={textRx ? 'rx' : 'c'} onChange={(v) => setTextRx(v === 'rx')} options={[['c', 'CONTAINS'], ['rx', 'REGEX']]} />
        {err && <div className="err">{err}</div>}
        <div className="two2">
          <button className="btn g" onClick={() => setRuleDraft(null)}>Cancel</button>
          <button className="btn" onClick={save}>Save rule</button>
        </div>
      </div>
    </div>
  );
}
