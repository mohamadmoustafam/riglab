<?php
/*
 * profile.php - every staff member can change their OWN name, picture and password.
 * (They cannot change their own role or permissions here: only the Owner can, in Staff.)
 */
return [

  'get' => function ($db, $me, $in) {
    return ['profile' => ['name' => $me['name'], 'email' => $me['email'], 'username' => $me['username'], 'avatar' => $me['avatar'] ?? '',
                          'role' => ROLE_LABELS[$me['role']], 'last_login' => $me['last_login']],
            'min' => (int)setting($db, 'min_password', '8')];
  },

  'save' => function ($db, $me, $in) {
    $name = txt($in['name'] ?? '', 100);
    if (mb_strlen($name) < 2) fail('Enter your name.');
    $avatar = (string)($in['avatar'] ?? '');
    if ($avatar !== '' && !str_starts_with($avatar, 'uploads/')) $avatar = saveImage($avatar, 'avatar');
    $id = (int)$me['id'];
    $st = $db->prepare("UPDATE users SET name = ?, avatar = ? WHERE id = ?");
    $st->bind_param('ssi', $name, $avatar, $id);
    $st->execute();
    logActivity($db, $me, 'Edited own profile', $me['email'], $me['name'], $name);
    return ['ok' => true, 'avatar' => $avatar];
  },

  'password' => function ($db, $me, $in) {
    $id = (int)$me['id'];
    $row = $db->query("SELECT pass_hash FROM users WHERE id = $id")->fetch_assoc();
    if (!password_verify((string)($in['current'] ?? ''), $row['pass_hash'])) fail('Your current password is wrong.');
    $new = (string)($in['new'] ?? '');
    $min = (int)setting($db, 'min_password', '8');
    if (strlen($new) < $min) fail("The new password must have at least $min characters.");
    $h = password_hash($new, PASSWORD_DEFAULT);
    $st = $db->prepare("UPDATE users SET pass_hash = ? WHERE id = ?");
    $st->bind_param('si', $h, $id);
    $st->execute();
    session_regenerate_id(true);
    logActivity($db, $me, 'Changed own password', $me['email']);
    return ['ok' => true];
  },
];
