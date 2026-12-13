<?php
/*
 * activity.php - the activity log: who did what, on which item, old value -> new value, when.
 */
return [

  'list' => function ($db, $me, $in) {
    need('activity.view');
    $where = ['1=1']; $types = ''; $params = [];
    if (($q = txt($in['q'] ?? '')) !== '') { $where[] = '(action LIKE ? OR item LIKE ? OR user_name LIKE ?)'; $like = "%$q%"; $types .= 'sss'; array_push($params, $like, $like, $like); }
    if (in_array($in['role'] ?? '', ['admin', 'coadmin', 'host', 'customer'], true)) { $where[] = 'role = ?'; $types .= 's'; $params[] = $in['role']; }
    if ((int)($in['user'] ?? 0)) { $where[] = 'user_id = ?'; $types .= 'i'; $params[] = (int)$in['user']; }
    if (!empty($in['from'])) { $where[] = 'DATE(created_at) >= ?'; $types .= 's'; $params[] = txt($in['from'], 10); }
    if (!empty($in['to'])) { $where[] = 'DATE(created_at) <= ?'; $types .= 's'; $params[] = txt($in['to'], 10); }
    $res = paginate($db, 'FROM activity_log WHERE ' . implode(' AND ', $where), $types, $params, 'id DESC', $in['page'] ?? 1, $in['per'] ?? 30);
    $res['users'] = $db->query("SELECT id, name, role FROM users WHERE role <> 'customer' ORDER BY name")->fetch_all(MYSQLI_ASSOC);
    return $res;
  },
];
