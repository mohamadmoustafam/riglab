/*
 * invite.js - accepting an invitation. The token in the address (?token=...) is a
 * secret one-time code created by the Owner; PHP checks it is valid and not expired.
 */
document.documentElement.dataset.theme = localStorage.getItem("riglab-admin-theme") || "light";

const token = new URLSearchParams(location.search).get("token") || "";
const $ = (id) => document.getElementById(id);
const call = async (action, body) => {
  const res = await fetch("api.php?action=" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
};

let minLength = 8;
call("auth.invite_info", { token })
  .then((info) => {
    minLength = info.min;
    $("title").textContent = `Welcome, ${info.name}`;
    $("sub").textContent = `You were invited as ${info.role} (${info.email}). Choose a password of at least ${info.min} characters.`;
    $("go").disabled = false;
  })
  .catch((e) => {
    $("title").textContent = "Invitation not valid";
    $("sub").textContent = e.message;
  });

$("inviteForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const a = $("pw1").value, b = $("pw2").value;
  if (a.length < minLength) return ($("err").textContent = `Use at least ${minLength} characters.`);
  if (a !== b) return ($("err").textContent = "The two passwords are different.");
  try {
    await call("auth.invite_accept", { token, password: a });
    $("title").textContent = "Your account is ready";
    $("sub").innerHTML = 'You can now <a href="../#login">sign in</a> with your email and new password.';
    $("go").disabled = true;
    $("err").textContent = "";
  } catch (ex) {
    $("err").textContent = ex.message;
  }
});
