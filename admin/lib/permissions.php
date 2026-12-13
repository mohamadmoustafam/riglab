<?php
/*
 * permissions.php - the list of permissions and the checks that use them.
 *
 * Roles (users.role in MySQL):
 *   admin    = the Main Admin / Owner. Has every permission, always.
 *   coadmin  = Co-Admin. Only the permissions the Owner switched on.
 *   host     = Host / Staff. Only the permissions the Owner switched on.
 *   customer = a shop customer. No dashboard access at all.
 *
 * The permissions a Co-Admin or Host has are stored as a JSON list in users.perms,
 * e.g. ["orders.view","orders.edit"]. Every admin API action calls need() with the
 * permission it requires, so hiding a button in the page is NOT what protects it:
 * a direct request to the API is refused too.
 */
// key => label shown in the permission switches
const PERMISSIONS = [
  'dashboard.view'       => 'View Dashboard',
  'products.view'        => 'View Products',
  'products.add'         => 'Add Products',
  'products.edit'        => 'Edit Products',
  'products.delete'      => 'Delete Products',
  'categories.manage'    => 'Manage Categories',
  'orders.view'          => 'View Orders',
  'orders.create'        => 'Create Orders',
  'orders.edit'          => 'Edit Orders',
  'orders.cancel'        => 'Cancel Orders',
  'orders.delete'        => 'Delete Orders',
  'customers.view'       => 'View Customers',
  'customers.edit'       => 'Edit Customers',
  'inventory.manage'     => 'Manage Inventory',
  'discounts.manage'     => 'Manage Discounts',
  'analytics.view'       => 'View Analytics',
  'reports.export'       => 'Export Reports',
  'content.manage'       => 'Manage Website Content',
  'notifications.view'   => 'View Notifications',
  'notifications.manage' => 'Manage Notifications',
  'activity.view'        => 'View Activity Logs',
  'staff.manage'         => 'Manage Staff (Main Admin only)',
  'settings.manage'      => 'Access Store Settings (Main Admin only)',
];
// These can never be given to a Co-Admin or Host, even if someone tries
const OWNER_ONLY = ['staff.manage', 'settings.manage'];

const ROLE_LABELS = ['admin' => 'Main Admin', 'coadmin' => 'Co-Admin', 'host' => 'Host', 'customer' => 'Customer'];

// The list of permissions a user really has
function permsOf($u) {
  if (!$u || $u['role'] === 'customer') return [];
  if ($u['role'] === 'admin') return array_keys(PERMISSIONS);
  $list = json_decode($u['perms'] ?? '[]', true) ?: [];
  // keep only real permission names, never the owner-only ones
  return array_values(array_filter($list, fn($p) => isset(PERMISSIONS[$p]) && !in_array($p, OWNER_ONLY, true)));
}

// Does this user have permission $perm? Always re-reads the user from MySQL,
// so a permission removed by the Owner stops working immediately.
function hasPerm($db, $u, $perm) {
  if (!$u) return false;
  $id = (int)$u['id'];
  $fresh = $db->query("SELECT role, perms, status FROM users WHERE id = $id")->fetch_assoc();
  if (!$fresh || $fresh['status'] !== 'active') return false;
  return in_array($perm, permsOf($fresh), true);
}

// Write one line in the activity log (the audit trail the Owner can review)
function logActivity($db, $u, $action, $item = '', $old = '', $new = '') {
  $st = $db->prepare("INSERT INTO activity_log (user_id, user_name, role, action, item, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?, ?)");
  $uid = $u ? (int)$u['id'] : null;
  $name = $u['name'] ?? 'System';
  $role = $u['role'] ?? '';
  $old = is_string($old) ? $old : json_encode($old);
  $new = is_string($new) ? $new : json_encode($new);
  $st->bind_param('issssss', $uid, $name, $role, $action, $item, $old, $new);
  $st->execute();
}
