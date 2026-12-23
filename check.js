const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1000, height: 1200 });
  await p.goto('file:///workspace/plan/plan.html', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 800));
  const res = await p.evaluate(() => Array.from(document.querySelectorAll('.page')).map((el, i) => {
    const body = el.querySelector('.body');
    const last = body ? body.lastElementChild : null;
    return {
      page: i + 1,
      overflow: el.scrollHeight - el.clientHeight,
      bodyH: body ? Math.round(body.getBoundingClientRect().height) : 0,
      lastBottom: last ? Math.round(last.getBoundingClientRect().bottom - el.getBoundingClientRect().top) : 0,
      limit: Math.round(el.getBoundingClientRect().height)
    };
  }));
  console.table(res);
  await b.close();
})();
