<?php
/*
 * categories.php - add, edit, delete, switch on/off and reorder categories.
 * The 8 built-in categories (CPU ... Case) belong to the 3D builder: they can be
 * renamed, described, given a picture and reordered, but not deleted.
 */
return [

  'list' => function ($db, $me, $in) {
    if (!hasPerm($db, $me, 'categories.manage') && !hasPerm($db, $me, 'products.view')) need('categories.manage');
    $rows = $db->query("SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.k = c.slug) products FROM categories c ORDER BY sort, id")->fetch_all(MYSQLI_ASSOC);
    foreach ($rows as &$r) { $r['active'] = (bool)$r['active']; $r['builtin'] = (bool)$r['builtin']; $r['products'] = (int)$r['products']; }
    return ['rows' => $rows];
  },

  'save' => function ($db, $me, $in) {
    need('categories.manage');
    $id = (int)($in['id'] ?? 0);
    $name = txt($in['name'] ?? '', 100);
    $desc = txt($in['description'] ?? '', 2000);
    $active = !empty($in['active']) ? 1 : 0;
    if (mb_strlen($name) < 2) fail('Enter the category name.');
    $image = saveImage($in['image'] ?? '', 'category');

    if (!$id) {
      // the slug is the short code stored in products.k, made from the name: "Gaming Mice" -> "gaming-mice"
      $slug = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($name)), '-');
      $slug = substr($slug ?: 'category', 0, 30);
      $sort = (int)$db->query("SELECT COALESCE(MAX(sort), 0) + 1 FROM categories")->fetch_row()[0];
      $st = $db->prepare("INSERT INTO categories (slug, name, description, image, active, sort) VALUES (?, ?, ?, ?, ?, ?)");
      $st->bind_param('ssssii', $slug, $name, $desc, $image, $active, $sort);
      $st->execute();
      logActivity($db, $me, 'Added category', $name);
      return ['id' => $db->insert_id];
    }
    $old = $db->query("SELECT * FROM categories WHERE id = $id")->fetch_assoc();
    if (!$old) fail('Category not found.', 404);
    $st = $db->prepare("UPDATE categories SET name = ?, description = ?, image = ?, active = ? WHERE id = ?");
    $st->bind_param('sssii', $name, $desc, $image, $active, $id);
    $st->execute();
    logActivity($db, $me, 'Edited category', $name, ['name' => $old['name'], 'active' => (int)$old['active']], ['name' => $name, 'active' => $active]);
    return ['id' => $id];
  },

  // New order of the categories: a list of ids from top to bottom
  'reorder' => function ($db, $me, $in) {
    need('categories.manage');
    $st = $db->prepare("UPDATE categories SET sort = ? WHERE id = ?");
    foreach (array_values((array)($in['ids'] ?? [])) as $i => $id) { $id = (int)$id; $st->bind_param('ii', $i, $id); $st->execute(); }
    logActivity($db, $me, 'Reordered categories');
    return ['ok' => true];
  },

  'delete' => function ($db, $me, $in) {
    need('categories.manage');
    $id = (int)($in['id'] ?? 0);
    $c = $db->query("SELECT * FROM categories WHERE id = $id")->fetch_assoc();
    if (!$c) fail('Category not found.', 404);
    if ($c['builtin']) fail('This category is used by the 3D builder and cannot be deleted. You can switch it off instead.');
    $st = $db->prepare("SELECT COUNT(*) c FROM products WHERE k = ?");
    $st->bind_param('s', $c['slug']);
    $st->execute();
    $n = (int)$st->get_result()->fetch_assoc()['c'];
    if ($n) fail("Move or delete the $n product(s) in this category first.");
    $db->query("DELETE FROM categories WHERE id = $id");
    logActivity($db, $me, 'Deleted category', $c['name']);
    return ['ok' => true];
  },
];
