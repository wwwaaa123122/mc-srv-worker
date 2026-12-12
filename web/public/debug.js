// Debug 面板逻辑（外置：CSP 的 script-src 不含 'unsafe-inline'）
(function () {
  var logBox = document.getElementById('log');

  document.getElementById('run').addEventListener('click', async function () {
    var address = document.getElementById('address').value;
    var prefix = document.getElementById('prefix').value;

    logBox.textContent = '请求中…';
    try {
      var res = await fetch('/api/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: address, prefix: prefix }),
      });
      var text = await res.text();
      var pretty;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch (e) {
        pretty = text;
      }
      logBox.textContent = 'HTTP ' + res.status + '\n\n' + pretty;
    } catch (err) {
      logBox.textContent = '请求失败：\n' + (err && err.stack ? err.stack : String(err));
    }
  });
})();
