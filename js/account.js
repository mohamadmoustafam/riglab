/*
 * account.js - sign in / create account (#login) with its animations,
 * and the "My orders" page (#account).
 *
 * Two ways passwords are checked:
 *   - on XAMPP (SRV.on): PHP checks them against MySQL (password_hash / password_verify)
 *   - offline demo: accounts are kept in this browser (ACC). The password is never
 *     stored, only a SHA-256 "hash" of salt + password. A hash cannot be turned back
 *     into the password; to check a login we hash what was typed and compare.
 */

// back = where to go after signing in (cart, admin...). mode = "in" (sign in) or "up" (create account)
let back = "account",
  mode = "in";
// setMode("in" | "up"): switches the form between Sign in and Create account (shows/hides the name field, changes texts)
let setMode = function (m) {
  mode = m;
  const up = m === "up";
  $("#tog").classList.toggle("up", up);
  $a("#tog button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === m));
  $("#nameF").hidden = !up;
  $("#asub").textContent = up ? "Create account" : "Sign in";
  $("#ah").textContent = up ? "Create your account" : "Welcome back";
  $("#ap2").textContent = up
    ? "One account for orders, saved builds and delivery details."
    : "Sign in to check out and follow your orders.";
  $("#aerr").textContent = "";
};
// the two tabs at the top of the form
$("#tog").addEventListener("click", (e) => {
  const b = e.target.closest("[data-m]");
  if (b) setMode(b.dataset.m);
});
// the eye button shows / hides the password
$("#eye").onclick = () => {
  const i = $("#ap");
  i.type = i.type === "password" ? "text" : "password";
  $("#eye").setAttribute("aria-label", i.type === "password" ? "Show password" : "Hide password");
};
/*
 * sha(text) -> SHA-256 hash as hex text, using the browser's built-in crypto.
 * If crypto is not available (very old browser / not https) a simple fallback hash is used.
 */
const sha = async (t) => {
  try {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
    return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    let h = 5381;
    for (const c of t) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
    return "x" + h.toString(16);
  }
};
// ACC = offline accounts: { "email": { name, salt, hash, admin? } }
let ACC = {};
try {
  ACC = JSON.parse(store.get("riglab-accounts") || "{}");
} catch (e) {}
const saveAcc = () => store.set("riglab-accounts", JSON.stringify(ACC));
// creates the default admin account (admin@riglab.com / admin123) the first time. accReady = a Promise that finishes when it is ready.
const accReady = (async () => {
  if (!ACC["admin@riglab.com"]) {
    const salt = "rl-admin";
    ACC["admin@riglab.com"] = {
      name: "Admin",
      salt,
      hash: await sha(salt + "admin123"),
      admin: true,
    };
    saveAcc();
  }
})();
// strength(password) -> 0..5 points: length 6+, length 10+, upper AND lower case, a digit, a symbol
function strength(p) {
  let n = 0;
  if (p.length >= 6) n++;
  if (p.length >= 10) n++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) n++;
  if (/\d/.test(p)) n++;
  if (/[^A-Za-z0-9]/.test(p)) n++;
  return n;
}
// while typing the password: reset the red/green state and update the strength bar (create-account mode only)
$("#ap").addEventListener("input", () => {
  $("#pwF").classList.remove("good", "wrong");
  $("#lock").className = "lock";
  if (mode !== "up") return;
  const n = strength($("#ap").value),
    c = ["var(--bad)", "var(--bad)", "var(--warn)", "var(--warn)", "var(--ok)", "var(--ok)"][n];
  $("#meter i").style.setProperty("--w", (n / 5) * 100 + "%");
  $("#meter i").style.setProperty("--mc", c);
  $("#mtx").textContent = ["Too short", "Weak", "Fair", "Good", "Strong", "Very strong"][n];
});
// extend setMode: also show the strength bar only in create-account mode and reset the lock
const _setMode = setMode;
setMode = (m) => {
  _setMode(m);
  $("#meter").hidden = m !== "up";
  $("#lock").className = "lock";
  $("#pwF").classList.remove("good", "wrong", "checking");
};
/*
 * welcome(): the success animation after signing in.
 * A blue wave grows from the button to fill the screen, a check mark draws itself,
 * confetti (140 small rectangles with gravity) bursts from the centre, and
 * "Welcome back, name!" appears. Returns a Promise that finishes after ~1.9 s.
 */
function welcome(name, isNew, from) {
  const w = document.createElement("div");
  w.className = "welcome";
  const r = from.getBoundingClientRect(),
    cx = r.left + r.width / 2,
    cy = r.top + r.height / 2,
    sc = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) / 20 + 2;
  w.innerHTML = `<div class="wave" style="left:${cx - 20}px;top:${cy - 20}px;--sc:${sc}"></div><canvas class="confetti"></canvas><div class="card2"><svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="37"/><path d="M26 43l11 11 21-23"/></svg><h2>${isNew ? "Welcome to RigLab" : "Welcome back"}, ${esc(name)}!</h2><p>${isNew ? "Your account is ready." : "Signed in. Taking you there…"}</p></div>`;
  document.body.append(w);
  const cv = w.querySelector("canvas"),
    x = cv.getContext("2d");
  cv.width = innerWidth;
  cv.height = innerHeight;
  const cols = ["#ffffff", "#5fe1ff", "#ffd166", "#ff6fae", "#7cf29a", "#9db8ff"],
    bits = [...Array(140)].map(() => {
      const a = Math.random() * 6.28,
        v = 6 + Math.random() * 12;
      return {
        x: innerWidth / 2,
        y: innerHeight / 2,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 6,
        r: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 0.4,
        c: cols[(Math.random() * cols.length) | 0],
        s: 5 + Math.random() * 7,
      };
    });
  const t0 = performance.now();
  const f = (now) => {
    if (!w.isConnected) return;
    if (now - t0 < 500) {
      requestAnimationFrame(f);
      return;
    }
    x.clearRect(0, 0, cv.width, cv.height);
    for (const b of bits) {
      b.vy += 0.32;
      b.vx *= 0.99;
      b.x += b.vx;
      b.y += b.vy;
      b.r += b.vr;
      x.save();
      x.translate(b.x, b.y);
      x.rotate(b.r);
      x.fillStyle = b.c;
      x.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
      x.restore();
    }
    if (now - t0 < 2600) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
  return new Promise((res) =>
    setTimeout(
      () => {
        res();
        w.classList.add("out");
        setTimeout(() => w.remove(), 500);
      },
      RM ? 300 : 1900,
    ),
  );
}
/*
 * Submit of the sign-in / create-account form.
 *   up = creating an account, em = email, pw = password, nm = name
 *   lock = the padlock icon, pf = the password field, b = the submit button
 */
$("#authf").addEventListener("submit", async (e) => {
  e.preventDefault();
  const up = mode === "up",
    em = $("#ae").value.trim().toLowerCase(),
    pw = $("#ap").value,
    nm = $("#an").value.trim(),
    f = $("#authf"),
    lock = $("#lock"),
    pf = $("#pwF"),
    b = $("#asub");
  // fail(message): show the error, shake the form, turn the padlock red (and the password box red if the password is the problem)
  const fail = (m, pwBad) => {
    $("#aerr").textContent = m;
    f.classList.remove("shake");
    void f.offsetWidth;
    f.classList.add("shake");
    lock.className = "lock";
    void lock.offsetWidth;
    lock.className = "lock bad";
    pf.classList.remove("checking");
    pf.classList.toggle("wrong", !!pwBad);
    b.disabled = false;
    b.textContent = up ? "Create account" : "Sign in";
  };
  $("#aerr").textContent = "";
  pf.classList.remove("good", "wrong");
  // first the simple checks in the browser
  if (up && !nm) return fail("Enter your name.");
  if (!/^\S+@\S+\.\S+$/.test(em)) return fail("Enter a valid email address.");
  // creating an account with a weak password (strength under "Good"): the slingshot
  // throws it off the page (js/slingshot.js), then the error explains what to use
  if (up && strength(pw) < 3) {
    b.disabled = true;
    await slingshot($("#ap"));
    $("#ap").focus();
    return fail(
      "Too weak, so it got thrown out! Use 10+ characters with upper & lower case, a number and a symbol.",
      true,
    );
  }
  // signing in with a wrong password: the same slingshot throws it off the page, then the error shows
  const wrongPw = async (m) => {
    pf.classList.remove("checking");
    lock.className = "lock";
    await slingshot($("#ap"));
    fail(m, true);
    $("#ap").focus();
  };
  if (pw.length < 6) {
    if (up || !pw) return fail("Password must be at least 6 characters.", true);
    b.disabled = true;
    return wrongPw("Wrong password. Check it and try again.");
  }
  // "checking" state: spinner in the button, the padlock wiggles, a light sweeps over the password box
  b.innerHTML = '<span class="spin"></span>';
  b.disabled = true;
  lock.className = "lock checking";
  pf.classList.add("checking");
  // ON XAMPP: ask PHP (api.php?action=login or register). wait = at least 0.9 s so the animation can be seen.
  if (SRV.on) {
    const wait = new Promise((r) => setTimeout(r, RM ? 0 : 900));
    let j;
    try {
      j = await api(up ? "register" : "login", { name: nm, email: em, password: pw });
    } catch (err) {
      await wait;
      const bad = /password/i.test(err.message);
      return bad && !up ? wrongPw(err.message) : fail(err.message, bad);
    }
    await wait;
    pf.classList.remove("checking");
    pf.classList.add("good");
    lock.className = "lock ok";
    b.textContent = "✓";
    user = j.user;
    save();
    updAcc();
    await syncServer();
    await welcome(user.name, up, b);
    $("#ap").value = "";
    b.disabled = false;
    setMode("in");
    // staff (Main Admin, Co-Admin, Host) go to the dashboard, customers stay in the shop
  if (user.admin && (SRV.php || SRV.cloud)) location.href = "admin/";
  else location.hash = user.admin && back === "account" ? "admin" : back;
    return;
  }
  // OFFLINE: check the account stored in this browser
  await accReady;
  const wait = new Promise((r) => setTimeout(r, RM ? 0 : 900));
  const a = ACC[em];
  let ok = false,
    name = nm,
    isNew = false;
  if (up) {
    if (a) {
      await wait;
      return fail("An account with this email already exists. Sign in instead.");
    }
    // new account: a random salt is added before hashing, so two equal passwords get different hashes
    const salt = Math.random().toString(36).slice(2, 10);
    ACC[em] = { name: nm, salt, hash: await sha(salt + pw) };
    saveAcc();
    ok = true;
    isNew = true;
  } else {
    if (!a) {
      await wait;
      return fail("No account uses this email. Create one first.");
    }
    // sign in: hash what was typed with the saved salt and compare it with the saved hash
    ok = (await sha(a.salt + pw)) === a.hash;
    name = a.name;
  }
  await wait;
  if (!ok) return wrongPw("Wrong password. Check it and try again.");
  // correct: padlock opens and turns green, then the welcome animation, then go to the right page
  pf.classList.remove("checking");
  pf.classList.add("good");
  lock.className = "lock ok";
  b.textContent = "✓";
  user = { email: em, name, admin: !!(ACC[em] && ACC[em].admin) };
  save();
  updAcc();
  await welcome(name, isNew, b);
  $("#ap").value = "";
  b.disabled = false;
  setMode("in");
  // staff (Main Admin, Co-Admin, Host) go to the dashboard, customers stay in the shop
  if (user.admin && (SRV.php || SRV.cloud)) location.href = "admin/";
  else location.hash = user.admin && back === "account" ? "admin" : back;
});
// renderLogin(): the floating product cards on the left side of the sign-in page
function renderLogin() {
  $("#floaters").innerHTML = ["g4090", "kraken", "z5", "y60"]
    .map((id) => `<span class="ftile">${pic(byId(id))}</span>`)
    .join("");
}
// renderAccount(): "Hi, name" + the table of this user's orders + Sign out
function renderAccount() {
  if (!user) {
    location.hash = "login";
    return;
  }
  const mine = orders.filter((o) => o.email === user.email);
  $("#aview").innerHTML =
    `<div class="rowhead"><div><h1>Hi, ${esc(user.name)}</h1><p>${esc(user.email)}${user.admin ? " · admin" : ""}</p></div><div class="btns">${user.admin ? '<a class="ghost" href="#admin">Admin dashboard</a>' : ""}<button class="ghost" id="out">Sign out</button></div></div>
 <h2>${user.admin ? "Orders you created" : "My orders"}</h2>${
   mine.length
     ? `<div class="scroll" style="margin-top:14px"><table class="t"><tr><th>Order</th><th>Date</th><th>Items</th><th>Payment</th><th>Status</th><th class="n">Total</th></tr>${mine.map((o) => `<tr><td>#${o.no}</td><td>${o.date}</td><td>${o.items.map((i) => esc(i.label.split(" (")[0]) + (i.q > 1 ? " × " + i.q : "")).join(", ")}</td><td>${payName(o.pay)}${o.card ? ` ···· ${o.card}` : ""}<br><small class="mute">${o.paid ? "Paid" : "Pay on delivery"}</small></td><td><span class="st">${o.status}</span></td><td class="n">${$$(o.total)}</td></tr>`).join("")}</table></div>`
     : '<div class="empty" style="margin-top:14px">No orders yet. <a href="#shop">Start shopping</a></div>'
 }`;
  $("#out").onclick = () => {
    if (SRV.on) {
      api("logout").catch(() => {});
      orders = [];
    }
    user = null;
    save();
    updAcc();
    location.hash = "home";
    toast("Signed out");
  };
}
