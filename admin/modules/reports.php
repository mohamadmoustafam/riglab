<?php
/*
 * reports.php - sales reports for any date range, grouped by day/week/month/year.
 *
 * Money words used in the report:
 *   Gross sales  = price of the products sold (before discounts, without delivery)
 *   Discounts    = coupon discounts given
 *   Shipping     = delivery fees charged
 *   Refunds      = money given back on paid orders that were cancelled or returned
 *   Net revenue  = gross - discounts + shipping - refunds
 * Unpaid orders that were cancelled or returned never became a sale, so they are left out.
 */
require_once __DIR__ . '/../lib/stats.php';

return [

  'summary' => function ($db, $me, $in) {
    need('analytics.view');
    if (!empty($in['export'])) {                // the page asks before exporting PDF / Excel
      need('reports.export');
      logActivity($db, $me, 'Exported report', ($in['from'] ?? '') . ' to ' . ($in['to'] ?? ''), '', strtoupper(txt($in['export'], 10)));
      return ['ok' => true];
    }
    $from = preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['from'] ?? '') ? $in['from'] : date('Y-m-d', strtotime('-29 days'));
    $to = preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['to'] ?? '') ? $in['to'] : date('Y-m-d');
    $groups = ['day' => '%Y-%m-%d', 'week' => '%x-W%v', 'month' => '%Y-%m', 'year' => '%Y'];
    $group = isset($groups[$in['group'] ?? '']) ? $in['group'] : 'day';
    $fmt = $groups[$group];

    $sold = "NOT (status IN ('Cancelled','Returned') AND paid = 0)";   // orders that count as sales
    $st = $db->prepare("SELECT DATE_FORMAT(created_at, '$fmt') period, COUNT(*) orders, SUM(subtotal) gross, SUM(discount) discounts,
                               SUM(shipping) shipping, SUM(refunded) refunds
                        FROM orders WHERE $sold AND DATE(created_at) BETWEEN ? AND ? GROUP BY period ORDER BY period");
    $st->bind_param('ss', $from, $to);
    $st->execute();
    $rows = $st->get_result()->fetch_all(MYSQLI_ASSOC);
    $tot = ['orders' => 0, 'gross' => 0, 'discounts' => 0, 'shipping' => 0, 'refunds' => 0, 'net' => 0];
    foreach ($rows as &$r) {
      foreach (['orders', 'gross', 'discounts', 'shipping', 'refunds'] as $f) { $r[$f] = (int)$r[$f]; $tot[$f] += $r[$f]; }
      $r['net'] = $r['gross'] - $r['discounts'] + $r['shipping'] - $r['refunds'];
      $tot['net'] += $r['net'];
    }
    $tot['average'] = $tot['orders'] ? (int)round($tot['net'] / $tot['orders']) : 0;

    $st = $db->prepare("SELECT COALESCE(SUM(oi.qty), 0) FROM order_items oi JOIN orders o ON o.no = oi.order_no WHERE o." . COUNTED . " AND DATE(o.created_at) BETWEEN ? AND ?");
    $st->bind_param('ss', $from, $to);
    $st->execute();
    $tot['items'] = (int)$st->get_result()->fetch_row()[0];

    // customers
    $q = fn($sql) => (function () use ($db, $sql, $from, $to) { $s = $db->prepare($sql); $s->bind_param('ss', $from, $to); $s->execute(); return (int)$s->get_result()->fetch_row()[0]; })();
    $customers = [
      'total' => (int)$db->query("SELECT COUNT(*) FROM users WHERE role = 'customer'")->fetch_row()[0],
      'new' => $q("SELECT COUNT(*) FROM users WHERE role = 'customer' AND DATE(created_at) BETWEEN ? AND ?"),
      'buyers' => $q("SELECT COUNT(DISTINCT user_id) FROM orders WHERE user_id IS NOT NULL AND " . COUNTED . " AND DATE(created_at) BETWEEN ? AND ?"),
      'repeat' => $q("SELECT COUNT(*) FROM (SELECT user_id FROM orders WHERE user_id IS NOT NULL AND " . COUNTED . " AND DATE(created_at) BETWEEN ? AND ? GROUP BY user_id HAVING COUNT(*) > 1) t"),
      'guest_orders' => $q("SELECT COUNT(*) FROM orders WHERE user_id IS NULL AND " . COUNTED . " AND DATE(created_at) BETWEEN ? AND ?"),
    ];
    $st = $db->prepare("SELECT name, COUNT(*) orders, SUM(total) spent FROM orders WHERE " . COUNTED . " AND DATE(created_at) BETWEEN ? AND ? GROUP BY name, phone ORDER BY spent DESC LIMIT 5");
    $st->bind_param('ss', $from, $to);
    $st->execute();
    $customers['top'] = $st->get_result()->fetch_all(MYSQLI_ASSOC);

    return [
      'from' => $from, 'to' => $to, 'group' => $group,
      'rows' => $rows, 'totals' => $tot,
      'best' => productSales($db, $from, $to, 'DESC', 10),
      'least' => productSales($db, $from, $to, 'ASC', 10),
      'categories' => categorySales($db, $from, $to),
      'customers' => $customers,
      'canExport' => hasPerm($db, $me, 'reports.export'),
    ];
  },
];
