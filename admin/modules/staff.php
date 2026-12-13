<?php
/*
 * staff.php - Co-Admin and Host accounts, their permissions, permission groups,
 * invitations and ownership transfer. ONLY the Main Admin (Owner) can use any of this:
 * every task starts with needOwner(), so a Co-Admin cannot create admins, cannot
 * change his own permissions and cannot touch the Owner's account.
 */

// Keep only valid permissions, never the Owner-only ones
function cleanPerms($list) {
  return array_values(array_unique(array_filter((array)$list, fn($p) => isset(PERMISSIONS[$p]) && !in_array($p, OWNER_ONLY, true))));
}

// A staff member that the Owner is allowed to change (never the Owner himself)
function loadStaff($db, $id) {
  $u = $db->query("SELECT * FROM users WHERE id = " . (int)$id)->fetch_assoc();
  if (!$u || $u['role'] === 'customer') fail('Staff member not found.', 404);
  if ($u['role'] === 'admin') fail('The Main Admin account cannot be changed here.', 403);
  return $u;
}

// Create a one-time invitation link valid for 7 days
function makeInvite($db, $userId) {
  $token = bin2hex(random_bytes(32));
  $st = $db->prepare("INSERT INTO invites (token, user_id, expires) VALUES (?, ?, NOW() + INTERVAL 7 DAY)");
  $st->bind_param('si', $token, $userId);
  $st->execute();
  // build the full link from the address the Owner is using now
  $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
  $base = $scheme . '://' . $_SERVER['HTTP_HOST'] . rtrim(dirname($_SERVER['SCRIPT_NAME']), '/');
  return "$base/invite.php?token=$token";
}

function staffOut($u) {
  return ['id' => (int)$u['id'], 'name' => $u['name'], 'email' => $u['email'], 'username' => $u['username'], 'role' => $u['role'],
          'roleLabel' => ROLE_LABELS[$u['role']], 'perms' => permsOf($u), 'group_id' => $u['group_id'] ? (int)$u['group_id'] : null,
          'status' => $u['status'], 'avatar' => $u['avatar'] ?? '', 'created_at' => $u['created_at'], 'last_login' => $u['last_login']];
}

return [

  'list' => function ($db, $me, $in) {
    needOwner(); need('staff.manage');
    $rows = $db->query("SELECT * FROM users WHERE role <> 'customer' ORDER BY FIELD(role, 'admin', 'coadmin', 'host'), name")->fetch_all(MYSQLI_ASSOC);
    $groups = $db->query("SELECT * FROM perm_groups ORDER BY name")->fetch_all(MYSQLI_ASSOC);
    foreach ($groups as &$g) $g['perms'] = json_decode($g['perms'], true) ?: [];
    $perms = [];
    foreach (PERMISSIONS as $k => $label) $perms[] = ['key' => $k, 'label' => $label, 'ownerOnly' => in_array($k, OWNER_ONLY, true)];
    return ['rows' => array_map('staffOut', $rows), 'groups' => $groups, 'permissions' => $perms];
  },

  // Create (no id) or edit a Co-Admin / Host
  'save' => function ($db, $me, $in) {
    needOwner(); need('staff.manage');
    $id = (int)($in['id'] ?? 0);
    $name = txt($in['name'] ?? '', 100);
    $email = strtolower(txt($in['email'] ?? '', 190));
    $username = strtolower(preg_replace('/[^a-zA-Z0-9_.-]/', '', txt($in['username'] ?? '', 60)));
    $role = ($in['role'] ?? '') === 'coadmin' ? 'coadmin' : 'host';     // "admin" can never be given here
    $perms = json_encode(cleanPerms($in['perms'] ?? []));
    $group = (int)($in['group_id'] ?? 0) ?: null;
    $status = ($in['status'] ?? 'active') === 'suspended' ? 'suspended' : 'active';
    $avatar = (string)($in['avatar'] ?? '');
    if ($avatar !== '' && !str_starts_with($avatar, 'uploads/')) $avatar = saveImage($avatar, 'avatar');
    if (mb_strlen($name) < 2) fail('Enter the full name.');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Enter a valid email address.');
    if (strlen($username) < 3) fail('The username needs at least 3 characters (letters, numbers, . _ -).');

    if (!$id) {
      // new account: either the Owner types a password, or an invitation link is created
      $min = (int)setting($db, 'min_password', '8');
      $useInvite = !empty($in['invite']);
      $pw = (string)($in['password'] ?? '');
      if (!$useInvite && strlen($pw) < $min) fail("The password must have at least $min characters, or send an invitation link.");
      $hash = password_hash($useInvite ? bin2hex(random_bytes(16)) : $pw, PASSWORD_DEFAULT);  // invite: a random password nobody knows
      $st = $db->prepare("INSERT INTO users (name, email, username, pass_hash, role, perms, group_id, status, avatar) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
      $st->bind_param('ssssssiss', $name, $email, $username, $hash, $role, $perms, $group, $status, $avatar);
      $st->execute();
      $id = $db->insert_id;
      logActivity($db, $me, 'Created staff account', "$name ($email)", '', ['role' => ROLE_LABELS[$role], 'permissions' => json_decode($perms)]);
      notify($db, 'staff', "{$me['name']} created a " . ROLE_LABELS[$role] . " account for $name", 'staff');
      return ['id' => $id, 'invite' => $useInvite ? makeInvite($db, $id) : null];
    }

    $old = loadStaff($db, $id);
    $st = $db->prepare("UPDATE users SET name = ?, email = ?, username = ?, role = ?, perms = ?, group_id = ?, status = ?, avatar = ? WHERE id = ?");
    $st->bind_param('sssssissi', $name, $email, $username, $role, $perms, $group, $status, $avatar, $id);
    $st->execute();
    $was = ['role' => ROLE_LABELS[$old['role']], 'status' => $old['status'], 'permissions' => permsOf($old)];
    $now = ['role' => ROLE_LABELS[$role], 'status' => $status, 'permissions' => json_decode($perms)];
    logActivity($db, $me, $was['permissions'] != $now['permissions'] ? 'Changed staff permissions' : 'Edited staff account', "$name ($email)", $was, $now);
    return ['id' => $id];
  },

  'status' => function ($db, $me, $in) {
    needOwner(); need('staff.manage');
    $u = loadStaff($db, $in['id'] ?? 0);
    $status = ($in['status'] ?? '') === 'suspended' ? 'suspended' : 'active';
    $db->query("UPDATE users SET status = '$status' WHERE id = " . (int)$u['id']);
    logActivity($db, $me, $status === 'suspended' ? 'Suspended staff account' : 'Activated staff account', $u['name'], $u['status'], $status);
    return ['ok' => true];
  },

  'delete' => function ($db, $me, $in) {
    needOwner(); need('staff.manage');
    $u = loadStaff($db, $in['id'] ?? 0);
    $db->query("DELETE FROM invites WHERE user_id = " . (int)$u['id']);
    $db->query("DELETE FROM users WHERE id = " . (int)$u['id']);
    logActivity($db, $me, 'Deleted staff account', "{$u['name']} ({$u['email']})", ROLE_LABELS[$u['role']], '');
    return ['ok' => true];
  },

  // Reset access: set a new password, or make a new invitation link
  'reset' => function ($db, $me, $in) {
    needOwner(); need('staff.manage');
    $u = loadStaff($db, $in['id'] ?? 0);
    if (!empty($in['invite'])) {
      $link = makeInvite($db, (int)$u['id']);
      logActivity($db, $me, 'Sent new invitation', $u['name']);
      return ['invite' => $link];
    }
    $pw = (string)($in['password'] ?? '');
    $min = (int)setting($db, 'min_password', '8');
    if (strlen($pw) < $min) fail("The password must have at least $min characters.");
    $h = password_hash($pw, PASSWORD_DEFAULT);
    $st = $db->prepare("UPDATE users SET pass_hash = ? WHERE id = ?");
    $uid = (int)$u['id'];
    $st->bind_param('si', $h, $uid);
    $st->execute();
    logActivity($db, $me, 'Reset staff password', $u['name']);
    return ['ok' => true];
  },

  // Permission groups ("Order Manager", ...)
  'group_save' => function ($db, $me, $in) {
    needOwner(); need('staff.manage');
    $id = (int)($in['id'] ?? 0);
    $name = txt($in['name'] ?? '', 60);
    if (mb_strlen($name) < 2) fail('Enter the group name.');
    $perms = json_encode(cleanPerms($in['perms'] ?? []));
    if ($id) {
      $st = $db->prepare("UPDATE perm_groups SET name = ?, perms = ? WHERE id = ?");
      $st->bind_param('ssi', $name, $perms, $id);
    } else {
      $st = $db->prepare("INSERT INTO perm_groups (name, perms) VALUES (?, ?)");
      $st->bind_param('ss', $name, $perms);
    }
    $st->execute();
    logActivity($db, $me, $id ? 'Edited permission group' : 'Created permission group', $name, '', json_decode($perms));
    return ['id' => $id ?: $db->insert_id];
  },

  'group_delete' => function ($db, $me, $in) {
    needOwner(); need('staff.manage');
    $id = (int)($in['id'] ?? 0);
    $g = $db->query("SELECT name FROM perm_groups WHERE id = $id")->fetch_assoc();
    if (!$g) fail('Group not found.', 404);
    $db->query("UPDATE users SET group_id = NULL WHERE group_id = $id");
    $db->query("DELETE FROM perm_groups WHERE id = $id");
    logActivity($db, $me, 'Deleted permission group', $g['name']);
    return ['ok' => true];
  },

  // Give ownership to a Co-Admin. The Owner must type his password to confirm.
  'transfer' => function ($db, $me, $in) {
    needOwner(); need('staff.manage');
    $row = $db->query("SELECT pass_hash FROM users WHERE id = " . (int)$me['id'])->fetch_assoc();
    if (!password_verify((string)($in['password'] ?? ''), $row['pass_hash'])) fail('Your password is wrong.');
    $u = loadStaff($db, $in['id'] ?? 0);
    if ($u['role'] !== 'coadmin' || $u['status'] !== 'active') fail('Ownership can only be given to an active Co-Admin.');
    $all = json_encode(cleanPerms(array_keys(PERMISSIONS)));
    $db->begin_transaction();
    $db->query("UPDATE users SET role = 'admin', perms = NULL WHERE id = " . (int)$u['id']);
    $st = $db->prepare("UPDATE users SET role = 'coadmin', perms = ? WHERE id = ?");
    $mid = (int)$me['id'];
    $st->bind_param('si', $all, $mid);
    $st->execute();
    $db->commit();
    logActivity($db, $me, 'Transferred ownership', $u['name'], $me['name'], $u['name']);
    notify($db, 'staff', "{$me['name']} transferred store ownership to {$u['name']}", 'staff');
    return ['ok' => true];
  },
];
