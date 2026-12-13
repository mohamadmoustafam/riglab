<?php
/*
 * dashboard.php - the overview page: cards, charts, recent lists, alerts.
 */
require_once __DIR__ . '/../lib/stats.php';

return [

  'overview' => function ($db, $me, $in) {
    need('dashboard.view');
    $low = (int)setting($db, 'low_stock_level', '3');
    $one = fn($sql) => $db->query($sql)->fetch_row()[0];

    $cards = [
      'sales'      => (int)$one("SELECT COALESCE(SUM(oi.qty),0) FROM order_items oi JOIN orders o ON o.no = oi.order_no WHERE o." . COUNTED),
      'revenue'    => (int)$one("SELECT COALESCE(SUM(total),0) FROM orders WHERE " . COUNTED),
      'orders'     => (int)$one("SELECT COUNT(*) FROM orders"),
      'products'   => (int)$one("SELECT COUNT(*) FROM products"),
      'customers'  => (int)$one("SELECT COUNT(*) FROM users WHERE role = 'customer'"),
      'pending'    => (int)$one("SELECT COUNT(*) FROM orders WHERE status = 'Pending'"),
      'low_stock'  => (int)$one("SELECT COUNT(*) FROM products WHERE stock > 0 AND stock <= $low"),
      'out_stock'  => (int)$one("SELECT COUNT(*) FROM products WHERE stock <= 0"),
    ];

    $period = in_array($in['period'] ?? '', ['daily', 'weekly', 'monthly', 'yearly'], true) ? $in['period'] : 'daily';
    $from = date('Y-m-d', strtotime('-1 year'));
    $to = date('Y-m-d');

    $recentOrders = $db->query("SELECT no, name, total, status, pay, paid, created_at FROM orders ORDER BY no DESC LIMIT 6")->fetch_all(MYSQLI_ASSOC);
    $recentCustomers = $db->query("SELECT id, name, email, created_at FROM users WHERE role = 'customer' ORDER BY id DESC LIMIT 6")->fetch_all(MYSQLI_ASSOC);
    $activity = hasPerm($db, $me, 'activity.view')
      ? $db->query("SELECT user_name, role, action, item, created_at FROM activity_log ORDER BY id DESC LIMIT 8")->fetch_all(MYSQLI_ASSOC)
      : null;   // null = this user may not see the activity log

    // Alerts: stock problems and orders waiting too long
    $alerts = [];
    foreach ($db->query("SELECT name, stock FROM products WHERE stock <= $low ORDER BY stock ASC LIMIT 6")->fetch_all(MYSQLI_ASSOC) as $p)
      $alerts[] = ['type' => (int)$p['stock'] <= 0 ? 'bad' : 'warn', 'text' => (int)$p['stock'] <= 0 ? "{$p['name']} is out of stock" : "{$p['name']}: only {$p['stock']} left", 'link' => 'inventory'];
    $late = (int)$one("SELECT COUNT(*) FROM orders WHERE status = 'Pending' AND created_at < NOW() - INTERVAL 2 DAY");
    if ($late) $alerts[] = ['type' => 'warn', 'text' => "$late pending order(s) waiting for more than 2 days", 'link' => 'orders'];

    return [
      'cards' => $cards,
      'series' => salesSeries($db, $period),
      'period' => $period,
      'best' => productSales($db, $from, $to, 'DESC', 5),
      'byCategory' => categorySales($db, $from, $to),
      'recentOrders' => $recentOrders,
      'recentCustomers' => $recentCustomers,
      'activity' => $activity,
      'alerts' => $alerts,
    ];
  },
];
