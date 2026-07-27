process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import http from 'http';

function checkUrl(urlStr) {
  return new Promise((resolve) => {
    http.get(urlStr, (res) => {
      console.log(`URL ${urlStr} -> Status: ${res.statusCode}`);
      resolve(res.statusCode);
    }).on('error', (err) => {
      console.log(`URL ${urlStr} -> Error: ${err.message}`);
      resolve(null);
    });
  });
}

async function main() {
  await checkUrl('http://127.0.0.1:5173/');
  await checkUrl('http://127.0.0.1:5173/login');
  await checkUrl('http://127.0.0.1:5173/delivery/dashboard/sheet');
}

main().catch(console.error);
