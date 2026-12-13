<?php
/*
 * inventory.php - stock levels, stock updates and the stock history.
 * Every change goes through changeStock() (in db.php), which writes the stock log
 * and sends low / out of stock notifications.
 */
return [

  'list' => function ($db, $me, $in) {
    need('inventory.manage');
    $low = (int)setting($db, 'low_stock_level', '3');
    $where = ['1=1']; $types = ''; $params = [];
    if (($q = txt($in['q'] ?? '')) !== '') { $where[] = '(name LIKE ? OR sku LIKE ?)'; $like = "%$q%"; $types .= 'ss'; array_push($params, $like, $like); }
    if (($in['level'] ?? '') === 'low') $where[] = "stock > 0 AND stock <= $low";
    if (($in['level'] ?? '') === 'out') $where[] = 'stock <= 0';
    if (($k = txt($in['category'] ?? '', 30)) !== '') { $where[] = 'k = ?'; $types .= 's'; $params[] = $k; }
    $res = paginate($db, 'FROM products WHERE ' . implode(' AND ', $where), $types, $params, ($in['sort'] ?? '') === 'name' ? 'name' : 'stock ASC, name', $in['page'] ?? 1, $in['per'] ?? 25,
      'id, name, sku, k, stock, active');
    $res['low'] = $low;
    $res['counts'] = [
      'low' => (int)$db->query("SELECT COUNT(*) FROM products WHERE stock > 0 AND stock <= $low")->fetch_row()[0],
      'out' => (int)$db->query("SELECT COUNT(*) FROM products WHERE stock <= 0")->fetch_row()[0],
      'units' => (int)$db->query("SELECT COALESCE(SUM(stock), 0) FROM products")->fetch_row()[0],
    ];
    return $res;
  },

  // mode "set" = the new quantity, mode "add" = add (or remove with a negative number)
  'update' => function ($db, $me, $in) {
    need('inventory.manage');
    $id = txt($in['id'] ?? '', 40);
    $qty = (int)($in['qty'] ?? 0);
    $reason = txt($in['reason'] ?? '', 150) ?: 'Manual update';
    $st = $db->prepare("SELECT name, stock FROM products WHERE id = ?");
    $st->bind_param('s', $id);
    $st->execute();
    $p = $st->get_result()->fetch_assoc();
    if (!$p) fail('Product not found.', 404);
    $delta = ($in['mode'] ?? 'set') === 'add' ? $qty : $qty - (int)$p['stock'];
    if ((int)$p['stock'] + $delta < 0) fail('The stock cannot go below 0.');
    if ($delta === 0) return ['ok' => true];
    changeStock($db, $id, $delta, $reason, $me['name']);
    logActivity($db, $me, 'Updated inventory', $p['name'], (int)$p['stock'], (int)$p['stock'] + $delta);
    return ['stock' => (int)$p['stock'] + $delta];
  },

  // The stock history (every change, newest first)
  'log' => function ($db, $me, $in) {
    need('inventory.manage');
    $where = ['1=1']; $types = ''; $params = [];
    if (($id = txt($in['product'] ?? '', 40)) !== '') { $where[] = 'product_id = ?'; $types .= 's'; $params[] = $id; }
    if (($q = txt($in['q'] ?? '')) !== '') { $where[] = '(product_name LIKE ? OR reason LIKE ? OR user_name LIKE ?)'; $like = "%$q%"; $types .= 'sss'; array_push($params, $like, $like, $like); }
    return paginate($db, 'FROM stock_log WHERE ' . implode(' AND ', $where), $types, $params, 'id DESC', $in['page'] ?? 1, $in['per'] ?? 25);
  },
];
