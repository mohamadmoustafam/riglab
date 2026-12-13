<?php
/*
 * products.php - list, add, edit and delete products.
 *
 * Built-in products (custom = 0) are the parts the 3D builder knows how to draw.
 * They can be edited and switched off, but not deleted and not moved to another
 * category, otherwise the builder would break. Products added in the dashboard
 * (custom = 1) can be changed freely.
 */
return [

  'list' => function ($db, $me, $in) {
    need('products.view');
    $where = ['1=1']; $types = ''; $params = [];
    if (($q = txt($in['q'] ?? '')) !== '') {
      $where[] = '(name LIKE ? OR sku LIKE ? OR spec LIKE ?)';
      $like = "%$q%"; $types .= 'sss'; array_push($params, $like, $like, $like);
    }
    if (($k = txt($in['category'] ?? '', 30)) !== '') { $where[] = 'k = ?'; $types .= 's'; $params[] = $k; }
    $status = $in['status'] ?? '';
    if ($status === 'active') $where[] = 'active = 1';
    if ($status === 'inactive') $where[] = 'active = 0';
    $low = (int)setting($db, 'low_stock_level', '3');
    $stock = $in['stock'] ?? '';
    if ($stock === 'low') $where[] = "stock > 0 AND stock <= $low";
    if ($stock === 'out') $where[] = 'stock <= 0';
    $flag = $in['flag'] ?? '';
    if (in_array($flag, ['featured', 'best_seller', 'new_arrival'], true)) $where[] = "$flag = 1";
    // only known column names can be used for sorting (never raw text from the browser)
    $sorts = ['name' => 'name', 'price' => 'COALESCE(sale_price, price)', 'stock' => 'stock', 'newest' => 'created_at', 'category' => 'k'];
    $sort = $sorts[$in['sort'] ?? 'name'] ?? 'name';
    $dir = ($in['dir'] ?? 'asc') === 'desc' ? 'DESC' : 'ASC';
    $res = paginate($db, 'FROM products WHERE ' . implode(' AND ', $where), $types, $params, "$sort $dir, id", $in['page'] ?? 1, $in['per'] ?? 20);
    $res['rows'] = array_map('productOut', $res['rows']);
    $res['low'] = $low;
    return $res;
  },

  'get' => function ($db, $me, $in) {
    need('products.view');
    $id = txt($in['id'] ?? '', 40);
    $st = $db->prepare("SELECT * FROM products WHERE id = ?");
    $st->bind_param('s', $id);
    $st->execute();
    $p = $st->get_result()->fetch_assoc();
    if (!$p) fail('Product not found.', 404);
    return ['product' => productOut($p)];
  },

  // Add (no id) or edit (with id)
  'save' => function ($db, $me, $in) {
    $id = txt($in['id'] ?? '', 40);
    $isNew = $id === '';
    need($isNew ? 'products.add' : 'products.edit');

    $name = txt($in['name'] ?? '', 200);
    $k = txt($in['k'] ?? '', 30);
    $price = (int)($in['price'] ?? 0);
    $sale = ($in['sale_price'] ?? '') === '' || $in['sale_price'] === null ? null : (int)$in['sale_price'];
    $stock = (int)($in['stock'] ?? 0);
    if (mb_strlen($name) < 2) fail('Enter the product name.');
    if ($price < 1) fail('The regular price must be at least $1.');
    if ($sale !== null && ($sale < 1 || $sale >= $price)) fail('The discounted price must be lower than the regular price.');
    if ($stock < 0) fail('The stock cannot be negative.');
    $st = $db->prepare("SELECT COUNT(*) c FROM categories WHERE slug = ?");
    $st->bind_param('s', $k);
    $st->execute();
    if (!(int)$st->get_result()->fetch_assoc()['c']) fail('Choose a valid category.');

    // pictures: up to 8; each is a new upload (data URL), a link, or an already saved path
    $images = [];
    foreach (array_slice((array)($in['images'] ?? []), 0, 8) as $img) if ($img) $images[] = saveImage($img, 'product');
    $fields = [
      'name' => $name, 'k' => $k, 'spec' => txt($in['spec'] ?? '', 300), 'description' => txt($in['description'] ?? '', 5000),
      'price' => $price, 'sale_price' => $sale, 'sku' => txt($in['sku'] ?? '', 60),
      'img' => $images[0] ?? '', 'images' => json_encode($images),
      'featured' => !empty($in['featured']) ? 1 : 0, 'best_seller' => !empty($in['best_seller']) ? 1 : 0,
      'new_arrival' => !empty($in['new_arrival']) ? 1 : 0, 'active' => !empty($in['active']) ? 1 : 0,
    ];

    if ($isNew) {
      $id = 'c' . base_convert((string)round(microtime(true) * 1000), 10, 36);
      if ($fields['sku'] === '') $fields['sku'] = 'RL-' . strtoupper($k) . '-' . strtoupper($id);
      $st = $db->prepare("INSERT INTO products (id, k, name, spec, description, price, sale_price, sku, stock, img, images, featured, best_seller, new_arrival, active, custom)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)");
      $st->bind_param('sssssiisissiiii', $id, $fields['k'], $fields['name'], $fields['spec'], $fields['description'], $fields['price'], $fields['sale_price'],
        $fields['sku'], $stock, $fields['img'], $fields['images'], $fields['featured'], $fields['best_seller'], $fields['new_arrival'], $fields['active']);
      $st->execute();
      if ($stock > 0) $db->query("INSERT INTO stock_log (product_id, product_name, change_qty, old_stock, new_stock, reason, user_name) VALUES ('" . $db->real_escape_string($id) . "', '" . $db->real_escape_string($name) . "', $stock, 0, $stock, 'New product', '" . $db->real_escape_string($me['name']) . "')");
      logActivity($db, $me, 'Added product', $name, '', ['price' => $price, 'stock' => $stock, 'category' => $k]);
      return ['id' => $id];
    }

    // editing: read the old row first, to log what changed
    $st = $db->prepare("SELECT * FROM products WHERE id = ?");
    $st->bind_param('s', $id);
    $st->execute();
    $old = $st->get_result()->fetch_assoc();
    if (!$old) fail('Product not found.', 404);
    if (!$old['custom'] && $k !== $old['k']) fail('Built-in products cannot change category (the 3D builder uses them).');

    $st = $db->prepare("UPDATE products SET name=?, k=?, spec=?, description=?, price=?, sale_price=?, sku=?, img=?, images=?, featured=?, best_seller=?, new_arrival=?, active=? WHERE id=?");
    $st->bind_param('ssssiisssiiiis', $fields['name'], $fields['k'], $fields['spec'], $fields['description'], $fields['price'], $fields['sale_price'],
      $fields['sku'], $fields['img'], $fields['images'], $fields['featured'], $fields['best_seller'], $fields['new_arrival'], $fields['active'], $id);
    $st->execute();

    // stock change from the form goes through the stock log (needs edit or inventory permission)
    if ($stock !== (int)$old['stock']) changeStock($db, $id, $stock - (int)$old['stock'], 'Edited in product form', $me['name']);

    // log only the fields that really changed: "price: 199 -> 179"
    $was = []; $now = [];
    foreach (['name', 'price', 'sale_price', 'sku', 'featured', 'best_seller', 'new_arrival', 'active', 'spec', 'k'] as $f) {
      if ((string)$old[$f] !== (string)$fields[$f]) { $was[$f] = $old[$f]; $now[$f] = $fields[$f]; }
    }
    if ($stock !== (int)$old['stock']) { $was['stock'] = (int)$old['stock']; $now['stock'] = $stock; }
    if ($was) logActivity($db, $me, isset($now['price']) || isset($now['sale_price']) ? 'Changed product price' : 'Edited product', $name, $was, $now);
    return ['id' => $id];
  },

  // Quick ON/OFF switches in the product table (active, featured, best seller, new arrival)
  'toggle' => function ($db, $me, $in) {
    need('products.edit');
    $id = txt($in['id'] ?? '', 40);
    $field = $in['field'] ?? '';
    if (!in_array($field, ['active', 'featured', 'best_seller', 'new_arrival'], true)) fail('Unknown switch.');
    $v = !empty($in['value']) ? 1 : 0;
    $st = $db->prepare("UPDATE products SET $field = ? WHERE id = ?");
    $st->bind_param('is', $v, $id);
    $st->execute();
    $n = $db->query("SELECT name FROM products WHERE id = '" . $db->real_escape_string($id) . "'")->fetch_row()[0] ?? $id;
    logActivity($db, $me, 'Changed product setting', $n, [$field => $v ? 0 : 1], [$field => $v]);
    return ['ok' => true];
  },

  'delete' => function ($db, $me, $in) {
    need('products.delete');
    $id = txt($in['id'] ?? '', 40);
    $st = $db->prepare("SELECT * FROM products WHERE id = ?");
    $st->bind_param('s', $id);
    $st->execute();
    $p = $st->get_result()->fetch_assoc();
    if (!$p) fail('Product not found.', 404);
    if (!$p['custom']) fail('Built-in products are used by the 3D builder and cannot be deleted. Set them to Inactive instead.');
    foreach (json_decode($p['images'] ?? '[]', true) ?: [] as $img)
      if (str_starts_with($img, 'uploads/') && is_file(__DIR__ . '/../../' . $img)) unlink(__DIR__ . '/../../' . $img);
    $st = $db->prepare("DELETE FROM products WHERE id = ?");
    $st->bind_param('s', $id);
    $st->execute();
    logActivity($db, $me, 'Deleted product', $p['name'], ['price' => (int)$p['price'], 'stock' => (int)$p['stock']], '');
    return ['ok' => true];
  },
];
