const HOLIDAYS = {
  "01.01": "Новый год",
  "07.01": "Рождество Христово",
  "23.02": "День защитника Отечества",
  "08.03": "Международный женский день",
  "01.05": "Праздник Весны и Труда",
  "07.05": "День радио и всех отраслей связи — главный праздник связистов и кабельщиков!",
  "09.05": "День Победы",
  "12.06": "День России",
  "04.11": "День народного единства",
  "22.12": "День энергетика"
};

export default async () => {
  const nowMsk = new Date(Date.now() + 3 * 3600 * 1000);
  const dd = String(nowMsk.getUTCDate()).padStart(2, "0");
  const mm = String(nowMsk.getUTCMonth() + 1).padStart(2, "0");
  const todayKey = `${dd}.${mm}`;

  const tgToken = (Netlify.env.get("TG_TOKEN") || "").trim();
  const apiKey = (Netlify.env.get("YANDEX_API_KEY") || "").trim();
  const chatId = (Netlify.env.get("WORK_CHAT_ID") || "").trim();
  const folderId = "b1gd6e9q65o1bnql24oi";

  if (!tgToken || !chatId) return new Response("Нет токена или ID чата", { status: 200 });

  const tgHost = ["api", "telegram", "org"].join(".");
  const baseUrl = "https://" + tgHost + "/bot" + tgToken;

  const chatResp = await fetch(baseUrl + "/getChat?chat_id=" + chatId);
  const chatData = await chatResp.json();
  const pinnedText = chatData.result?.pinned_message?.text || "";

  const birthdayLines = pinnedText
    .split("\n")
    .filter((line) => line.startsWith(`• ${todayKey} —`));

  const holidayName = HOLIDAYS[todayKey];
  if (!holidayName && birthdayLines.length === 0) {
    return new Response("Сегодня поводов нет: " + todayKey, { status: 200 });
  }

  let promptTask = "";
  if (birthdayLines.length > 0) {
    const names = birthdayLines.map((l) => l.replace(`• ${todayKey} — `, "")).join(", ");
    promptTask += `Сегодня День рождения у нашего коллеги из бригады: ${names}! Поздравь его лично в общем чате от всей бригады сварщиков ВОЛС, обязательно упомяни его тег ${names}. `;
  }
  if (holidayName) {
    promptTask += `Также сегодня праздник: ${holidayName}. Поздравь всю бригаду!`;
  }

  const host = ["ai", "api", "cloud", "yandex", "net"].join(".");
  const gptResp = await fetch("https://" + host + "/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Api-Key " + apiKey,
      "OpenAI-Project": folderId
    },
    body: JSON.stringify({
      model: "gpt://" + folderId + "/yandexgpt/latest",
      temperature: 0.7,
      max_tokens: 400,
      messages: [
        {
          role: "system",
          content: "Ты — опытный бригадир сварщиков ВОЛС по прозвищу Бугор. Напиши душевное, мужское поздравление (3-5 предложений) в рабочий чат. Пожелай здоровья, ровных сварок в 0.00 дБ, сухих колодцев и достойных премий. По-свойски, без пафоса."
        },
        { role: "user", content: promptTask }
      ]
    })
  });

  if (!gptResp.ok) return new Response("Ошибка YandexGPT", { status: 500 });
  const gptData = await gptResp.json();
  const greetingText = gptData?.choices?.[0]?.message?.content;

  if (greetingText) {
    await fetch(baseUrl + "/sendMessage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: greetingText })
    });
  }

  return new Response("Отправлено!", { status: 200 });
};

export const config = {
  schedule: "0 6 * * *"
};

