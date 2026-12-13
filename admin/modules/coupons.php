<?php
/*
 * coupons.php - discount codes: percentage or fixed amount, expiry date,
 * minimum order, maximum number of uses, on/off, and who used them.
 * The shop checks a code with checkCoupon() in db.php.
 */
return [

  'list' => function ($db, $me, $in) {
    need('discounts.manage');
    $rows = $db->query("SELECT c.*, (SELECT COALESCE(SUM(amount), 0) FROM coupon_uses u WHERE u.coupon_id = c.id) discount_given FROM coupons c ORDER BY c.id DESC")->fetch_all(MYSQLI_ASSOC);
    $today = date('Y-m-d');
    foreach ($rows as &$r) {
      $r['active'] = (bool)$r['active'];
      $r['state'] = !$r['active'] ? 'Inactive' : (($r['expires'] && $r['expires'] < $today) ? 'Expired' : (((int)$r['max_uses'] && (int)$r['used'] >= (int)$r['max_uses']) ? 'Used up' : 'Active'));
    }
    return ['rows' => $rows];
  },

  'save' => function ($db, $me, $in) {
    need('discounts.manage');
    $id = (int)($in['id'] ?? 0);
    $code = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', txt($in['code'] ?? '', 40)));
    $type = ($in['type'] ?? 'percent') === 'fixed' ? 'fixed' : 'percent';
    $value = (int)($in['value'] ?? 0);
    $min = max(0, (int)($in['min_order'] ?? 0));
    $max = max(0, (int)($in['max_uses'] ?? 0));
    $expires = !empty($in['expires']) ? txt($in['expires'], 10) : null;
    $active = !empty($in['active']) ? 1 : 0;
    if (strlen($code) < 3) fail('The code needs at least 3 letters or numbers.');
    if ($value < 1 || ($type === 'percent' && $value > 100)) fail($type === 'percent' ? 'The percentage must be between 1 and 100.' : 'The amount must be at least $1.');
    if ($expires && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $expires)) fail('Invalid expiry date.');
    if ($id) {
      $old = $db->query("SELECT code, type, value, min_order, max_uses, expires, active FROM coupons WHERE id = $id")->fetch_assoc();
      if (!$old) fail('Coupon not found.', 404);
      $st = $db->prepare("UPDATE coupons SET code=?, type=?, value=?, min_order=?, max_uses=?, expires=?, active=? WHERE id=?");
      $st->bind_param('ssiiisii', $code, $type, $value, $min, $max, $expires, $active, $id);
      $st->execute();
      logActivity($db, $me, 'Edited coupon', $code, $old, compact('code', 'type', 'value', 'min', 'max', 'expires', 'active'));
    } else {
      $st = $db->prepare("INSERT INTO coupons (code, type, value, min_order, max_uses, expires, active) VALUES (?, ?, ?, ?, ?, ?, ?)");
      $st->bind_param('ssiiisi', $code, $type, $value, $min, $max, $expires, $active);
      $st->execute();
      $id = $db->insert_id;
      logActivity($db, $me, 'Created coupon', $code, '', ($type === 'percent' ? "$value%" : "\$$value") . " off");
    }
    return ['id' => $id];
  },

  'delete' => function ($db, $me, $in) {
    need('discounts.manage');
    $id = (int)($in['id'] ?? 0);
    $c = $db->query("SELECT code FROM coupons WHERE id = $id")->fetch_assoc();
    if (!$c) fail('Coupon not found.', 404);
    $db->query("DELETE FROM coupons WHERE id = $id");
    logActivity($db, $me, 'Deleted coupon', $c['code']);
    return ['ok' => true];
  },

  // Who used a coupon, on which order, for how much
  'uses' => function ($db, $me, $in) {
    need('discounts.manage');
    $id = (int)($in['id'] ?? 0);
    return ['rows' => $db->query("SELECT u.order_no, u.amount, u.created_at, o.name FROM coupon_uses u LEFT JOIN orders o ON o.no = u.order_no WHERE u.coupon_id = $id ORDER BY u.id DESC")->fetch_all(MYSQLI_ASSOC)];
  },
];
