<?php
/*
 * db.php - connects to MySQL and makes sure every table exists.
 *
 * It is included by index.php, api.php (the shop) and admin/api.php (the dashboard).
 * The first time it runs it creates the "riglab" database and all tables.
 * When the project gets new features, the "migrations" further down add the
 * new columns to an existing database, so nobody loses their data.
 *
 * XAMPP defaults: user "root", no password.
 */
$DB_HOST = '127.0.0.1';
$DB_USER = 'root';
$DB_PASS = '';
$DB_NAME = 'riglab';
/*
 * ON A REAL HOSTING (InfinityFree...): the hosting gives you its own MySQL server,
 * user, password and database name. Put them in a file "config.php" next to this
 * one (it is NOT uploaded to GitHub, so the password stays private):
 *   <?php $DB_HOST = 'sqlXXX.infinityfree.com'; $DB_USER = 'if0_...'; $DB_PASS = '...'; $DB_NAME = 'if0_..._riglab';
 */
if (is_file(__DIR__ . '/config.php')) require __DIR__ . '/config.php';

// Make mysqli throw exceptions on errors, so we can catch them with try/catch
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
try {
  $db = new mysqli($DB_HOST, $DB_USER, $DB_PASS);
} catch (mysqli_sql_exception $e) {
  http_response_code(500);
  header('Content-Type: application/json');
  die(json_encode(['error' => 'Cannot connect to MySQL. Start MySQL in the XAMPP Control Panel.']));
}
$db->set_charset('utf8mb4');
// On XAMPP we can create the database ourselves. On a hosting it already exists
// (made in the hosting panel) and creating databases is not allowed, so we skip it.
try {
  $db->query("CREATE DATABASE IF NOT EXISTS `$DB_NAME` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
} catch (mysqli_sql_exception $e) {}
$db->select_db($DB_NAME);

/* ------------------------------------------------------------------
 * TABLES (created only if they do not exist yet)
 * ------------------------------------------------------------------ */

// Everyone who can sign in. role: customer / admin (= the Owner) / coadmin / host
$db->query("CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  pass_hash VARCHAR(255) NOT NULL,
  role ENUM('customer','admin') NOT NULL DEFAULT 'customer',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");

// Products: the built-in catalogue (custom = 0) and products the staff add (custom = 1)
$db->query("CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(40) PRIMARY KEY,
  k VARCHAR(20) NOT NULL,
  name VARCHAR(200) NOT NULL,
  spec VARCHAR(300) NOT NULL DEFAULT '',
  price INT NOT NULL,
  stock INT NOT NULL DEFAULT 0,
  img VARCHAR(500) NOT NULL DEFAULT '',
  custom TINYINT(1) NOT NULL DEFAULT 0
)");

$db->query("CREATE TABLE IF NOT EXISTS orders (
  no INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  email VARCHAR(190) NOT NULL DEFAULT '',
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  addr VARCHAR(255) NOT NULL,
  items TEXT NOT NULL,
  total INT NOT NULL,
  pay VARCHAR(20) NOT NULL,
  paid TINYINT(1) NOT NULL DEFAULT 0,
  card_last4 CHAR(4) NOT NULL DEFAULT '',
  brand VARCHAR(20) NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'Pending',
  assembly TINYINT(1) NOT NULL DEFAULT 0,
  created_by VARCHAR(190) NOT NULL DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) AUTO_INCREMENT=1052");

// One row per product inside an order (a whole PC build becomes its 8 parts).
// Used by the reports: best / least selling products and sales by category.
$db->query("CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_no INT NOT NULL,
  product_id VARCHAR(40) NOT NULL,
  name VARCHAR(200) NOT NULL,
  k VARCHAR(20) NOT NULL,
  qty INT NOT NULL,
  unit_price INT NOT NULL,
  INDEX (order_no), INDEX (product_id)
)");

$db->query("CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(30) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  image VARCHAR(500) NOT NULL DEFAULT '',
  active TINYINT(1) NOT NULL DEFAULT 1,
  sort INT NOT NULL DEFAULT 0,
  builtin TINYINT(1) NOT NULL DEFAULT 0
)");

$db->query("CREATE TABLE IF NOT EXISTS coupons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  type ENUM('percent','fixed') NOT NULL DEFAULT 'percent',
  value INT NOT NULL,
  min_order INT NOT NULL DEFAULT 0,
  max_uses INT NOT NULL DEFAULT 0,
  used INT NOT NULL DEFAULT 0,
  expires DATE NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");

$db->query("CREATE TABLE IF NOT EXISTS coupon_uses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  coupon_id INT NOT NULL,
  order_no INT NOT NULL,
  user_id INT NULL,
  amount INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");

// Every stock change: which product, how much, why, who
$db->query("CREATE TABLE IF NOT EXISTS stock_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id VARCHAR(40) NOT NULL,
  product_name VARCHAR(200) NOT NULL DEFAULT '',
  change_qty INT NOT NULL,
  old_stock INT NOT NULL,
  new_stock INT NOT NULL,
  reason VARCHAR(150) NOT NULL DEFAULT '',
  user_name VARCHAR(100) NOT NULL DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");

// Every action of the staff (the audit log)
$db->query("CREATE TABLE IF NOT EXISTS activity_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  user_name VARCHAR(100) NOT NULL DEFAULT '',
  role VARCHAR(20) NOT NULL DEFAULT '',
  action VARCHAR(100) NOT NULL,
  item VARCHAR(200) NOT NULL DEFAULT '',
  old_value TEXT,
  new_value TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");

$db->query("CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type VARCHAR(30) NOT NULL,
  message VARCHAR(300) NOT NULL,
  link VARCHAR(100) NOT NULL DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");
// Which staff member has read which notification
$db->query("CREATE TABLE IF NOT EXISTS notification_reads (
  user_id INT NOT NULL,
  notification_id INT NOT NULL,
  PRIMARY KEY (user_id, notification_id)
)");

// Named sets of permissions ("Order Manager", ...) the Owner can apply quickly
$db->query("CREATE TABLE IF NOT EXISTS perm_groups (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  perms TEXT NOT NULL
)");

// Invitation links for new staff (they choose their own password)
$db->query("CREATE TABLE IF NOT EXISTS invites (
  token CHAR(64) PRIMARY KEY,
  user_id INT NOT NULL,
  expires DATETIME NOT NULL,
  used TINYINT(1) NOT NULL DEFAULT 0
)");

// Store settings and website content, as key -> value (value is text or JSON)
$db->query("CREATE TABLE IF NOT EXISTS settings (
  k VARCHAR(60) PRIMARY KEY,
  v MEDIUMTEXT
)");

// Sign-in attempts, to block password guessing
$db->query("CREATE TABLE IF NOT EXISTS login_attempts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  ok TINYINT(1) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (email), INDEX (created_at)
)");

/* ------------------------------------------------------------------
 * MIGRATIONS: add new columns to tables that already existed
 * ------------------------------------------------------------------ */

// Does table $t already have column $c?
function hasColumn($db, $t, $c) {
  $st = $db->prepare("SELECT COUNT(*) c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?");
  $st->bind_param('ss', $t, $c);
  $st->execute();
  return (int)$st->get_result()->fetch_assoc()['c'] > 0;
}
// Add a column only if it is missing
function addColumn($db, $t, $c, $definition) {
  if (!hasColumn($db, $t, $c)) $db->query("ALTER TABLE `$t` ADD COLUMN `$c` $definition");
}

// The schema version is saved in settings, so these checks run only once per update
$SCHEMA_VERSION = 2;
$row = $db->query("SELECT v FROM settings WHERE k = 'schema_version'")->fetch_assoc();
if (!$row || (int)$row['v'] < $SCHEMA_VERSION) {
  // users: staff roles, permissions, profile, status
  $db->query("ALTER TABLE users MODIFY role ENUM('customer','admin','coadmin','host') NOT NULL DEFAULT 'customer'");
  addColumn($db, 'users', 'username', "VARCHAR(60) NULL UNIQUE");
  addColumn($db, 'users', 'phone', "VARCHAR(40) NOT NULL DEFAULT ''");
  addColumn($db, 'users', 'address', "VARCHAR(255) NOT NULL DEFAULT ''");
  addColumn($db, 'users', 'perms', "TEXT NULL");
  addColumn($db, 'users', 'group_id', "INT NULL");
  addColumn($db, 'users', 'status', "ENUM('active','suspended') NOT NULL DEFAULT 'active'");
  addColumn($db, 'users', 'avatar', "MEDIUMTEXT NULL");
  addColumn($db, 'users', 'last_login', "DATETIME NULL");

  // products: everything the product form needs
  addColumn($db, 'products', 'description', "TEXT NULL");
  addColumn($db, 'products', 'sale_price', "INT NULL");
  addColumn($db, 'products', 'sku', "VARCHAR(60) NOT NULL DEFAULT ''");
  addColumn($db, 'products', 'images', "TEXT NULL");
  addColumn($db, 'products', 'featured', "TINYINT(1) NOT NULL DEFAULT 0");
  addColumn($db, 'products', 'best_seller', "TINYINT(1) NOT NULL DEFAULT 0");
  addColumn($db, 'products', 'new_arrival', "TINYINT(1) NOT NULL DEFAULT 0");
  addColumn($db, 'products', 'active', "TINYINT(1) NOT NULL DEFAULT 1");
  addColumn($db, 'products', 'created_at', "TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP");

  // orders: money details, notes, stock workflow
  addColumn($db, 'orders', 'subtotal', "INT NOT NULL DEFAULT 0");
  addColumn($db, 'orders', 'shipping', "INT NOT NULL DEFAULT 0");
  addColumn($db, 'orders', 'discount', "INT NOT NULL DEFAULT 0");
  addColumn($db, 'orders', 'coupon', "VARCHAR(40) NOT NULL DEFAULT ''");
  addColumn($db, 'orders', 'refunded', "INT NOT NULL DEFAULT 0");
  addColumn($db, 'orders', 'notes', "TEXT NULL");
  addColumn($db, 'orders', 'stock_taken', "TINYINT(1) NOT NULL DEFAULT 1");
  addColumn($db, 'orders', 'updated_at', "TIMESTAMP NULL DEFAULT NULL");
  $db->query("UPDATE orders SET subtotal = total WHERE subtotal = 0");

  $db->query("INSERT INTO settings (k, v) VALUES ('schema_version', '$SCHEMA_VERSION') ON DUPLICATE KEY UPDATE v = '$SCHEMA_VERSION'");
}

/* ------------------------------------------------------------------
 * FIRST-RUN DATA
 * ------------------------------------------------------------------ */

// The Owner account: admin@riglab.com / admin123 (change this password in Settings!)
$r = $db->query("SELECT COUNT(*) c FROM users WHERE role = 'admin'")->fetch_assoc();
if ((int)$r['c'] === 0) {
  $h = password_hash('admin123', PASSWORD_DEFAULT);
  $st = $db->prepare("INSERT INTO users (name, email, username, pass_hash, role) VALUES ('Admin', 'admin@riglab.com', 'owner', ?, 'admin')");
  $st->bind_param('s', $h);
  $st->execute();
}

// Older databases: give the Owner a username
$db->query("UPDATE users SET username = 'owner' WHERE role = 'admin' AND username IS NULL");

// The 9 categories of the shop (the first 8 are used by the 3D builder)
$r = $db->query("SELECT COUNT(*) c FROM categories")->fetch_assoc();
if ((int)$r['c'] === 0) {
  $cats = [['cpu', 'Processors'], ['board', 'Motherboards'], ['cooler', 'Coolers'], ['ram', 'Memory'], ['gpu', 'Graphics cards'],
           ['ssd', 'Storage'], ['psu', 'Power supplies'], ['case', 'Cases'], ['acc', 'Accessories']];
  $st = $db->prepare("INSERT INTO categories (slug, name, description, sort, builtin) VALUES (?, ?, '', ?, ?)");
  foreach ($cats as $i => $c) {
    $builtin = $c[0] === 'acc' ? 0 : 1;
    $st->bind_param('ssii', $c[0], $c[1], $i, $builtin);
    $st->execute();
  }
}

// Ready-made permission groups
$r = $db->query("SELECT COUNT(*) c FROM perm_groups")->fetch_assoc();
if ((int)$r['c'] === 0) {
  $groups = [
    'Order Manager' => ['dashboard.view', 'orders.view', 'orders.create', 'orders.edit', 'orders.cancel', 'customers.view', 'notifications.view'],
    'Product Manager' => ['dashboard.view', 'products.view', 'products.add', 'products.edit', 'products.delete', 'categories.manage', 'inventory.manage'],
    'Inventory Manager' => ['dashboard.view', 'products.view', 'inventory.manage', 'notifications.view'],
    'Customer Support' => ['dashboard.view', 'orders.view', 'orders.edit', 'customers.view', 'customers.edit', 'notifications.view'],
    'Marketing Manager' => ['dashboard.view', 'products.view', 'discounts.manage', 'content.manage', 'analytics.view', 'reports.export'],
  ];
  $st = $db->prepare("INSERT INTO perm_groups (name, perms) VALUES (?, ?)");
  foreach ($groups as $name => $perms) {
    $json = json_encode($perms);
    $st->bind_param('ss', $name, $json);
    $st->execute();
  }
}

// Default store settings and website content (only added if missing)
$defaults = [
  'store_name' => 'RigLab',
  'store_description' => 'PC parts, ready builds and a 3D builder that checks compatibility.',
  'store_email' => 'hello@riglab.com',
  'store_phone' => '+961 1 234 567',
  'store_address' => 'Hamra, Beirut, Lebanon',
  'store_logo' => '',
  'currency' => 'USD',
  'lbp_rate' => '89500',
  'shipping_fee' => '15',
  'free_shipping_over' => '1000',
  'payment_methods' => json_encode(['card', 'cod', 'pos', 'whish', 'omt', 'bank']),
  'stock_mode' => 'order',            // order = stock taken when ordered, confirm = when confirmed
  'low_stock_level' => '3',
  'session_minutes' => '120',
  'min_password' => '8',
  'max_login_attempts' => '5',
  'content' => json_encode([
    'announcement' => ['on' => true, 'text' => 'Free delivery on orders over $1,000 · every build checked before you pay'],
    'banner' => ['title' => '', 'subtitle' => ''],
    'sections' => ['featured' => true, 'builds' => true, 'finder' => true, 'quotes' => true, 'why' => true],
    'about' => 'RigLab is a PC parts store with a live 3D builder that checks every build before you pay.',
    'social' => ['instagram' => '', 'facebook' => '', 'tiktok' => '', 'whatsapp' => ''],
  ]),
];
$st = $db->prepare("INSERT IGNORE INTO settings (k, v) VALUES (?, ?)");
foreach ($defaults as $k => $v) {
  $st->bind_param('ss', $k, $v);
  $st->execute();
}

/* ------------------------------------------------------------------
 * HELPERS shared by the shop API and the admin API
 * ------------------------------------------------------------------ */

// Read one setting, or all of them as an array
function setting($db, $k, $default = '') {
  $st = $db->prepare("SELECT v FROM settings WHERE k = ?");
  $st->bind_param('s', $k);
  $st->execute();
  $r = $st->get_result()->fetch_assoc();
  return $r ? $r['v'] : $default;
}
function allSettings($db) {
  $out = [];
  $res = $db->query("SELECT k, v FROM settings");
  while ($r = $res->fetch_assoc()) $out[$r['k']] = $r['v'];
  return $out;
}

// Add a notification for the staff (new order, low stock, ...). link = admin page to open.
function notify($db, $type, $message, $link = '') {
  $st = $db->prepare("INSERT INTO notifications (type, message, link) VALUES (?, ?, ?)");
  $st->bind_param('sss', $type, $message, $link);
  $st->execute();
}

// Change a product's stock by $delta, write it in the stock log, warn when it gets low
function changeStock($db, $productId, $delta, $reason, $userName) {
  $st = $db->prepare("SELECT name, stock FROM products WHERE id = ?");
  $st->bind_param('s', $productId);
  $st->execute();
  $p = $st->get_result()->fetch_assoc();
  if (!$p) return;
  $old = (int)$p['stock'];
  $new = max(0, $old + $delta);
  $st = $db->prepare("UPDATE products SET stock = ? WHERE id = ?");
  $st->bind_param('is', $new, $productId);
  $st->execute();
  $change = $new - $old;
  $st = $db->prepare("INSERT INTO stock_log (product_id, product_name, change_qty, old_stock, new_stock, reason, user_name) VALUES (?, ?, ?, ?, ?, ?, ?)");
  $st->bind_param('ssiiiss', $productId, $p['name'], $change, $old, $new, $reason, $userName);
  $st->execute();
  $low = (int)setting($db, 'low_stock_level', '3');
  if ($new === 0 && $old > 0) notify($db, 'out_of_stock', $p['name'] . ' is out of stock', 'inventory');
  elseif ($new > 0 && $new <= $low && $old > $low) notify($db, 'low_stock', $p['name'] . " is running low ($new left)", 'inventory');
}

// The price a customer pays now: the discounted price if there is one
function effectivePrice($p) {
  return ($p['sale_price'] !== null && (int)$p['sale_price'] > 0) ? (int)$p['sale_price'] : (int)$p['price'];
}

// Save each product of an order in order_items (a build is split into its parts)
function saveOrderItems($db, $orderNo, $parts) {
  $get = $db->prepare("SELECT name, k, price, sale_price FROM products WHERE id = ?");
  $ins = $db->prepare("INSERT INTO order_items (order_no, product_id, name, k, qty, unit_price) VALUES (?, ?, ?, ?, ?, ?)");
  foreach ($parts as $id => $qty) {
    $id = (string)$id;
    $qty = (int)$qty;
    $get->bind_param('s', $id);
    $get->execute();
    $p = $get->get_result()->fetch_assoc();
    if (!$p) continue;
    $price = effectivePrice($p);
    $ins->bind_param('isssii', $orderNo, $id, $p['name'], $p['k'], $qty, $price);
    $ins->execute();
  }
}

// Check a coupon code against an order subtotal. Returns [coupon row, discount] or an error text.
function checkCoupon($db, $code, $subtotal) {
  $code = strtoupper(trim($code));
  $st = $db->prepare("SELECT * FROM coupons WHERE code = ?");
  $st->bind_param('s', $code);
  $st->execute();
  $c = $st->get_result()->fetch_assoc();
  if (!$c || !$c['active']) return 'This coupon code is not valid.';
  if ($c['expires'] && $c['expires'] < date('Y-m-d')) return 'This coupon has expired.';
  if ((int)$c['max_uses'] > 0 && (int)$c['used'] >= (int)$c['max_uses']) return 'This coupon has been used up.';
  if ($subtotal < (int)$c['min_order']) return 'This coupon needs an order of at least $' . number_format($c['min_order']) . '.';
  $discount = $c['type'] === 'percent' ? (int)round($subtotal * (int)$c['value'] / 100) : (int)$c['value'];
  return [$c, min($discount, $subtotal)];
}
