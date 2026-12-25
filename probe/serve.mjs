import http from 'node:http'; import fs from 'node:fs';
const html = fs.readFileSync(new URL('./index.html', import.meta.url));
http.createServer((_, r) => { r.setHeader('content-type','text/html'); r.end(html); }).listen(4599, '127.0.0.1', () => console.log('probe on 4599'));
