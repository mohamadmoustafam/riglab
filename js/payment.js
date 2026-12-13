/*
 * payment.js - the Visa / Mastercard checkout window (3 steps), a DEMO:
 * no money is taken and card numbers are never saved or sent anywhere.
 *
 *   Step 1  card details, with a live card picture that flips to show the CVV
 *   Step 2  "3-D Secure": a 6-digit code arrives as a fake SMS and must be typed
 *   Step 3  processing -> approved
 *
 * cardPay() returns a Promise: it resolves with { last4, brand } when the payment
 * is approved, or with null if the user closes the window.
 */

/*
 * luhn(number): the Luhn check that every real card number passes. From the right,
 * double every second digit (subtract 9 if it becomes > 9), add everything up:
 * the total must end in 0. It catches typing mistakes (4242 4242 4242 4242 passes).
 */
const luhn = (n) => {
  let s = 0,
    d = false;
  for (let i = n.length - 1; i >= 0; i--) {
    let x = +n[i];
    if (d) {
      x *= 2;
      if (x > 9) x -= 9;
    }
    s += x;
    d = !d;
  }
  return s % 10 === 0;
};
// brandOf(number): starts with 4 -> Visa; 51-55 or 22-27 -> Mastercard
const brandOf = (n) => (/^4/.test(n) ? "Visa" : /^(5[1-5]|2[2-7])/.test(n) ? "Mastercard" : "");
// cardPay(amount, phone): opens the payment window over the page
function cardPay(amount, phone) {
  return new Promise((done) => {
    // ov = the dark overlay, with the window inside it
    const ov = document.createElement("div");
    ov.className = "pay-ov";
    ov.innerHTML = `<div class="pay-m" role="dialog" aria-modal="true" aria-label="Card payment">
 <div class="pay-h"><b>Pay ${$$(amount)}</b><button class="pay-x" aria-label="Cancel payment">×</button></div>
 <div class="steps"><span class="on">1 · Card details</span><span>2 · Verify</span><span>3 · Done</span></div><div id="payBody"></div></div>`;
    document.body.append(ov);
    const body = ov.querySelector("#payBody"),
      steps = ov.querySelectorAll(".steps span"),
      stepTo = (i) => steps.forEach((s, j) => s.classList.toggle("on", j <= i));
    let busy = false;
    // close(result): removes the window and gives the result back to the checkout (busy = cannot close while "processing")
    const close = (v) => {
        if (busy && v == null) return;
        sms.remove();
        ov.remove();
        document.removeEventListener("keydown", esc_);
        done(v);
      },
      esc_ = (e) => {
        if (e.key === "Escape") close(null);
      };
    document.addEventListener("keydown", esc_);
    ov.querySelector(".pay-x").onclick = () => close(null);
    ov.addEventListener("click", (e) => {
      if (e.target === ov) close(null);
    });
    // sms = the fake phone notification that slides down from the top
    const sms = document.createElement("div");
    sms.className = "sms";
    document.body.append(sms);
    // step 1
    body.innerHTML = `<div class="ccw"><div class="cc" id="cc"><div class="front"><span class="brand" id="ccb"></span><div class="chip"></div><div class="num" id="ccn">•••• •••• •••• ••••</div>
   <div class="row"><div><small>CARD HOLDER</small><span id="cch">YOUR NAME</span></div><div><small>EXPIRES</small><span id="cce">MM/YY</span></div></div></div>
   <div class="back"><div class="strip"></div><div class="sig"><span id="ccv">•••</span></div></div></div></div>
 <form class="pay-f" id="cardf" novalidate autocomplete="off">
  <div class="field full"><label for="kn">Card number</label><input id="kn" inputmode="numeric" placeholder="1234 5678 9012 3456" maxlength="19" autocomplete="off"></div>
  <div class="field full"><label for="kh">Name on card</label><input id="kh" placeholder="As written on the card" autocomplete="off"></div>
  <div class="field"><label for="ke">Expiry</label><input id="ke" inputmode="numeric" placeholder="MM/YY" maxlength="5" autocomplete="off"></div>
  <div class="field"><label for="kc">CVV</label><input id="kc" inputmode="numeric" placeholder="123" maxlength="3" autocomplete="off"></div>
  <p class="err full" id="kerr"></p><button class="cta wide full">Pay ${$$(amount)}</button></form>
 <p class="secure"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>Demo checkout: no money is taken and card details are never saved. Test card 4242 4242 4242 4242.</p>`;
    // STEP 1. $m() searches only inside the window. kn = number, kh = holder name, ke = expiry, kc = CVV
    const $m = (s) => body.querySelector(s),
      cc = $m("#cc"),
      kn = $m("#kn"),
      kh = $m("#kh"),
      ke = $m("#ke"),
      kc = $m("#kc");
    kn.focus();
    // while typing the number: keep digits only, add a space every 4, update the card picture and the logo
    kn.oninput = () => {
      const d = kn.value.replace(/\D/g, "").slice(0, 16);
      kn.value = d.replace(/(.{4})/g, "$1 ").trim();
      const b = brandOf(d);
      $m("#ccn").textContent = (d + "•".repeat(16 - d.length)).replace(/(.{4})/g, "$1 ").trim();
      $m("#ccb").innerHTML =
        b === "Visa"
          ? "VISA"
          : b === "Mastercard"
            ? '<span class="mcl"><i></i><i></i></span>'
            : "";
      cc.classList.toggle("mc", b === "Mastercard");
      kn.classList.toggle("ok", d.length === 16 && luhn(d));
      kn.classList.toggle("badi", d.length === 16 && !luhn(d));
      if (d.length === 16 && luhn(d)) kh.focus();
    };
    kh.oninput = () => {
      $m("#cch").textContent = kh.value.trim().toUpperCase() || "YOUR NAME";
    };
    // expiry: typing "8" becomes "08", and the "/" is added automatically
    ke.oninput = (e) => {
      let d = ke.value.replace(/\D/g, "").slice(0, 4);
      if (d.length === 1 && +d > 1) d = "0" + d;
      ke.value = d.length > 2 ? d.slice(0, 2) + "/" + d.slice(2) : d;
      $m("#cce").textContent = ke.value || "MM/YY";
      if (ke.value.length === 5) kc.focus();
    };
    kc.oninput = () => {
      kc.value = kc.value.replace(/\D/g, "").slice(0, 3);
      $m("#ccv").textContent = kc.value || "•••";
    };
    // the card flips to its back while typing the CVV
    kc.onfocus = () => cc.classList.add("flip");
    kc.onblur = () => cc.classList.remove("flip");
    // Pay button: check number (Luhn), brand, name, expiry not in the past, 3-digit CVV
    $m("#cardf").onsubmit = (e) => {
      e.preventDefault();
      const d = kn.value.replace(/\D/g, ""),
        f = $m("#cardf"),
        fail = (m, el) => {
          $m("#kerr").textContent = m;
          f.classList.remove("shake");
          void f.offsetWidth;
          f.classList.add("shake");
          if (el) {
            el.classList.add("badi");
            el.focus();
          }
        };
      $a("#cardf input").forEach((i) => i.classList.remove("badi"));
      if (d.length !== 16 || !luhn(d)) return fail("Check the card number.", kn);
      if (!brandOf(d)) return fail("We accept Visa and Mastercard.", kn);
      if (kh.value.trim().length < 3) return fail("Enter the name on the card.", kh);
      const [mm, yy] = ke.value.split("/").map(Number),
        now = new Date(),
        exp = new Date(2000 + yy, mm, 1);
      if (!(mm >= 1 && mm <= 12) || !yy || exp <= now) return fail("Check the expiry date.", ke);
      if (kc.value.length !== 3) return fail("Enter the 3-digit CVV on the back.", kc);
      // we only keep the last 4 digits and the brand, and clear the inputs
      const card = { last4: d.slice(-4), brand: brandOf(d) };
      kn.value = kc.value = "";
      verify(card);
    };
    // step 2: 3-D Secure
    /*
     * STEP 2. code = a random 6-digit code, sent with the fake SMS.
     * tries = wrong attempts (3 wrong -> payment cancelled).
     */
    function verify(card) {
      stepTo(1);
      const code = String(Math.floor(100000 + Math.random() * 900000)),
        ph = String(phone).replace(/\D/g, "").slice(-3);
      let tries = 0;
      body.innerHTML = `<div class="bank"><b>${card.brand === "Visa" ? "Visa Secure" : "Mastercard ID Check"}</b><span class="mute">RigLab · ${$$(amount)}</span></div>
   <p style="margin:16px 0 0">Your bank sent a 6-digit code to your phone ending in <b>${ph || "•••"}</b>. Enter it to approve the payment.</p>
   <div class="otp" id="otp">${'<input inputmode="numeric" maxlength="1" aria-label="Digit">'.repeat(6)}</div><p class="err" id="oerr" style="text-align:center"></p>
   <button class="cta wide" id="ook">Confirm payment</button><p style="text-align:center;margin:12px 0 0"><button class="link" id="ores" disabled>Resend code in 30 s</button></p>`;
      const ins = [...body.querySelectorAll("#otp input")];
      ins[0].focus();
      ins.forEach((el, i) => {
        el.oninput = () => {
          el.value = el.value.replace(/\D/g, "").slice(-1);
          if (el.value && ins[i + 1]) ins[i + 1].focus();
          if (ins.every((x) => x.value)) body.querySelector("#ook").click();
        };
        el.onkeydown = (e) => {
          if (e.key === "Backspace" && !el.value && ins[i - 1]) ins[i - 1].focus();
        };
        el.onpaste = (e) => {
          const t = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
          if (t.length) {
            e.preventDefault();
            ins.forEach((x, j) => (x.value = t[j] || ""));
            (ins[t.length] || ins[5]).focus();
            if (t.length === 6) body.querySelector("#ook").click();
          }
        };
      });
      // show the SMS for 6 seconds. "Resend code" becomes available after 30 s.
      const sendSms = () => {
        sms.innerHTML = `<small>Messages · now</small><b>${card.brand === "Visa" ? "VISA SECURE" : "ID CHECK"}</b>: ${code} is your code to pay ${$$(amount)} at RigLab. (Demo)`;
        sms.classList.add("on");
        setTimeout(() => sms.classList.remove("on"), 6000);
      };
      setTimeout(sendSms, 700);
      let left = 30;
      const res = body.querySelector("#ores"),
        tm = setInterval(() => {
          left--;
          if (!res.isConnected) {
            clearInterval(tm);
            return;
          }
          if (left <= 0) {
            clearInterval(tm);
            res.disabled = false;
            res.textContent = "Resend code";
          } else res.textContent = `Resend code in ${left} s`;
        }, 1000);
      res.onclick = () => {
        sendSms();
        res.disabled = true;
        res.textContent = "Code sent";
      };
      // Confirm: right code -> step 3, wrong -> shake and try again
      body.querySelector("#ook").onclick = () => {
        const v = ins.map((x) => x.value).join("");
        if (v === code) {
          process(card);
          return;
        }
        tries++;
        const o = body.querySelector("#otp");
        o.classList.remove("shake");
        void o.offsetWidth;
        o.classList.add("shake");
        body.querySelector("#oerr").textContent =
          tries >= 3
            ? "Too many wrong codes. Payment cancelled."
            : "That code is wrong. Try again.";
        ins.forEach((x) => (x.value = ""));
        ins[0].focus();
        if (tries >= 3) setTimeout(() => close(null), 1400);
      };
    }
    // step 3
    // STEP 3. show a spinner for ~1.7 s, then "Payment approved", then close with the card result
    function process(card) {
      busy = true;
      sms.classList.remove("on");
      body.innerHTML = `<div class="proc"><div class="ring"></div><b>Processing payment…</b><p class="mute" style="margin:6px 0 0">Talking to your bank. Don't close this window.</p></div>`;
      setTimeout(
        () => {
          stepTo(2);
          body.innerHTML = `<div class="proc"><svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="37"/><path d="M26 43l11 11 21-23"/></svg><h3 style="margin-top:10px">Payment approved</h3><p class="mute" style="margin:6px 0 0">${$$(amount)} · ${card.brand} ···· ${card.last4}</p></div>`;
          setTimeout(
            () => {
              busy = false;
              close(card);
            },
            RM ? 400 : 1500,
          );
        },
        RM ? 300 : 1700,
      );
    }
  });
}
