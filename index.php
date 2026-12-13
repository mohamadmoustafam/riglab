<?php
// RigLab - entry point: makes sure the database exists, then serves the site
require __DIR__ . '/db.php';
readfile(__DIR__ . '/index.html');
