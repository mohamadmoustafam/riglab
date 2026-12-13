<?php
/*
 * api.php - the server side of the SHOP. The shop's JavaScript (js/api.js) calls
 *   api.php?action=<something>   with a JSON body, and gets JSON back.
 * The admin dashboard has its own API in admin/api.php.
 *
 * Words used below:
 *   session   PHP remembers who is signed in with a cookie; $_SESSION['user'] holds
 *             that user (customer or staff) while the browser is open.
 *   prepare / bind_param / execute
 *             a "prepared statement": the SQL has ? placeholders and the values are
 *             sent separately. This blocks SQL injection. In bind_param the letters
 *             give the type of each value: s = string, i = integer.
 *   transaction  begin_transaction ... commit: several SQL changes that either ALL
 *             happen or NONE (on error we rollback).
 *   password_hash / password_verify
 *             PHP's safe way to store passwords: only a hash is saved.
 */
session_start();
header('Content-Type: application/json');
require __DIR__ . '/db.php';

$action = $_GET['action'] ?? '';
$in = json_decode(file_get_contents('php://input'), true) ?: [];

function out($data) { echo json_encode($data); exit; }
function fail($msg, $code = 400) { http_response_code($code); out(['error' => $msg]); }

// The signed-in user, re-read from the database (so a suspended account is logged out at once)
function me($db) {
  if (empty($_SESSION['user']['id'])) return null;
  $id = (int)$_SESSION['user']['id'];
  $u = $db->query("SELECT id, name, email, role, status, phone, address FROM users WHERE id = $id")->fetch_assoc();
  if (!$u || $u['status'] !== 'active') { $_SESSION = []; return null; }
  $_SESSION['user'] = $u;
  return $u;
}
function isStaff($u) { return $u && $u['role'] !== 'customer'; }

// What the shop's JavaScript receives about the user. "admin" = any staff member:
// staff cannot shop for themselves, they use the dashboard (admin/).
function publicUser($u) {
  return $u ? ['id' => (int)$u['id'], 'name' => $u['name'], 'email' => $u['email'], 'admin' => isStaff($u), 'role' => $u['role'],
               'phone' => $u['phone'] ?? '', 'address' => $u['address'] ?? ''] : null;
}
function orderRow($o) {
  return ['no' => (int)$o['no'], 'name' => $o['name'], 'phone' => $o['phone'], 'addr' => $o['addr'], 'email' => $o['email'],
    'date' => substr($o['created_at'], 0, 10), 'items' => json_decode($o['items'], true) ?: [], 'total' => (int)$o['total'],
    'subtotal' => (int)$o['subtotal'], 'shipping' => (int)$o['shipping'], 'discount' => (int)$o['discount'], 'coupon' => $o['coupon'],
    'status' => $o['status'], 'pay' => $o['pay'], 'paid' => (bool)$o['paid'], 'card' => $o['card_last4'], 'brand' => $o['brand'],
    'assembly' => (bool)$o['assembly'], 'by' => $o['created_by']];
}

// Server-side price of an order: the parts at their current price + RGB fan kits.
// The browser's own total is never trusted.
function orderSubtotal($db, $parts, $kits) {
  $sum = 0;
  $get = $db->prepare("SELECT price, sale_price, active FROM products WHERE id = ?");
  foreach ($parts as $id => $qty) {
    $id = (string)$id;
    $get->bind_param('s', $id);
    $get->execute();
    $p = $get->get_result()->fetch_assoc();
    if (!$p) fail('A product in your cart no longer exists. Please update your cart.');
    if (!(int)$p['active']) fail('A product in your cart is no longer sold. Please remove it from your cart.');
    $sum += effectivePrice($p) * max(0, (int)$qty);
  }
  return $sum + 69 * max(0, (int)$kits);   // 69 = price of the RGB fan upgrade (KIT in js/catalogue.js)
}

switch ($action) {

  case 'state': // everything the shop needs when it opens
    $u = me($db);
    $items = [];
    $res = $db->query("SELECT * FROM products");
    while ($p = $res->fetch_assoc()) $items[] = [
      'id' => $p['id'], 'k' => $p['k'], 'name' => $p['name'], 'spec' => $p['spec'], 'description' => $p['description'] ?? '',
      'price' => effectivePrice($p), 'regular' => (int)$p['price'], 'onSale' => effectivePrice($p) < (int)$p['price'],
      'stock' => (int)$p['stock'], 'img' => $p['img'], 'images' => json_decode($p['images'] ?? '[]', true) ?: [],
      'custom' => (bool)$p['custom'], 'active' => (bool)$p['active'],
      'featured' => (bool)$p['featured'], 'best' => (bool)$p['best_seller'], 'isNew' => (bool)$p['new_arrival']];
    $cats = [];
    $res = $db->query("SELECT slug, name, description, image, active FROM categories ORDER BY sort, id");
    while ($c = $res->fetch_assoc()) $cats[] = ['slug' => $c['slug'], 'name' => $c['name'], 'description' => $c['description'] ?? '', 'image' => $c['image'], 'active' => (bool)$c['active']];
    $orders = [];
    if ($u && !isStaff($u)) { // customers see their own orders here (staff use the dashboard)
      $st = $db->prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY no DESC");
      $st->bind_param('i', $u['id']);
      $st->execute();
      $res = $st->get_result();
      while ($o = $res->fetch_assoc()) $orders[] = orderRow($o);
    }
    $s = allSettings($db);
    $settings = [
      'store_name' => $s['store_name'], 'store_description' => $s['store_description'], 'store_email' => $s['store_email'],
      'store_phone' => $s['store_phone'], 'store_address' => $s['store_address'], 'store_logo' => $s['store_logo'],
      'currency' => $s['currency'], 'lbp_rate' => (int)$s['lbp_rate'], 'shipping_fee' => (int)$s['shipping_fee'],
      'free_shipping_over' => (int)$s['free_shipping_over'], 'payment_methods' => json_decode($s['payment_methods'], true) ?: [],
    ];
    out(['server' => true, 'user' => publicUser($u), 'items' => $items, 'categories' => $cats, 'orders' => $orders,
         'settings' => $settings, 'content' => json_decode($s['content'], true) ?: new stdClass()]);

  case 'seed': // first run: store the built-in catalogue (from js/catalogue.js) in MySQL
    $c = $db->query("SELECT COUNT(*) c FROM products WHERE custom = 0")->fetch_assoc();
    if ((int)$c['c'] > 0) out(['ok' => true]);
    $st = $db->prepare("INSERT IGNORE INTO products (id, k, name, spec, price, stock, sku) VALUES (?, ?, ?, ?, ?, ?, ?)");
    foreach (($in['items'] ?? []) as $p) {
      $id = substr((string)$p['id'], 0, 40); $k = substr((string)$p['k'], 0, 20); $n = substr((string)$p['name'], 0, 200);
      $s = substr((string)($p['spec'] ?? ''), 0, 300); $pr = (int)$p['price']; $sk = (int)$p['stock'];
      $sku = 'RL-' . strtoupper($k) . '-' . strtoupper($id);
      $st->bind_param('ssssiis', $id, $k, $n, $s, $pr, $sk, $sku);
      $st->execute();
    }
    out(['ok' => true]);

  case 'register':
    $name = trim($in['name'] ?? ''); $email = strtolower(trim($in['email'] ?? '')); $pw = $in['password'] ?? '';
    if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pw) < 6) fail('Fill in your name, a valid email and a password of 6+ characters.');
    $st = $db->prepare("SELECT id FROM users WHERE email = ?"); $st->bind_param('s', $email); $st->execute();
    if ($st->get_result()->fetch_assoc()) fail('An account with this email already exists. Sign in instead.');
    $h = password_hash($pw, PASSWORD_DEFAULT);
    $st = $db->prepare("INSERT INTO users (name, email, pass_hash) VALUES (?, ?, ?)"); $st->bind_param('sss', $name, $email, $h); $st->execute();
    session_regenerate_id(true);
    $_SESSION['user'] = ['id' => $db->insert_id];
    $_SESSION['last_seen'] = time();
    notify($db, 'new_customer', "New customer: $name ($email)", 'customers');
    out(['user' => publicUser(me($db))]);

  /*
   * ONE sign-in page for everybody (the shop's #login page).
   * We find the account by email (or staff username), check the password,
   * and then the database decides what the person is: the "role" column says
   * customer, admin (Main Admin), coadmin or host. The page then sends staff to
   * the dashboard (admin/) and customers back to the shop.
   */
  case 'login':
    $login = strtolower(trim($in['email'] ?? '')); $pw = $in['password'] ?? '';
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    // too many wrong passwords for this account in 15 minutes -> blocked for a while
    $max = (int)setting($db, 'max_login_attempts', '5');
    $st = $db->prepare("SELECT COUNT(*) c FROM login_attempts WHERE email = ? AND ok = 0 AND created_at > NOW() - INTERVAL 15 MINUTE");
    $st->bind_param('s', $login); $st->execute();
    if ((int)$st->get_result()->fetch_assoc()['c'] >= $max) fail('Too many wrong attempts. Wait 15 minutes and try again.', 429);
    $st = $db->prepare("SELECT * FROM users WHERE email = ? OR username = ?"); $st->bind_param('ss', $login, $login); $st->execute();
    $u = $st->get_result()->fetch_assoc();
    $ok = $u && password_verify($pw, $u['pass_hash']) ? 1 : 0;
    $rec = $db->prepare("INSERT INTO login_attempts (email, ip, ok) VALUES (?, ?, ?)"); $rec->bind_param('ssi', $login, $ip, $ok); $rec->execute();
    if (!$u) fail('No account uses this email. Create one first.');
    if (!$ok) fail('Wrong password. Check it and try again.', 401);
    if ($u['status'] !== 'active') fail('This account is suspended. Contact the store owner.', 403);
    session_regenerate_id(true);             // new session id after sign-in (stops session fixation)
    $_SESSION['user'] = ['id' => (int)$u['id']];
    $_SESSION['last_seen'] = time();
    $db->query("UPDATE users SET last_login = NOW() WHERE id = " . (int)$u['id']);
    if (isStaff($u)) {                       // staff: write it in the dashboard's activity log
      require_once __DIR__ . '/admin/lib/permissions.php';
      logActivity($db, $u, 'Signed in', $u['email']);
    }
    out(['user' => publicUser(me($db))]);

  case 'logout':
    $_SESSION = []; session_destroy(); out(['ok' => true]);

  case 'coupon_check': // the customer typed a coupon code at checkout
    $sub = orderSubtotal($db, $in['parts'] ?? [], $in['kits'] ?? 0);
    $r = checkCoupon($db, $in['code'] ?? '', $sub);
    if (is_string($r)) fail($r);
    out(['code' => $r[0]['code'], 'discount' => $r[1], 'subtotal' => $sub]);

  case 'order_create': // a customer orders for himself, or a staff member orders for a customer
    $u = me($db); if (!$u) fail('Sign in first.', 401);
    $staff = isStaff($u);
    if ($staff) { // staff need the "orders.create" permission (checked the same way as in the dashboard)
      require_once __DIR__ . '/admin/lib/permissions.php';
      if (!hasPerm($db, $u, 'orders.create')) fail('You do not have permission to create orders.', 403);
    }
    $o = $in['order'] ?? []; $parts = $in['parts'] ?? []; $kits = (int)($in['kits'] ?? 0);
    foreach (['name', 'phone', 'addr'] as $f) if (trim($o[$f] ?? '') === '') fail('Missing ' . $f . '.');
    if (!$parts) fail('The order is empty.');

    // money is calculated here on the server
    $s = allSettings($db);
    $subtotal = orderSubtotal($db, $parts, $kits);
    $shipping = $subtotal >= (int)$s['free_shipping_over'] ? 0 : (int)$s['shipping_fee'];
    $discount = 0; $couponRow = null;
    if (!empty($in['coupon'])) {
      $r = checkCoupon($db, $in['coupon'], $subtotal);
      if (is_string($r)) fail($r);
      [$couponRow, $discount] = $r;
    }
    $total = $subtotal + $shipping - $discount;
    $pay = substr($o['pay'] ?? 'cod', 0, 20);
    if (!in_array($pay, json_decode($s['payment_methods'], true) ?: [], true)) fail('This payment method is not available.');

    $takeNow = $s['stock_mode'] !== 'confirm'; // take the stock now, or only when the order is confirmed
    $db->begin_transaction();
    try {
      $chk = $db->prepare("SELECT name, stock FROM products WHERE id = ? FOR UPDATE");
      foreach ($parts as $id => $q) {
        $id = (string)$id; $chk->bind_param('s', $id); $chk->execute(); $row = $chk->get_result()->fetch_assoc();
        if ($row && (int)$row['stock'] < (int)$q) { $db->rollback(); fail('Not enough stock for ' . $row['name'] . '. Refresh and try again.'); }
      }
      $items = json_encode($o['items'] ?? []);
      $paid = !empty($o['paid']) ? 1 : 0;
      $last4 = substr(preg_replace('/\D/', '', $o['card'] ?? ''), -4); $brand = substr($o['brand'] ?? '', 0, 20);
      $status = $staff ? substr($o['status'] ?? 'Pending', 0, 20) : 'Pending';
      $asm = !empty($o['assembly']) ? 1 : 0;
      $uid = $staff ? null : $u['id']; $email = $staff ? '' : $u['email']; $by = $staff ? $u['email'] : '';
      $name = $o['name']; $phone = $o['phone']; $addr = $o['addr'];
      $code = $couponRow ? $couponRow['code'] : ''; $taken = $takeNow ? 1 : 0;
      $notes = substr($o['notes'] ?? '', 0, 1000);
      $st = $db->prepare("INSERT INTO orders (user_id, email, name, phone, addr, items, subtotal, shipping, discount, coupon, total, pay, paid, card_last4, brand, status, assembly, created_by, stock_taken, notes)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
      $st->bind_param('isssssiiisisisssisis', $uid, $email, $name, $phone, $addr, $items, $subtotal, $shipping, $discount, $code, $total, $pay, $paid, $last4, $brand, $status, $asm, $by, $taken, $notes);
      $st->execute();
      $no = $db->insert_id;
      saveOrderItems($db, $no, $parts);
      if ($takeNow) foreach ($parts as $id => $q) changeStock($db, (string)$id, -(int)$q, "Order #$no", $staff ? $u['name'] : 'Customer');
      if ($couponRow) {
        $db->query("UPDATE coupons SET used = used + 1 WHERE id = " . (int)$couponRow['id']);
        $cu = $db->prepare("INSERT INTO coupon_uses (coupon_id, order_no, user_id, amount) VALUES (?, ?, ?, ?)");
        $cid = (int)$couponRow['id']; $cu->bind_param('iiii', $cid, $no, $uid, $discount); $cu->execute();
      }
      // a customer who orders keeps his phone and address in his profile
      if (!$staff) { $up = $db->prepare("UPDATE users SET phone = ?, address = ? WHERE id = ?"); $up->bind_param('ssi', $phone, $addr, $u['id']); $up->execute(); }
      $db->commit();
    } catch (Throwable $e) { $db->rollback(); fail('Could not save the order.', 500); }
    notify($db, 'new_order', "New order #$no from $name · $" . number_format($total), 'orders');
    if ($staff) {
      require_once __DIR__ . '/admin/lib/permissions.php';
      logActivity($db, $u, 'Created order', "Order #$no", '', "$name · $" . number_format($total));
    }
    $res = $db->query("SELECT * FROM orders WHERE no = " . (int)$no);
    out(['order' => orderRow($res->fetch_assoc())]);

  default:
    fail('Unknown action.', 404);
}
