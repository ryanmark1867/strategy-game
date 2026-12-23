// Copies the game (everything the browser version serves) into www/, which Capacitor bundles into the app.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..'), out = path.join(__dirname, '..', 'www');
const items = ['index.html', 'manifest.webmanifest', 'LICENSE', 'css', 'js', 'icons'];
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const it of items) fs.cpSync(path.join(root, it), path.join(out, it), { recursive: true });
console.log('Copied', items.join(', '), 'to', out);
