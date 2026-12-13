<?php
/*
 * content.php - the public website's content, edited without touching code:
 * announcement bar, homepage banner, homepage sections, about us, contact,
 * social links, and which products are Featured / Best sellers / New arrivals.
 * Saved as one JSON document in settings (key "content"); the shop reads it in api.php.
 */
return [

  'get' => function ($db, $me, $in) {
    need('content.manage');
    $c = json_decode(setting($db, 'content', '{}'), true) ?: [];
    $products = $db->query("SELECT id, name, k, featured, best_seller, new_arrival, active FROM products ORDER BY k, name")->fetch_all(MYSQLI_ASSOC);
    return ['content' => $c, 'products' => $products];
  },

  'save' => function ($db, $me, $in) {
    need('content.manage');
    $c = (array)($in['content'] ?? []);
    $banner = (array)($c['banner'] ?? []);
    $clean = [
      'announcement' => ['on' => !empty($c['announcement']['on']), 'text' => txt($c['announcement']['text'] ?? '', 200)],
      'banner' => ['title' => txt($banner['title'] ?? '', 80), 'subtitle' => txt($banner['subtitle'] ?? '', 300),
                   'image' => saveImage($banner['image'] ?? '', 'banner')],
      'sections' => [],
      'about' => txt($c['about'] ?? '', 4000),
      'contact' => [],
      'social' => [],
      'promos' => [],
    ];
    foreach (['featured', 'builds', 'finder', 'quotes', 'why'] as $s) $clean['sections'][$s] = !empty($c['sections'][$s]);
    foreach (['email', 'phone', 'address', 'hours'] as $f) $clean['contact'][$f] = txt($c['contact'][$f] ?? '', 200);
    foreach (['instagram', 'facebook', 'tiktok', 'whatsapp', 'youtube'] as $s) {
      $url = txt($c['social'][$s] ?? '', 300);
      if ($url !== '' && !preg_match('#^https?://#', $url)) fail('Social links must start with https://');
      $clean['social'][$s] = $url;
    }
    // promotional announcements: short messages with an optional end date
    foreach (array_slice((array)($c['promos'] ?? []), 0, 10) as $p) {
      $text = txt($p['text'] ?? '', 200);
      if ($text !== '') $clean['promos'][] = ['text' => $text, 'until' => preg_match('/^\d{4}-\d{2}-\d{2}$/', $p['until'] ?? '') ? $p['until'] : ''];
    }
    $old = setting($db, 'content', '{}');
    $json = json_encode($clean);
    $st = $db->prepare("INSERT INTO settings (k, v) VALUES ('content', ?) ON DUPLICATE KEY UPDATE v = VALUES(v)");
    $st->bind_param('s', $json);
    $st->execute();
    logActivity($db, $me, 'Edited website content', 'Website', '', '');
    return ['content' => $clean];
  },

  // Featured / Best seller / New arrival switches from the content page
  'flag' => function ($db, $me, $in) {
    need('content.manage');
    $field = $in['field'] ?? '';
    if (!in_array($field, ['featured', 'best_seller', 'new_arrival'], true)) fail('Unknown switch.');
    $id = txt($in['id'] ?? '', 40);
    $v = !empty($in['value']) ? 1 : 0;
    $st = $db->prepare("UPDATE products SET $field = ? WHERE id = ?");
    $st->bind_param('is', $v, $id);
    $st->execute();
    logActivity($db, $me, 'Changed homepage products', $id, [$field => 1 - $v], [$field => $v]);
    return ['ok' => true];
  },
];
