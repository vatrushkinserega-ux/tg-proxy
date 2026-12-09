exports.handler = async function (event) {
  const q = event.queryStringParameters || {};
  const host = ['api', 'telegram', 'org'].join('.');
  const base = 'https:' + '//' + host + '/bot' + q.t;

  const allowed = ['5154989475', '5066696544'];

  const keyboard = {
    keyboard: [
      [{ text: '📊 Статус ТВ' }, { text: '⛔ Заблокировать' }],
      [{ text: '➕ 15 мин' }, { text: '➕ 30 мин' }, { text: '➕ 50 мин' }]
    ],
    resize_keyboard: true,
    is_persistent: true
  };

  if (q.mode === 'cmd') {
    const res = await fetch(base + '/getUpdates?offset=-1&limit=1');
    const data = await res.json();
    if (!data.ok || !data.result || data.result.length === 0) {
      return { statusCode: 200, body: 'NONE' };
    }
    const upd = data.result[0];
    const msg = upd.message || upd.edited_message || {};
    const text = (msg.text || '').split('@')[0].trim().toLowerCase();
    const fromId = String(msg.from ? msg.from.id : (msg.chat ? msg.chat.id : ''));

    await fetch(base + '/getUpdates?offset=' + (upd.update_id + 1) + '&limit=1');
    if (!allowed.includes(fromId)) {
      return { statusCode: 200, body: 'NONE' };
    }

    if (text === '/status' || text === '/start' || text.includes('статус')) return { statusCode: 200, body: 'STATUS:' + fromId };
    if (text === '/add15' || text === '➕ 15 мин') return { statusCode: 200, body: 'ADD15:' + fromId };
    if (text === '/add30' || text === '➕ 30 мин') return { statusCode: 200, body: 'ADD30:' + fromId };
    if (text === '/add50' || text === '➕ 50 мин') return { statusCode: 200, body: 'ADD50:' + fromId };
    if (text === '/block' || text.includes('заблокировать')) return { statusCode: 200, body: 'BLOCK:' + fromId };
    return { statusCode: 200, body: 'NONE' };
  }

  let msgText = q.text || 'OK';
  const r = q.r;
  const m = q.m || '0';
  const u = Number(q.u || '0');
  const st = q.st === 'BLOCKED' ? '⛔ Заблокирован' : '✅ Разрешен';
  const usedStr = u >= 60 ? `${Math.floor(u / 60)} ч ${u % 60} мин.` : `${u} мин.`;

  if (r === 'STATUS') msgText = `📺 Телевизор (192.168.88.93)\nСтатус: ${st}\nОстаток на сегодня: ${m} мин.\nПотрачено за день: ${usedStr}`;
  if (r === 'ADD15') msgText = `✅ Добавлено 15 мин.\nНовый остаток: ${m} мин. (интернет включен)`;
  if (r === 'ADD30') msgText = `✅ Добавлено 30 мин.\nНовый остаток: ${m} мин. (интернет включен)`;
  if (r === 'ADD50') msgText = `✅ Выдано 50 мин.\nНовый остаток: ${m} мин. (интернет включен)`;
  if (r === 'BLOCK') msgText = `⛔ Интернет для телевизора заблокирован вручную.`;

  const resp = await fetch(base + '/sendMessage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: Number(q.c),
      text: msgText,
      reply_markup: keyboard
    })
  });
  const body = await resp.text();
  return { statusCode: resp.status, body };
};
