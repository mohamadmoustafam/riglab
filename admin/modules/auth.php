<?php
/*
 * auth.php - signing in and out of the dashboard, and accepting an invitation.
 * Each module file returns an array: task name => function($db, $me, $in).
 */

// What the page needs to know about the signed-in staff member
function staffSession($db, $u) {
  if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
  return [
    'user' => ['id' => (int)$u['id'], 'name' => $u['name'], 'email' => $u['email'], 'username' => $u['username'],
               'role' => $u['role'], 'roleLabel' => ROLE_LABELS[$u['role']], 'avatar' => $u['avatar'] ?? ''],
    'perms' => permsOf($u),
    'csrf' => $_SESSION['csrf'],
    'store' => setting($db, 'store_name', 'RigLab'),
    'currency' => setting($db, 'currency', 'USD'),
    'lbp_rate' => (int)setting($db, 'lbp_rate', '89500'),
  ];
}

return [

  // Sign in with email or username + password
  'login' => function ($db, $me, $in) {
    $login = strtolower(txt($in['login'] ?? '', 190));
    $pw = (string)($in['password'] ?? '');
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';

    // Too many wrong passwords for this account in the last 15 minutes -> blocked for a while
    $max = (int)setting($db, 'max_login_attempts', '5');
    $st = $db->prepare("SELECT COUNT(*) c FROM login_attempts WHERE email = ? AND ok = 0 AND created_at > NOW() - INTERVAL 15 MINUTE");
    $st->bind_param('s', $login);
    $st->execute();
    if ((int)$st->get_result()->fetch_assoc()['c'] >= $max) fail('Too many wrong attempts. Wait 15 minutes and try again.', 429);

    $st = $db->prepare("SELECT * FROM users WHERE email = ? OR username = ?");
    $st->bind_param('ss', $login, $login);
    $st->execute();
    $u = $st->get_result()->fetch_assoc();
    $ok = $u && password_verify($pw, $u['pass_hash']);

    $rec = $db->prepare("INSERT INTO login_attempts (email, ip, ok) VALUES (?, ?, ?)");
    $okInt = $ok ? 1 : 0;
    $rec->bind_param('ssi', $login, $ip, $okInt);
    $rec->execute();

    // Same message for "no such user" and "wrong password", so nobody can test which emails exist
    if (!$ok) fail('Wrong email/username or password.', 401);
    if ($u['role'] === 'customer') fail('This account is a customer account. The dashboard is for staff only.', 403);
    if ($u['status'] !== 'active') fail('This account is suspended. Contact the Main Admin.', 403);

    session_regenerate_id(true);           // new session id after login (stops session fixation)
    $_SESSION['user'] = ['id' => (int)$u['id']];
    $_SESSION['last_seen'] = time();
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    $db->query("UPDATE users SET last_login = NOW() WHERE id = " . (int)$u['id']);
    logActivity($db, $u, 'Signed in', $u['email']);
    return staffSession($db, $u);
  },

  'logout' => function ($db, $me, $in) {
    logActivity($db, $me, 'Signed out', $me['email']);
    $_SESSION = [];
    session_destroy();
    return ['ok' => true];
  },

  // Who is signed in right now (the page asks this when it opens)
  'me' => function ($db, $me, $in) {
    return $me ? staffSession($db, $me) : ['user' => null];
  },

  // Invitation link: show who is invited
  'invite_info' => function ($db, $me, $in) {
    $token = txt($in['token'] ?? '', 64);
    $st = $db->prepare("SELECT u.name, u.email, u.role FROM invites i JOIN users u ON u.id = i.user_id WHERE i.token = ? AND i.used = 0 AND i.expires > NOW()");
    $st->bind_param('s', $token);
    $st->execute();
    $r = $st->get_result()->fetch_assoc();
    if (!$r) fail('This invitation link is not valid or has expired.', 404);
    return ['name' => $r['name'], 'email' => $r['email'], 'role' => ROLE_LABELS[$r['role']], 'min' => (int)setting($db, 'min_password', '8')];
  },

  // Invitation link: the new staff member chooses a password
  'invite_accept' => function ($db, $me, $in) {
    $token = txt($in['token'] ?? '', 64);
    $pw = (string)($in['password'] ?? '');
    $min = (int)setting($db, 'min_password', '8');
    if (strlen($pw) < $min) fail("The password must have at least $min characters.");
    $st = $db->prepare("SELECT user_id FROM invites WHERE token = ? AND used = 0 AND expires > NOW()");
    $st->bind_param('s', $token);
    $st->execute();
    $r = $st->get_result()->fetch_assoc();
    if (!$r) fail('This invitation link is not valid or has expired.', 404);
    $h = password_hash($pw, PASSWORD_DEFAULT);
    $uid = (int)$r['user_id'];
    $st = $db->prepare("UPDATE users SET pass_hash = ?, status = 'active' WHERE id = ?");
    $st->bind_param('si', $h, $uid);
    $st->execute();
    $st = $db->prepare("UPDATE invites SET used = 1 WHERE token = ?");
    $st->bind_param('s', $token);
    $st->execute();
    $u = $db->query("SELECT * FROM users WHERE id = $uid")->fetch_assoc();
    logActivity($db, $u, 'Accepted invitation', $u['email']);
    return ['ok' => true];
  },
];
