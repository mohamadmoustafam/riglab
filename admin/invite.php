<?php
/*
 * admin/invite.php - the page a new staff member opens from the invitation link.
 * They choose their password here (js/invite.js sends it to api.php "auth.invite_accept").
 */
header('X-Frame-Options: DENY');
readfile(__DIR__ . '/invite.html');
