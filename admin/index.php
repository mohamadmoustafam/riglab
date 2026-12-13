<?php
/*
 * admin/index.php - the address of the dashboard: http://localhost/riglab/admin/
 *
 * Protected route: the dashboard page (app.html) is only sent to a signed-in, active
 * staff member. Everyone else is sent to the shop's normal sign-in page (../#login):
 * there is ONE sign-in for everybody, and the "role" in the database decides
 * whether the person is a customer or staff.
 * (The data itself is protected separately: every request to admin/api.php checks
 * the permissions again.)
 */
session_start();
require __DIR__ . '/../db.php';
require_once __DIR__ . '/lib/permissions.php';
require __DIR__ . '/lib/helpers.php';

header('X-Frame-Options: DENY');              // the dashboard cannot be shown inside another site
header('Referrer-Policy: same-origin');
if (!currentStaff($db)) {
  header('Location: ../#login');            // not staff (or not signed in) -> the shop sign-in
  exit;
}
readfile(__DIR__ . '/app.html');
