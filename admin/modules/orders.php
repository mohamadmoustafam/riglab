<?php
/*
 * orders.php - list, view, create, update status, mark paid, notes, delete.
 *
 * Stock workflow (setting "stock_mode"):
 *   order   -> stock is taken when the order is placed (default)
 *   confirm -> stock is taken when a staff member confirms the order
 * In both cases, cancelling or returning an order puts the stock back.
 * orders.stock_taken remembers whether this order's stock is currently taken.
 */

// Take (-1) or give back (+1) the stock of every product of an order
function moveOrderStock($db, $no, $direction, $reason, $who) {
  $items = $db->query("SELECT product_id, qty FROM order_items WHERE order_no = " . (int)$no)->fetch_all(MYSQLI_ASSOC);
  foreach ($items as $it) changeStock($db, $it['product_id'], $direction * (int)$it['qty'], $reason, $who);
}

function loadOrder($db, $no) {
  $o = $db->query("SELECT * FROM orders WHERE no = " . (int)$no)->fetch_assoc();
  if (!$o) fail('Order not found.', 404);
  return $o;
}

return [

  'list' => function ($db, $me, $in) {
    need('orders.view');
    $where = ['1=1']; $types = ''; $params = [];
    if (($q = txt($in['q'] ?? '')) !== '') {
      $where[] = '(CAST(no AS CHAR) = ? OR name LIKE ? OR phone LIKE ? OR email LIKE ?)';
      $like = "%$q%"; $types .= 'ssss'; array_push($params, ltrim($q, '#'), $like, $like, $like);
    }
    if (in_array($in['status'] ?? '', ORDER_STATUSES, true)) { $where[] = 'status = ?'; $types .= 's'; $params[] = $in['status']; }
    if (!empty($in['from'])) { $where[] = 'DATE(created_at) >= ?'; $types .= 's'; $params[] = txt($in['from'], 10); }
    if (!empty($in['to'])) { $where[] = 'DATE(created_at) <= ?'; $types .= 's'; $params[] = txt($in['to'], 10); }
    if (($in['paid'] ?? '') === 'yes') $where[] = 'paid = 1';
    if (($in['paid'] ?? '') === 'no') $where[] = 'paid = 0';
    $sorts = ['newest' => 'no DESC', 'oldest' => 'no ASC', 'total' => 'total DESC'];
    $res = paginate($db, 'FROM orders WHERE ' . implode(' AND ', $where), $types, $params, $sorts[$in['sort'] ?? 'newest'] ?? 'no DESC', $in['page'] ?? 1, $in['per'] ?? 20,
      'no, name, email, phone, total, status, pay, paid, created_at, created_by, coupon');
    $res['statuses'] = ORDER_STATUSES;
    return $res;
  },

  'get' => function ($db, $me, $in) {
    need('orders.view');
    $o = loadOrder($db, $in['no'] ?? 0);
    $items = $db->query("SELECT product_id, name, k, qty, unit_price FROM order_items WHERE order_no = " . (int)$o['no'])->fetch_all(MYSQLI_ASSOC);
    $o['lines'] = json_decode($o['items'], true) ?: [];   // what the customer saw (builds, parts)
    $o['products'] = $items;                               // each product separately
    $o['canSeeCustomer'] = hasPerm($db, $me, 'customers.view');
    return ['order' => $o, 'statuses' => ORDER_STATUSES];
  },

  // Change the status of an order (Pending -> Confirmed -> ... ). Cancelling needs its own permission.
  'status' => function ($db, $me, $in) {
    $new = $in['status'] ?? '';
    if (!in_array($new, ORDER_STATUSES, true)) fail('Unknown status.');
    need($new === 'Cancelled' ? 'orders.cancel' : 'orders.edit');
    $o = loadOrder($db, $in['no'] ?? 0);
    $old = $o['status'];
    if ($old === $new) return ['ok' => true];
    $no = (int)$o['no'];
    $mode = setting($db, 'stock_mode', 'order');
    $closing = in_array($new, ['Cancelled', 'Returned'], true);
    $taken = (int)$o['stock_taken'];

    if ($closing && $taken) {                                   // give the stock back
      moveOrderStock($db, $no, +1, "Order #$no $new", $me['name']);
      $taken = 0;
    } elseif (!$closing && !$taken && ($mode === 'order' || $new !== 'Pending')) { // take the stock
      moveOrderStock($db, $no, -1, "Order #$no $new", $me['name']);
      $taken = 1;
    }
    // money given back: a paid order that is cancelled or returned is refunded in full
    $refunded = $closing && $o['paid'] ? (int)$o['total'] : 0;
    $st = $db->prepare("UPDATE orders SET status = ?, stock_taken = ?, refunded = ?, updated_at = NOW() WHERE no = ?");
    $st->bind_param('siii', $new, $taken, $refunded, $no);
    $st->execute();
    if ($new === 'Cancelled') notify($db, 'order_cancelled', "Order #$no was cancelled by {$me['name']}", 'orders');
    logActivity($db, $me, $new === 'Confirmed' ? 'Confirmed order' : 'Changed order status', "Order #$no", $old, $new);
    return ['ok' => true];
  },

  'paid' => function ($db, $me, $in) {
    need('orders.edit');
    $o = loadOrder($db, $in['no'] ?? 0);
    $v = !empty($in['paid']) ? 1 : 0;
    $db->query("UPDATE orders SET paid = $v, updated_at = NOW() WHERE no = " . (int)$o['no']);
    logActivity($db, $me, 'Changed payment status', "Order #{$o['no']}", $o['paid'] ? 'Paid' : 'Unpaid', $v ? 'Paid' : 'Unpaid');
    return ['ok' => true];
  },

  'notes' => function ($db, $me, $in) {
    need('orders.edit');
    $o = loadOrder($db, $in['no'] ?? 0);
    $notes = txt($in['notes'] ?? '', 2000);
    $st = $db->prepare("UPDATE orders SET notes = ?, updated_at = NOW() WHERE no = ?");
    $no = (int)$o['no'];
    $st->bind_param('si', $notes, $no);
    $st->execute();
    logActivity($db, $me, 'Edited order notes', "Order #$no", $o['notes'] ?? '', $notes);
    return ['ok' => true];
  },

  'delete' => function ($db, $me, $in) {
    need('orders.delete');
    $o = loadOrder($db, $in['no'] ?? 0);
    $no = (int)$o['no'];
    if ($o['stock_taken'] && $o['status'] !== 'Delivered') moveOrderStock($db, $no, +1, "Order #$no deleted", $me['name']);
    $db->query("DELETE FROM order_items WHERE order_no = $no");
    $db->query("DELETE FROM coupon_uses WHERE order_no = $no");
    $db->query("DELETE FROM orders WHERE no = $no");
    logActivity($db, $me, 'Deleted order', "Order #$no", "{$o['name']} · \${$o['total']} · {$o['status']}", '');
    return ['ok' => true];
  },

  // A staff member creates an order for a customer (phone, WhatsApp, in the shop)
  'create' => function ($db, $me, $in) {
    need('orders.create');
    $name = txt($in['name'] ?? '', 100); $phone = txt($in['phone'] ?? '', 40); $addr = txt($in['addr'] ?? '', 255);
    if ($name === '' || strlen(preg_replace('/\D/', '', $phone)) < 7 || mb_strlen($addr) < 4) fail('Enter the customer name, a valid phone number and the address.');
    $lines = (array)($in['lines'] ?? []);   // [{id, qty}]
    if (!$lines) fail('Add at least one product.');
    $s = allSettings($db);
    $pay = txt($in['pay'] ?? 'cod', 20);
    $status = in_array($in['status'] ?? '', ORDER_STATUSES, true) ? $in['status'] : 'Pending';

    $db->begin_transaction();
    try {
      $get = $db->prepare("SELECT * FROM products WHERE id = ? FOR UPDATE");
      $parts = []; $labels = []; $subtotal = 0;
      foreach ($lines as $l) {
        $id = txt($l['id'] ?? '', 40); $qty = max(1, (int)($l['qty'] ?? 1));
        $get->bind_param('s', $id); $get->execute(); $p = $get->get_result()->fetch_assoc();
        if (!$p) { $db->rollback(); fail('A product was not found.'); }
        if ((int)$p['stock'] < $qty) { $db->rollback(); fail("Not enough stock for {$p['name']} ({$p['stock']} left)."); }
        $parts[$id] = ($parts[$id] ?? 0) + $qty;
        $price = effectivePrice($p);
        $subtotal += $price * $qty;
        $labels[] = ['label' => $p['name'], 'price' => $price, 'q' => $qty];
      }
      $shipping = $subtotal >= (int)$s['free_shipping_over'] ? 0 : (int)$s['shipping_fee'];
      $discount = 0; $code = '';
      if (!empty($in['coupon'])) {
        $r = checkCoupon($db, $in['coupon'], $subtotal);
        if (is_string($r)) { $db->rollback(); fail($r); }
        [$c, $discount] = $r; $code = $c['code'];
      }
      $total = $subtotal + $shipping - $discount;
      $items = json_encode($labels);
      $paid = !empty($in['paid']) ? 1 : 0;
      $notes = txt($in['notes'] ?? '', 2000);
      $takeNow = $s['stock_mode'] !== 'confirm' || !in_array($status, ['Pending', 'Cancelled', 'Returned'], true);
      $taken = $takeNow ? 1 : 0;
      $by = $me['email'];
      $st = $db->prepare("INSERT INTO orders (name, phone, addr, items, subtotal, shipping, discount, coupon, total, pay, paid, status, created_by, stock_taken, notes)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
      $st->bind_param('ssssiiisisissis', $name, $phone, $addr, $items, $subtotal, $shipping, $discount, $code, $total, $pay, $paid, $status, $by, $taken, $notes);
      $st->execute();
      $no = $db->insert_id;
      saveOrderItems($db, $no, $parts);
      if ($takeNow) foreach ($parts as $id => $q) changeStock($db, $id, -$q, "Order #$no", $me['name']);
      if ($code) {
        $db->query("UPDATE coupons SET used = used + 1 WHERE id = " . (int)$c['id']);
        $cid = (int)$c['id'];
        $cu = $db->prepare("INSERT INTO coupon_uses (coupon_id, order_no, amount) VALUES (?, ?, ?)");
        $cu->bind_param('iii', $cid, $no, $discount); $cu->execute();
      }
      $db->commit();
    } catch (mysqli_sql_exception $e) { $db->rollback(); throw $e; }
    notify($db, 'new_order', "New order #$no for $name (created by {$me['name']})", 'orders');
    logActivity($db, $me, 'Created order', "Order #$no", '', "$name · \$$total");
    return ['no' => $no];
  },
];
