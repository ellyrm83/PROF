// PROF – collegamento a Firebase (piano gratuito Spark) e al servizio AI su Cloudflare.
// Fornisce all'app le stesse funzioni che usava dentro Claude: db, user, sample (il prof), dictation (microfono).
(function () {
  const cfg = window.PROF_FIREBASE, AI = (window.PROF_AI || {}).url || "";
  let ready; const whenReady = new Promise(r => (ready = r));
  let impl = {};
  window.claude = { use: n => whenReady.then(() => impl[n] || null) };

  // ---------- schermata di accesso ----------
  const css = `#gate{position:fixed;inset:0;z-index:50;background:linear-gradient(165deg,#1b0838 0%,#4a1170 40%,#c2185b 78%,#ff7a3d 100%);color:#fff7ee;display:grid;place-items:center;padding:20px;font:17px/1.5 "Atkinson Hyperlegible",system-ui,sans-serif}
#gate .box{width:min(420px,100%);background:rgba(20,10,38,.55);padding:22px;border-radius:18px;border:1px solid rgba(255,255,255,.15)}#gate h1{font-family:Anton,Impact,sans-serif;font-weight:400;font-size:64px;line-height:1;margin:0 0 6px;background:linear-gradient(90deg,#ffe08a,#ffb347 40%,#ff4fa3 85%);-webkit-background-clip:text;background-clip:text;color:transparent}#gate p{color:#ffe9f4;margin:4px 0 14px}
#gate label{display:block;font-weight:700;margin:10px 0 4px}#gate input{width:100%;padding:12px;border-radius:10px;border:2px solid #ff4fa3;font-size:17px;background:#fff;color:#18202a;-webkit-text-fill-color:#18202a;caret-color:#1b3fae}#gate input::placeholder{color:#7a8590;-webkit-text-fill-color:#7a8590}
#gate button{min-height:48px;padding:8px 18px;border-radius:12px;border:2px solid #ffd53d;font-weight:700;font-size:16px;margin:12px 8px 0 0;cursor:pointer}
#gate .a{background:linear-gradient(90deg,#ffb347,#ff4fa3);border-color:transparent;color:#1b0838}#gate .b{background:transparent;color:#ffe08a;border-color:#ffe08a}#gate .err{color:#ffb4a8;min-height:1.5em}#gate .s{font-size:14px;color:#9fb0ba}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  const whenDom = f => document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", f) : f();
  function gate(html) { whenDom(() => { let g = document.getElementById("gate"); if (!g) { g = document.createElement("div"); g.id = "gate"; document.body.appendChild(g); } g.innerHTML = '<div class="box">' + html + "</div>"; }); }
  const ungate = () => { const g = document.getElementById("gate"); if (g) g.remove(); };

  if (!cfg || !cfg.apiKey || String(cfg.apiKey).includes("INCOLLA")) { gate("<h1>PROF</h1><p>Manca la configurazione di Firebase: segui il file LEGGIMI.md (passo 4).</p>"); return; }
  if (!window.firebase) { gate("<h1>PROF</h1><p>Non riesco a collegarmi. Controlla la rete e riapri l'app.</p>"); return; }
  firebase.initializeApp(cfg);
  const auth = firebase.auth(), fs = firebase.firestore();
  try { fs.settings({ experimentalAutoDetectLongPolling: true, merge: true }); } catch (e) {}
  try { fs.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) {}

  function login(msg) {
    gate(`<h1>PROF</h1><p>Entra con l'account di PROF. Su tutti i dispositivi si usa lo stesso account: così Adriano ritrova chat, schede e compiti.</p>
      <label for="gem">Email</label><input id="gem" type="email" autocomplete="off" autocapitalize="off" spellcheck="false" style="background:#fff;color:#18202a;-webkit-text-fill-color:#18202a">
      <button class="a" id="gmail" style="display:block;width:100%;margin:22px 0 14px;background:#2e7d32;color:#fff">📧 Entra solo con l'email</button><button class="b" id="ggen" style="display:block;width:100%;margin:0 0 14px">👤 Entra come genitore (poi ti chiede il PIN)</button><button class="b" id="gloc" style="display:block;width:100%;margin:0 0 14px;border-color:#9fb0ba;color:#cfe">➡️ Continua senza accesso (dati di questo dispositivo)</button><p class="s" style="margin:0 0 4px">oppure con la password:</p><label for="gpw">Password (almeno 6 caratteri)</label><input id="gpw" type="password" autocomplete="new-password" style="background:#fff;color:#18202a;-webkit-text-fill-color:#18202a">
      <label style="display:flex;gap:8px;align-items:center;font-weight:400;margin-top:8px"><input type="checkbox" id="gshow" style="width:22px;height:22px">Mostra la password</label>
      <button class="a" id="gin">Entra</button><button class="b" id="gup">Crea l'account (solo la prima volta)</button>
      <p class="err" id="gerr">${msg || ""}</p><p class="s"><button class="b" id="grs" style="min-height:36px;font-size:14px;margin:0">Password dimenticata</button></p>`);
    whenDom(() => {
      const em = () => document.getElementById("gem").value.trim(), pw = () => document.getElementById("gpw").value;
      const fail = e => { const c = e && e.code || ""; const m = { "auth/invalid-credential": "Email o password non corretti. Se è la prima volta, tocca «Crea l'account».", "auth/wrong-password": "Password non corretta.", "auth/user-not-found": "Account non trovato: tocca «Crea l'account».", "auth/email-already-in-use": "Questa email ha già un account: tocca «Entra».", "auth/weak-password": "La password deve avere almeno 6 caratteri.", "auth/invalid-email": "L'email non è scritta bene: controlla che non ci siano spazi o errori.", "auth/missing-password": "Scrivi la password.", "auth/operation-not-allowed": "In Firebase l'accesso con email e password non è attivo (Authentication → Metodo di accesso).", "auth/unauthorized-domain": "In Firebase manca il dominio ellyrm83.github.io (Authentication → Impostazioni → Domini autorizzati).", "auth/network-request-failed": "Nessuna connessione.", "auth/too-many-requests": "Troppi tentativi: aspetta qualche minuto." }[c]; const g = document.getElementById("gerr"); g.textContent = (m || "Errore: " + (e && e.message || e)) + (c ? " [" + c + "]" : ""); g.style.cssText = "color:#fff;background:#b3261e;padding:10px 12px;border-radius:10px;font-weight:700"; busy(false); try { g.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (x) {} };
      const busy = on => { ["gmail","ggen","gin"].forEach(id => { const b = document.getElementById(id); if (b) { b.disabled = on; b.style.opacity = on ? ".6" : ""; } }); if (on) { const g = document.getElementById("gerr"); g.style.cssText = "color:#fff;font-weight:700"; g.textContent = "Accesso in corso…"; try { g.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (x) {} } };
      document.getElementById("gshow").onchange = e => { document.getElementById("gpw").type = e.target.checked ? "text" : "password"; };
      document.getElementById("gmail").onclick = async () => { const e = em().toLowerCase(); if (!e) { document.getElementById("gerr").textContent = "Scrivi l'email."; return; } busy(true); auth.signInWithEmailAndPassword(e, await __pwMail(e)).catch(x => { if (x && (x.code === "auth/invalid-credential" || x.code === "auth/wrong-password")) fail({ code: "", message: "Per questo account l'accesso solo con email non è attivo. Scrivi la password qui sotto e tocca Entra." }); else fail(x); }); };
      document.getElementById("ggen").onclick = () => { try { sessionStorage.setItem("prof-dopo-pin", "genitore"); } catch (e) {} if (location.hash !== "#genitore") history.replaceState(null, "", location.pathname + "#genitore"); if (pw()) { busy(true); auth.signInWithEmailAndPassword(em().toLowerCase(), pw()).catch(fail); } else document.getElementById("gmail").click(); };
      document.getElementById("gloc").onclick = () => window.__startLocal();
      document.getElementById("gin").onclick = () => { if (!pw()) { document.getElementById("gmail").click(); return; } busy(true); auth.signInWithEmailAndPassword(em().toLowerCase(), pw()).catch(fail); };
      document.getElementById("gup").onclick = () => auth.createUserWithEmailAndPassword(em(), pw()).catch(fail);
      document.getElementById("grs").onclick = () => { if (!em()) { document.getElementById("gerr").textContent = "Scrivi prima l'email."; return; } auth.sendPasswordResetEmail(em()).then(() => document.getElementById("gerr").textContent = "Ti ho mandato un'email per cambiare la password.").catch(fail); };
    });
  }
  window.__logout = () => auth.signOut().then(() => location.reload());
  async function __pwMail(e) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(e).trim().toLowerCase() + "|prof-accesso-v1")); return "P" + Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 24); }
  window.__pwMail = __pwMail;
  window.__emailOnly = async () => { const u = auth.currentUser; if (!u) throw { code: "no-user" }; await u.updatePassword(await __pwMail(u.email)); };
  window.__accEmail = () => (auth.currentUser && auth.currentUser.email) || "";
  window.__changePw = pw => auth.currentUser ? auth.currentUser.updatePassword(pw) : Promise.reject({ code: "no-user" });

  // ---------- db (stessa interfaccia usata dall'app) ----------
  const clean = d => JSON.parse(JSON.stringify(d === undefined ? {} : d));
  const err = e => ({ code: e && e.code === "permission-denied" ? "invalid_argument" : e && e.code === "resource-exhausted" ? "resource_exhausted" : "unavailable", message: e && e.message || String(e) });
  const meta = s => ({ fromCache: !!(s.metadata && s.metadata.fromCache), hasPendingWrites: !!(s.metadata && s.metadata.hasPendingWrites) });
  const dsnap = s => ({ id: s.id, exists: s.exists, data: () => (s.exists ? s.data() : undefined), metadata: meta(s) });
  const qsnap = s => { const docs = s.docs.map(dsnap); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: meta(s) }; };
  function docRef(path) { const ref = fs.doc(path); return { id: ref.id, path,
    get: () => ref.get().then(dsnap).catch(e => { throw err(e); }), set: d => ref.set(clean(d)).catch(e => { throw err(e); }),
    update: d => ref.set(clean(d), { merge: true }).catch(e => { throw err(e); }), delete: () => ref.delete().catch(e => { throw err(e); }),
    onSnapshot: (n, b) => ref.onSnapshot(s => n(dsnap(s)), e => b && b(err(e))), collection: c => colRef(path + "/" + c) }; }
  // token con nuovi tentativi: su rete instabile il primo rinnovo può fallire
  async function idTok(){let last;for(let i=0;i<3;i++){try{return await auth.currentUser.getIdToken()}catch(e){last=e;if(!/network/i.test(e?.code||e?.message||''))throw e;await new Promise(r=>setTimeout(r,1200*(i+1)))}}throw last}

  function colRef(path) { const ref = fs.collection(path); return { path,
    doc: id => docRef(path + "/" + (id || ref.doc().id)), add: d => ref.add(clean(d)).then(r => docRef(path + "/" + r.id)),
    get: () => ref.get().then(qsnap).catch(e => { throw err(e); }), onSnapshot: (n, b) => ref.onSnapshot(s => n(qsnap(s)), e => b && b(err(e))),
    where() { return this; }, orderBy() { return this; }, limit() { return this; } }; }
  const db = { doc: docRef, collection: colRef };
  // ---------- modalità senza accesso: solo i dati salvati su questo dispositivo ----------
  const unav = () => Promise.reject({ code: "unavailable", message: "senza accesso" });
  function ldoc(path) { return { id: path.split("/").pop(), path, get: unav, set: () => Promise.resolve(), update: () => Promise.resolve(), delete: () => Promise.resolve(), onSnapshot: () => () => {}, collection: c => lcol(path + "/" + c) }; }
  function lcol(path) { return { path, doc: id => ldoc(path + "/" + (id || Math.random().toString(36).slice(2))), add: () => Promise.resolve(ldoc(path + "/" + Math.random().toString(36).slice(2))), get: unav, onSnapshot: () => () => {}, where() { return this; }, orderBy() { return this; }, limit() { return this; } }; }
  const ldb = { doc: ldoc, collection: lcol };

  // ---------- il prof (Claude, tramite il servizio su Cloudflare) ----------
  const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(blob); });
  // voce naturale (OpenAI, tramite il servizio su Cloudflare): restituisce l'audio mp3
  window.__aiTts = async (text, o = {}) => {
    if (!AI || !auth.currentUser) throw { code: "unavailable" };
    const token = await idTok();
    const r = await fetch(AI.replace(/\/$/, "") + "/tts", { method: "POST", signal: o.signal, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ text, lang: o.lang || "it", voice: o.voice || "" }) });
    if (!r.ok) throw { code: r.status === 402 ? "credit" : "unavailable", message: "HTTP " + r.status + " · " + (await r.text().catch(() => "")).slice(0, 160) };
    try { window.__usage && window.__usage({ kind: "voce", chars: String(text).length }); } catch (e) {}
    return await r.blob();
  };
  async function sample(input, opts = {}) {
    if (!AI) throw { code: "not_granted", message: "Servizio AI non configurato (LEGGIMI, passo 6)." };
    let msgs = typeof input === "string" ? [{ role: "user", content: input }] : input.map(m => ({ role: m.role, content: m.content }));
    msgs = msgs.map(m => ({ role: m.role, content: [{ type: "text", text: String(m.content) }] }));
    // il primo messaggio (istruzioni del prof) resta in memoria per 5 minuti: costa molto meno
    if (msgs.length > 1 && msgs[0].content[0].text.length > 3000) msgs[0].content[0].cache_control = { type: "ephemeral" };
    if (opts.images && opts.images.length) { const last = msgs[msgs.length - 1]; for (const im of opts.images.slice(0, 8)) last.content.unshift({ type: "image", source: { type: "base64", media_type: im.type && im.type.startsWith("image/") ? im.type : "image/jpeg", data: await b64(im) } }); }
    const token = await idTok();
    let r;
    try { r = await fetch(AI, { method: "POST", signal: opts.signal, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ tier: opts.modelTier || "default", messages: msgs, stream: true, web: !!opts.web }) }); }
    catch (e) { if (e && e.name === "AbortError") throw e; throw { code: "unavailable", message: "rete" }; }
    if (!r.ok) { const code = r.status === 402 ? "credit" : r.status === 429 ? "rate_limited" : r.status === 401 || r.status === 403 ? "not_granted" : "unavailable"; let t = await r.text().catch(() => ""); try { const j = JSON.parse(t); t = j.errore ? (j.stato ? "Anthropic " + j.stato + ": " : "") + j.errore : j.error ? "Anthropic: " + (j.error.type || "") + " – " + (j.error.message || "") : t; } catch (e) {} t = "HTTP " + r.status + " · " + String(t).slice(0, 220); throw { code, message: t }; }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = "", text = "", stop = ""; const usage = { tier: opts.modelTier || "default", tag: opts.tag || "" };
    for (;;) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf("\n\n")) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2);
        const line = ev.split("\n").find(l => l.startsWith("data:")); if (!line) continue; let d; try { d = JSON.parse(line.slice(5)); } catch (e) { continue; }
        if (d.type === "content_block_delta" && d.delta && d.delta.type === "text_delta") { text += d.delta.text; if (opts.onText) try { opts.onText({ text, delta: d.delta.text }); } catch (e) {} }
        else if (d.type === "message_start" && d.message) { usage.model = d.message.model || ""; Object.assign(usage, d.message.usage || {}); }
        else if (d.type === "message_delta" && d.delta) { stop = d.delta.stop_reason || stop; if (d.usage) { usage.output_tokens = d.usage.output_tokens || usage.output_tokens; const st = d.usage.server_tool_use; if (st && st.web_search_requests) usage.web = st.web_search_requests; } }
        else if (d.type === "error") throw { code: d.error && d.error.type === "overloaded_error" ? "rate_limited" : "unavailable", message: d.error && d.error.message }; } }
    try { window.__usage && window.__usage({ kind: "testo", ...usage }); } catch (e) {}
    return { text, truncated: stop === "max_tokens" };
  }
  sample.limits = async () => ({ images: true });

  // ---------- microfono: dettatura del browser ----------
  // microfono "intelligente": registra a pezzi e fa trascrivere a OpenAI (capisce italiano e inglese); se non va, usa quello del browser
  function cloudDictation(fallback) {
    if (!AI || !window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fallback;
    // Ascolta con "orecchio": registra solo quando parli e manda la frase appena fai una pausa (niente invii di silenzio)
    let stream = null, rec = null, want = false, state = "idle", useFb = false, queue = Promise.resolve(), stopRes = null, actx = null, an = null, vadT = null, opts = {}, relT = null;
    // il microfono resta "caldo" per 2 minuti dopo l'uso: la volta dopo parte all'istante
    function release() { clearTimeout(relT); relT = setTimeout(() => { if (want) return; try { stream && stream.getTracks().forEach(t => t.stop()); } catch (e) {} stream = null; try { actx && actx.close(); } catch (e) {} actx = an = null; }, 120000); }
    const H = { p: new Set(), f: new Set(), s: new Set() };
    const emit = (k, v) => H[k].forEach(f => { try { f(v); } catch (e) {} });
    const set = (s, reason) => { state = s; emit("s", reason ? { state: s, reason } : { state: s }); };
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || "";
    const ECO = /studente italiano|parla con il suo professore|english speaking practice|trascrivi esattamente|senza tradurre|sottotitoli|grazie per la visione|amara\.org|iscriviti al canale/i;
    async function send(blob, endOfTurn) {
      if (blob.size < 2500 || !blob.__speech) return;
      const token = await idTok();
      const hd = { "Content-Type": blob.type || mime || "audio/webm", Authorization: "Bearer " + token };
      if (/^(it|en)$/.test(opts.language || "")) hd["X-Lingua"] = opts.language;
      const pr = String(opts.prompt || "").slice(0, 500); if (pr) hd["X-Contesto"] = encodeURIComponent(pr);
      const r = await fetch(AI.replace(/\/$/, "") + "/stt", { method: "POST", headers: hd, body: blob });
      if (!r.ok) throw { code: r.status === 503 ? "nokey" : "unavailable" };
      const j = await r.json(); const t = String(j.text || "").trim(); try { window.__usage && window.__usage({ kind: "micro", sec: blob.__sec || 5 }); } catch (e) {}
      const norm = x => x.toLowerCase().replace(/[^a-zà-ù0-9 ]/gi, " ").replace(/\s+/g, " ").trim();
      const eco2 = (() => { const p = norm(opts.prompt || ""), q = norm(t); if (!p || q.length < 4) return false; if (p.includes(q)) return true; const w = q.split(" "), P = new Set(p.split(" ")); return w.length >= 4 && w.filter(x => P.has(x)).length / w.length > 0.85; })();
      if (t && t.length > 1 && !ECO.test(t) && !eco2) emit("f", { text: " " + t, endOfTurn });
    }
    function level() { if (!an) return 0; const a = new Float32Array(an.fftSize); an.getFloatTimeDomainData(a); let s2 = 0; for (const x of a) s2 += x * x; return Math.sqrt(s2 / a.length); }
    function segment() {
      const chunks = []; const r = rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      let speech = false, lastVoice = 0, speechMs = 0, floor = 0.006; const t0 = Date.now();
      r.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      r.onstop = () => { clearInterval(vadT); const blob = new Blob(chunks, { type: r.mimeType || mime || "audio/webm" }); blob.__sec = (Date.now() - t0) / 1000; blob.__speech = speech && speechMs > 250;
        if (blob.__speech) emit("p", { text: "…sto capendo" });
        queue = queue.then(() => send(blob, r.__end)).catch(e => { if (e && e.code === "nokey" && fallback) { useFb = true; } }).then(() => { if (want) emit("p", { text: "Ti ascolto…" }); else emit("p", { text: "" }); });
        if (want) segment(); else { release(); queue.then(() => { set("idle", "stopped"); if (stopRes) { stopRes(); stopRes = null; } }); } };
      r.start(250); emit("p", { text: "Ti ascolto…" });
      let last = Date.now();
      vadT = setInterval(() => { const now = Date.now(), dt = now - last; last = now; const l = level();
        if (!speech) floor = floor * 0.95 + Math.min(l, 0.05) * 0.05;
        const voice = l > Math.max(0.018, floor * 3);
        if (voice) { speech = true; lastVoice = now; speechMs += dt; }
        const len = now - t0;
        if (speech && now - lastVoice > (opts.pause || 1100) && r.state === "recording") { r.__end = true; r.stop(); }
        else if (!speech && len > 15000 && r.state === "recording") r.stop();
        else if (len > 45000 && r.state === "recording") r.stop();
      }, 80);
    }
    const api = {
      async start(o) { opts = o || {}; if (useFb && fallback) return fallback.start(o);
        clearTimeout(relT); set("listening");
        if (!stream || !stream.getTracks().some(t => t.readyState === "live")) {
          try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
          catch (e) { set("idle", "error"); return Promise.reject({ code: e && e.name === "NotAllowedError" ? "not_granted" : "unavailable" }); }
          try { actx = new (window.AudioContext || window.webkitAudioContext)(); const src = actx.createMediaStreamSource(stream); an = actx.createAnalyser(); an.fftSize = 1024; src.connect(an); } catch (e) { an = null; }
        } else { try { actx && actx.state === "suspended" && actx.resume(); } catch (e) {} }
        want = true; segment(); },
      stop() { if (useFb && fallback && fallback.active()) return fallback.stop(); want = false; clearInterval(vadT);
        if (!rec || rec.state !== "recording") { set("idle", "stopped"); return Promise.resolve(); }
        set("finishing"); return new Promise(r => { stopRes = r; try { rec.stop(); } catch (e) { r(); } }); },
      active: () => (useFb && fallback ? fallback.active() : state !== "idle"),
      onPartial: f => { H.p.add(f); const u = fallback && fallback.onPartial(f); return () => { H.p.delete(f); u && u(); }; },
      onFinal: f => { H.f.add(f); const u = fallback && fallback.onFinal(f); return () => { H.f.delete(f); u && u(); }; },
      onState: f => { H.s.add(f); const u = fallback && fallback.onState(f); return () => { H.s.delete(f); u && u(); }; },
    };
    return api;
  }

  function dictation() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return null;
    let rec = null, want = false, state = "idle", lang = "it-IT", stopRes = null;
    const H = { p: new Set(), f: new Set(), s: new Set() };
    const emit = (k, v) => H[k].forEach(f => { try { f(v); } catch (e) {} });
    const set = (s, reason) => { state = s; emit("s", reason ? { state: s, reason } : { state: s }); };
    function make() { rec = new SR(); rec.lang = lang; rec.continuous = true; rec.interimResults = true;
      rec.onresult = e => { let part = ""; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) emit("f", { text: " " + t.trim() }); else part += t; } emit("p", { text: part }); };
      rec.onerror = e => { if (e.error === "not-allowed" || e.error === "service-not-allowed") { want = false; set("idle", "not_granted"); } };
      rec.onend = () => { emit("p", { text: "" }); if (want) { try { rec.start(); return; } catch (e) {} } set("idle", stopRes ? "stopped" : "viewer_stopped"); if (stopRes) { stopRes(); stopRes = null; } }; }
    return {
      start(o) { lang = o && o.language === "en" ? "en-GB" : "it-IT"; want = true; make(); try { rec.start(); set("listening"); return Promise.resolve(); } catch (e) { want = false; return Promise.reject({ code: "upstream_error", message: String(e) }); } },
      stop() { want = false; if (!rec || state === "idle") return Promise.resolve(); set("finishing"); return new Promise(r => { stopRes = r; try { rec.stop(); } catch (e) { r(); } }); },
      active: () => state !== "idle",
      onPartial: f => (H.p.add(f), () => H.p.delete(f)), onFinal: f => (H.f.add(f), () => H.f.delete(f)), onState: f => (H.s.add(f), () => H.s.delete(f)),
    };
  }

  // ---------- avvio ----------
  function bootLocal() { const user = { id: async () => "locale", isOwner: async () => true, canEdit: async () => true, can: async () => true, email: async () => "" };
    impl = { db: ldb, user, sample, dictation: cloudDictation(dictation()) }; ungate(); ready();
    whenDom(() => { const b = document.createElement("div"); b.id = "locBar"; b.style.cssText = "position:fixed;left:0;right:0;top:0;z-index:99;background:#b3261e;color:#fff;font:600 14px system-ui;padding:8px 12px;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap"; b.innerHTML = 'Senza accesso: vedi i dati salvati su questo dispositivo, ma il prof non risponde e le modifiche non si sincronizzano. <button id="locIn" style="background:#fff;color:#b3261e;border:0;border-radius:8px;padding:6px 12px;font-weight:700">Accedi</button>'; document.body.appendChild(b); document.body.style.paddingTop = (b.offsetHeight + 4) + "px"; document.getElementById("locIn").onclick = () => { try { localStorage.removeItem("prof-locale"); } catch (e) {} location.reload(); }; }); }
  window.__startLocal = () => { try { localStorage.setItem("prof-locale", "1"); } catch (e) {} if (!started) { started = true; bootLocal(); } };
  let started = false;
  auth.onAuthStateChanged(async u => {
    if (!u) { let loc = false; try { loc = localStorage.getItem("prof-locale") === "1"; } catch (e) {} if (loc && !started) { started = true; bootLocal(); return; } login(); return; }
    try { localStorage.removeItem("prof-locale"); } catch (e) {}
    if (started) return; started = true;
    // la prima persona che entra diventa la proprietaria: solo il suo account può usare PROF
    try { const o = await fs.doc("config/owner").get(); if (!o.exists) await fs.doc("config/owner").set({ uid: u.uid, creato: new Date().toISOString() });
      else if (o.data().uid !== u.uid) { gate("<h1>PROF</h1><p>Questo account non è quello di PROF. Entra con l'account di casa.</p><button class='b' onclick='__logout()'>Esci</button>"); return; } }
    catch (e) { if (e && e.code === "permission-denied") { gate("<h1>PROF</h1><p>Questo account non è quello di PROF. Entra con l'account di casa.</p><button class='b' onclick='__logout()'>Esci</button>"); return; } }
    const user = { id: async () => u.uid, isOwner: async () => true, canEdit: async () => true, can: async () => true, email: async () => u.email };
    impl = { db, user, sample, dictation: cloudDictation(dictation()) };
    ungate(); ready();
  });
})();
