<?php
/*
 * helpers.php - small functions used by every admin module.
 */

function out($data) { echo json_encode($data); exit; }
function fail($msg, $code = 400) { http_response_code($code); out(['error' => $msg]); }

// The signed-in STAFF member, fresh from MySQL, or null.
// Also ends the session when it was idle longer than the "session_minutes" setting.
function currentStaff($db) {
  if (empty($_SESSION['user']['id'])) return null;
  $limit = (int)setting($db, 'session_minutes', '120') * 60;
  if (!empty($_SESSION['last_seen']) && time() - $_SESSION['last_seen'] > $limit) { $_SESSION = []; return null; }
  $_SESSION['last_seen'] = time();
  $id = (int)$_SESSION['user']['id'];
  $u = $db->query("SELECT id, name, email, username, role, perms, status, avatar, last_login FROM users WHERE id = $id")->fetch_assoc();
  if (!$u || $u['role'] === 'customer' || $u['status'] !== 'active') return null;
  return $u;
}

// Stop with "403 Forbidden" unless the signed-in user has this permission
function need($perm) {
  global $db, $me;
  if (!hasPerm($db, $me, $perm)) fail('You do not have permission to do this (' . (PERMISSIONS[$perm] ?? $perm) . ').', 403);
}
// Only the Main Admin (Owner)
function needOwner() {
  global $me;
  if (!$me || $me['role'] !== 'admin') fail('Only the Main Admin can do this.', 403);
}

// Shared shape for a list with pages: page 1, 2, 3... of $per rows
function paginate($db, $sqlFrom, $types, $params, $orderBy, $page, $per = 20, $select = '*') {
  $page = max(1, (int)$page);
  $per = min(100, max(5, (int)$per));
  $st = $db->prepare("SELECT COUNT(*) c $sqlFrom");
  if ($types) $st->bind_param($types, ...$params);
  $st->execute();
  $total = (int)$st->get_result()->fetch_assoc()['c'];
  $offset = ($page - 1) * $per;
  $st = $db->prepare("SELECT $select $sqlFrom ORDER BY $orderBy LIMIT $per OFFSET $offset");
  if ($types) $st->bind_param($types, ...$params);
  $st->execute();
  $rows = $st->get_result()->fetch_all(MYSQLI_ASSOC);
  return ['rows' => $rows, 'total' => $total, 'page' => $page, 'pages' => max(1, (int)ceil($total / $per))];
}

// Save an uploaded picture. $img is either a data URL (the file itself, sent by the page)
// or an https:// link. Pictures go to the riglab/uploads folder. Returns the path to store.
function saveImage($img, $prefix) {
  $img = (string)$img;
  if ($img === '') return '';
  if (preg_match('#^(uploads/|img/)[\w./-]+$#', $img)) return $img;            // already saved earlier
  if (preg_match('#^https?://#', $img)) return substr($img, 0, 500);           // a link
  if (!preg_match('#^data:image/(jpeg|png|webp|gif);base64,(.+)$#', $img, $m)) fail('Unsupported picture format.');
  $bin = base64_decode($m[2]);
  if ($bin === false || strlen($bin) > 4000000) fail('A picture is too large (max 4 MB).');
  if (@getimagesizefromstring($bin) === false) fail('That file is not a valid picture.');
  $dir = __DIR__ . '/../../uploads';
  if (!is_dir($dir)) mkdir($dir, 0775, true);
  $ext = $m[1] === 'jpeg' ? 'jpg' : $m[1];
  $name = $prefix . '-' . bin2hex(random_bytes(6)) . '.' . $ext;
  file_put_contents("$dir/$name", $bin);
  return "uploads/$name";
}

// Clean text from the browser: trimmed and cut to a maximum length
function txt($v, $max = 255) { return mb_substr(trim((string)($v ?? '')), 0, $max); }

// Product row from MySQL -> what the dashboard pages use
function productOut($p) {
  return [
    'id' => $p['id'], 'k' => $p['k'], 'name' => $p['name'], 'spec' => $p['spec'], 'description' => $p['description'] ?? '',
    'price' => (int)$p['price'], 'sale_price' => $p['sale_price'] === null ? null : (int)$p['sale_price'],
    'sku' => $p['sku'], 'stock' => (int)$p['stock'], 'img' => $p['img'], 'images' => json_decode($p['images'] ?? '[]', true) ?: [],
    'featured' => (bool)$p['featured'], 'best_seller' => (bool)$p['best_seller'], 'new_arrival' => (bool)$p['new_arrival'],
    'active' => (bool)$p['active'], 'custom' => (bool)$p['custom'],
  ];
}

// The statuses an order can have, in workflow order
const ORDER_STATUSES = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned'];
