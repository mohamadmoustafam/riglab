<?php
/*
 * stats.php - the numbers behind the dashboard charts and the reports.
 * Everything is calculated from the real orders in MySQL.
 *
 * "Counted" orders = every order that is not Cancelled or Returned.
 */
const COUNTED = "status NOT IN ('Cancelled','Returned')";

// Revenue and number of orders per day / week / month / year, with empty periods filled with 0
function salesSeries($db, $period) {
  $buckets = [];   // label => [revenue, orders]
  $now = new DateTime('today');
  if ($period === 'weekly') {
    $start = (clone $now)->modify('monday this week')->modify('-11 weeks');
    for ($i = 0; $i < 12; $i++) { $d = (clone $start)->modify("+$i weeks"); $buckets[$d->format('o-W')] = ['label' => 'Wk ' . $d->format('M j'), 'revenue' => 0, 'orders' => 0]; }
    $sql = "SELECT DATE_FORMAT(created_at, '%x-%v') b, SUM(total) r, COUNT(*) n FROM orders WHERE " . COUNTED . " AND created_at >= ? GROUP BY b";
    $from = $start->format('Y-m-d');
  } elseif ($period === 'monthly') {
    $start = (clone $now)->modify('first day of this month')->modify('-11 months');
    for ($i = 0; $i < 12; $i++) { $d = (clone $start)->modify("+$i months"); $buckets[$d->format('Y-m')] = ['label' => $d->format('M Y'), 'revenue' => 0, 'orders' => 0]; }
    $sql = "SELECT DATE_FORMAT(created_at, '%Y-%m') b, SUM(total) r, COUNT(*) n FROM orders WHERE " . COUNTED . " AND created_at >= ? GROUP BY b";
    $from = $start->format('Y-m-d');
  } elseif ($period === 'yearly') {
    $y = (int)$now->format('Y');
    for ($i = $y - 4; $i <= $y; $i++) $buckets[(string)$i] = ['label' => (string)$i, 'revenue' => 0, 'orders' => 0];
    $sql = "SELECT YEAR(created_at) b, SUM(total) r, COUNT(*) n FROM orders WHERE " . COUNTED . " AND created_at >= ? GROUP BY b";
    $from = ($y - 4) . '-01-01';
  } else { // daily: the last 30 days
    $start = (clone $now)->modify('-29 days');
    for ($i = 0; $i < 30; $i++) { $d = (clone $start)->modify("+$i days"); $buckets[$d->format('Y-m-d')] = ['label' => $d->format('M j'), 'revenue' => 0, 'orders' => 0]; }
    $sql = "SELECT DATE(created_at) b, SUM(total) r, COUNT(*) n FROM orders WHERE " . COUNTED . " AND created_at >= ? GROUP BY b";
    $from = $start->format('Y-m-d');
  }
  $st = $db->prepare($sql);
  $st->bind_param('s', $from);
  $st->execute();
  foreach ($st->get_result()->fetch_all(MYSQLI_ASSOC) as $r) {
    $key = (string)$r['b'];
    if (isset($buckets[$key])) { $buckets[$key]['revenue'] = (int)$r['r']; $buckets[$key]['orders'] = (int)$r['n']; }
  }
  return array_values($buckets);
}

// Products sold the most (or the least, $dir = 'ASC') between two dates
function productSales($db, $from, $to, $dir = 'DESC', $limit = 5) {
  $dir = $dir === 'ASC' ? 'ASC' : 'DESC';
  // LEFT JOIN from products, so products that never sold appear with 0 in the "least selling" list
  $sql = "SELECT p.id, p.name, p.k, COALESCE(SUM(s.qty), 0) qty, COALESCE(SUM(s.qty * s.unit_price), 0) revenue
          FROM products p
          LEFT JOIN (SELECT oi.product_id, oi.qty, oi.unit_price FROM order_items oi JOIN orders o ON o.no = oi.order_no
                     WHERE o." . COUNTED . " AND DATE(o.created_at) BETWEEN ? AND ?) s ON s.product_id = p.id
          GROUP BY p.id, p.name, p.k ORDER BY qty $dir, revenue $dir LIMIT " . (int)$limit;
  $st = $db->prepare($sql);
  $st->bind_param('ss', $from, $to);
  $st->execute();
  return $st->get_result()->fetch_all(MYSQLI_ASSOC);
}

// Revenue per category between two dates
function categorySales($db, $from, $to) {
  $sql = "SELECT c.slug, c.name, COALESCE(SUM(s.qty * s.unit_price), 0) revenue, COALESCE(SUM(s.qty), 0) qty
          FROM categories c
          LEFT JOIN (SELECT oi.k, oi.qty, oi.unit_price FROM order_items oi JOIN orders o ON o.no = oi.order_no
                     WHERE o." . COUNTED . " AND DATE(o.created_at) BETWEEN ? AND ?) s ON s.k = c.slug
          GROUP BY c.slug, c.name ORDER BY revenue DESC";
  $st = $db->prepare($sql);
  $st->bind_param('ss', $from, $to);
  $st->execute();
  return $st->get_result()->fetch_all(MYSQLI_ASSOC);
}
