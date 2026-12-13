<?php
/*
 * customers.php - the shop's customers, their profile and order history.
 * Total spent counts only orders that are not cancelled or returned.
 */
return [

  'list' => function ($db, $me, $in) {
    need('customers.view');
    $where = ["u.role = 'customer'"]; $types = ''; $params = [];
    if (($q = txt($in['q'] ?? '')) !== '') {
      $where[] = '(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)';
      $like = "%$q%"; $types .= 'sss'; array_push($params, $like, $like, $like);
    }
    if (($in['status'] ?? '') === 'suspended') $where[] = "u.status = 'suspended'";
    if (($in['has'] ?? '') === 'orders') $where[] = 'EXISTS (SELECT 1 FROM orders x WHERE x.user_id = u.id)';
    if (($in['has'] ?? '') === 'none') $where[] = 'NOT EXISTS (SELECT 1 FROM orders x WHERE x.user_id = u.id)';
    $sorts = ['newest' => 'u.id DESC', 'name' => 'u.name ASC', 'spent' => 'spent DESC', 'orders' => 'orders DESC'];
    $select = "u.id, u.name, u.email, u.phone, u.address, u.status, u.created_at, u.last_login,
               (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) orders,
               (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE o.user_id = u.id AND o.status NOT IN ('Cancelled','Returned')) spent";
    return paginate($db, 'FROM users u WHERE ' . implode(' AND ', $where), $types, $params, $sorts[$in['sort'] ?? 'newest'] ?? 'u.id DESC', $in['page'] ?? 1, $in['per'] ?? 20, $select);
  },

  'get' => function ($db, $me, $in) {
    need('customers.view');
    $id = (int)($in['id'] ?? 0);
    $u = $db->query("SELECT id, name, email, phone, address, status, created_at, last_login FROM users WHERE id = $id AND role = 'customer'")->fetch_assoc();
    if (!$u) fail('Customer not found.', 404);
    $orders = $db->query("SELECT no, total, status, pay, paid, created_at, addr, phone FROM orders WHERE user_id = $id ORDER BY no DESC")->fetch_all(MYSQLI_ASSOC);
    $spent = 0;
    foreach ($orders as $o) if (!in_array($o['status'], ['Cancelled', 'Returned'], true)) $spent += (int)$o['total'];
    // every different delivery address the customer used
    $addresses = array_values(array_unique(array_filter(array_merge([$u['address']], array_column($orders, 'addr')))));
    return ['customer' => $u, 'orders' => $orders, 'spent' => $spent, 'addresses' => $addresses];
  },

  'save' => function ($db, $me, $in) {
    need('customers.edit');
    $id = (int)($in['id'] ?? 0);
    $old = $db->query("SELECT name, email, phone, address, status FROM users WHERE id = $id AND role = 'customer'")->fetch_assoc();
    if (!$old) fail('Customer not found.', 404);
    $name = txt($in['name'] ?? '', 100);
    $email = strtolower(txt($in['email'] ?? '', 190));
    $phone = txt($in['phone'] ?? '', 40);
    $address = txt($in['address'] ?? '', 255);
    $status = ($in['status'] ?? 'active') === 'suspended' ? 'suspended' : 'active';
    if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Enter a name and a valid email.');
    $st = $db->prepare("UPDATE users SET name = ?, email = ?, phone = ?, address = ?, status = ? WHERE id = ?");
    $st->bind_param('sssssi', $name, $email, $phone, $address, $status, $id);
    $st->execute();
    $new = compact('name', 'email', 'phone', 'address', 'status');
    $diffOld = []; $diffNew = [];
    foreach ($new as $k => $v) if ((string)$old[$k] !== (string)$v) { $diffOld[$k] = $old[$k]; $diffNew[$k] = $v; }
    if ($diffNew) logActivity($db, $me, 'Edited customer', $name, $diffOld, $diffNew);
    return ['ok' => true];
  },
];
