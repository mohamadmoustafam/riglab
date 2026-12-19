RigLab - PC parts store (group website project)
Yehya Yaktin · Adnan Shahin · Mohamad Mohamad

RUN WITH XAMPP (PHP + MySQL)
1. Put this "riglab" folder inside C:\xampp\htdocs
2. Open the XAMPP Control Panel and press Start on Apache and MySQL
3. Open http://localhost/riglab/ in the browser
The first visit creates the "riglab" database and its tables by itself
(users, products, orders). You can see them in http://localhost/phpmyadmin

FILES
index.php      entry page: prepares the database, then shows index.html
index.html     the structure of all the pages (HTML only)
css/style.css  all the styles (CSS only)
js/            all the behaviour (JavaScript only), one file per part:
  utils.js       small helpers ($, esc, money format, dates)
  theme.js       light/dark theme, ink animation, "hug" button
  catalogue.js   the products, ready builds, payment methods, compatibility checks
  api.js         talking to api.php when running on XAMPP
  state.js       shared data (build, cart, user, orders) and saving it
  drawings.js    product pictures (photo / 3D render / simple drawing)
  scene3d.js     the 3D PC with Three.js (every part and every case)
  builder.js     the PC builder page
  home.js        the home page (ready builds, quotes, budget finder)
  shop.js        the shop page
  product.js     one product's page
  cart.js        cart and checkout
  payment.js     the Visa/Mastercard steps (demo, nothing is charged)
  slingshot.js   the slingshot that throws weak passwords off the page
  account.js     sign in / create account and My orders
  admin.js       the admin dashboard
  main.js        page switching (router) and start-up - loaded last
api.php        PHP API the site talks to (accounts, orders, products, stock)
db.php         MySQL connection + creates the database/tables + admin account
img/           product photos
uploads/       photos the admin uploads (created automatically)
Every file starts with a comment explaining what it does, and the code has
comments explaining each part.

ACCOUNTS
Admin: admin@riglab.com / admin123 (passwords are stored with password_hash)
Customers: press "Create account" on the sign-in page.

TEST CARD (demo checkout, no real money)
4242 4242 4242 4242 · any future expiry · any 3-digit CVV
The 6-digit code shows as a pop-up "SMS" at the top of the screen.

If index.html is opened directly (without XAMPP) the site still works,
saving everything only in the browser.

ADMIN DASHBOARD (admin/)
------------------------
Open http://localhost/riglab/admin/
First login (Main Admin / Owner): admin@riglab.com  /  admin123   -> change it in "My profile".

Roles
  Main Admin (Owner) : everything; the only one who can manage staff and store settings
  Co-Admin           : manager, gets only the permission switches the Owner turns on
  Host               : employee, gets only the permission switches the Owner turns on
Every request is checked on the server (admin/lib/permissions.php), not only by hiding buttons.

Folder map
  admin/api.php            one entry point: admin/api.php?action=module.task
  admin/modules/*.php      one file per section (products, orders, staff, ...)
  admin/lib/*.php          permissions, helpers, report maths
  admin/js/core.js, ui.js  shared helpers (API calls, tables, modals, charts)
  admin/js/pages/*.js      one file per dashboard page
  admin/css/admin.css      the dashboard design (light + dark)
  js/live.js               the shop reads the dashboard data (prices, sale, badges,
                           categories, announcement bar, sections, footer, coupons)
  uploads/                 pictures uploaded from the dashboard (created automatically)
