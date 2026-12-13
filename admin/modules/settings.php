<?php
/*
 * settings.php - store settings. Main Admin (Owner) only.
 */
const SETTING_FIELDS = ['store_name', 'store_description', 'store_email', 'store_phone', 'store_address', 'store_logo',
  'currency', 'lbp_rate', 'shipping_fee', 'free_shipping_over', 'payment_methods', 'stock_mode', 'low_stock_level',
  'session_minutes', 'min_password', 'max_login_attempts'];

return [

  'get' => function ($db, $me, $in) {
    needOwner(); need('settings.manage');
    $all = allSettings($db);
    $out = [];
    foreach (SETTING_FIELDS as $k) $out[$k] = $all[$k] ?? '';
    $out['payment_methods'] = json_decode($out['payment_methods'], true) ?: [];
    return ['settings' => $out];
  },

  'save' => function ($db, $me, $in) {
    needOwner(); need('settings.manage');
    $s = (array)($in['settings'] ?? []);
    $num = fn($k, $min, $max) => (string)max($min, min($max, (int)($s[$k] ?? $min)));
    $methods = array_values(array_intersect((array)($s['payment_methods'] ?? []), ['card', 'cod', 'pos', 'whish', 'omt', 'bank']));
    if (!$methods) fail('Keep at least one payment method.');
    $email = txt($s['store_email'] ?? '', 190);
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('The store email is not valid.');
    $new = [
      'store_name' => txt($s['store_name'] ?? '', 60) ?: 'RigLab',
      'store_description' => txt($s['store_description'] ?? '', 500),
      'store_email' => $email,
      'store_phone' => txt($s['store_phone'] ?? '', 40),
      'store_address' => txt($s['store_address'] ?? '', 200),
      'store_logo' => saveImage($s['store_logo'] ?? '', 'logo'),
      'currency' => ($s['currency'] ?? '') === 'LBP' ? 'LBP' : 'USD',
      'lbp_rate' => $num('lbp_rate', 1, 10000000),
      'shipping_fee' => $num('shipping_fee', 0, 10000),
      'free_shipping_over' => $num('free_shipping_over', 0, 1000000),
      'payment_methods' => json_encode($methods),
      'stock_mode' => ($s['stock_mode'] ?? '') === 'confirm' ? 'confirm' : 'order',
      'low_stock_level' => $num('low_stock_level', 0, 1000),
      'session_minutes' => $num('session_minutes', 5, 1440),
      'min_password' => $num('min_password', 6, 64),
      'max_login_attempts' => $num('max_login_attempts', 3, 50),
    ];
    $old = allSettings($db);
    $st = $db->prepare("INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)");
    $was = []; $now = [];
    foreach ($new as $k => $v) {
      $st->bind_param('ss', $k, $v);
      $st->execute();
      if (($old[$k] ?? '') !== $v) { $was[$k] = $k === 'store_logo' ? '(picture)' : ($old[$k] ?? ''); $now[$k] = $k === 'store_logo' ? '(picture)' : $v; }
    }
    if ($now) logActivity($db, $me, 'Changed store settings', 'Settings', $was, $now);
    return ['ok' => true];
  },
];
