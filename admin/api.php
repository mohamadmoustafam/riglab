<?php
/*
 * admin/api.php - the server side of the ADMIN DASHBOARD.
 *
 * The dashboard's JavaScript calls  admin/api.php?action=module.task  for example
 * "products.list" or "orders.status", with the data as JSON in the request body.
 *
 * How a request is handled:
 *   1. find who is signed in (must be staff: Owner, Co-Admin or Host, and active)
 *   2. check the CSRF token (a secret only our own page knows, against forged requests)
 *   3. load modules/<module>.php, which returns a list of tasks, and run the task
 *   4. each task starts with need('some.permission') -> refused with 403 if missing
 *
 * So the permissions are enforced HERE on the server. Typing an address or sending
 * a request by hand does not get around them.
 */
session_start();
header('Content-Type: application/json');
header('X-Content-Type-Options: nosniff');
require __DIR__ . '/../db.php';
require_once __DIR__ . '/lib/permissions.php';
require __DIR__ . '/lib/helpers.php';

$action = $_GET['action'] ?? '';
$in = json_decode(file_get_contents('php://input'), true) ?: [];

// Only POST requests, so links or images can never trigger an action
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Use POST.', 405);

[$module, $task] = array_pad(explode('.', $action, 2), 2, '');
$MODULES = ['auth', 'dashboard', 'products', 'categories', 'orders', 'customers', 'inventory', 'coupons',
            'reports', 'content', 'notifications', 'staff', 'activity', 'settings', 'profile'];
if (!in_array($module, $MODULES, true)) fail('Unknown action.', 404);

// These auth tasks work without being signed in (signing in, accepting an invitation)
$public = in_array($action, ['auth.login', 'auth.me', 'auth.invite_info', 'auth.invite_accept'], true);

$me = currentStaff($db);
if (!$public) {
  if (!$me) fail('Your session has ended. Please sign in again.', 401);
  // CSRF check: the page sends back the token it got at sign-in in the X-CSRF header
  $sent = $_SERVER['HTTP_X_CSRF'] ?? '';
  if (empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $sent)) fail('Security check failed. Reload the page.', 419);
}

$tasks = require __DIR__ . "/modules/$module.php";
if (!isset($tasks[$task])) fail('Unknown action.', 404);

try {
  $result = $tasks[$task]($db, $me, $in);
  out($result ?? ['ok' => true]);
} catch (mysqli_sql_exception $e) {
  // a duplicate unique value (same email, SKU, coupon code...) gives error 1062
  if ($e->getCode() === 1062) fail('This value is already used by another record.');
  fail('Database error: ' . $e->getMessage(), 500);
}
