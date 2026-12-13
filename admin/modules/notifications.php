<?php
/*
 * notifications.php - the bell in the top bar.
 * A notification is shared by all staff; notification_reads remembers who read what.
 */
return [

  'list' => function ($db, $me, $in) {
    need('notifications.view');
    $uid = (int)$me['id'];
    $only = ($in['filter'] ?? '') === 'unread' ? "AND r.user_id IS NULL" : '';
    $limit = min(200, max(5, (int)($in['limit'] ?? 50)));
    $rows = $db->query("SELECT n.*, (r.user_id IS NOT NULL) is_read FROM notifications n
                        LEFT JOIN notification_reads r ON r.notification_id = n.id AND r.user_id = $uid
                        WHERE 1 $only ORDER BY n.id DESC LIMIT $limit")->fetch_all(MYSQLI_ASSOC);
    foreach ($rows as &$r) $r['is_read'] = (bool)$r['is_read'];
    $unread = (int)$db->query("SELECT COUNT(*) FROM notifications n LEFT JOIN notification_reads r ON r.notification_id = n.id AND r.user_id = $uid WHERE r.user_id IS NULL")->fetch_row()[0];
    return ['rows' => $rows, 'unread' => $unread, 'canManage' => hasPerm($db, $me, 'notifications.manage')];
  },

  // Just the number for the red badge on the bell (checked every 30 seconds)
  'count' => function ($db, $me, $in) {
    if (!hasPerm($db, $me, 'notifications.view')) return ['unread' => 0];
    $uid = (int)$me['id'];
    return ['unread' => (int)$db->query("SELECT COUNT(*) FROM notifications n LEFT JOIN notification_reads r ON r.notification_id = n.id AND r.user_id = $uid WHERE r.user_id IS NULL")->fetch_row()[0]];
  },

  'read' => function ($db, $me, $in) {
    need('notifications.view');
    $uid = (int)$me['id'];
    if (!empty($in['all'])) {
      $db->query("INSERT IGNORE INTO notification_reads (user_id, notification_id) SELECT $uid, id FROM notifications");
    } else {
      $id = (int)($in['id'] ?? 0);
      $db->query("INSERT IGNORE INTO notification_reads (user_id, notification_id) VALUES ($uid, $id)");
    }
    return ['ok' => true];
  },

  'delete' => function ($db, $me, $in) {
    need('notifications.manage');
    if (!empty($in['all'])) {
      $db->query("DELETE FROM notifications");
      $db->query("DELETE FROM notification_reads");
      logActivity($db, $me, 'Cleared all notifications');
    } else {
      $id = (int)($in['id'] ?? 0);
      $db->query("DELETE FROM notifications WHERE id = $id");
      $db->query("DELETE FROM notification_reads WHERE notification_id = $id");
    }
    return ['ok' => true];
  },
];
