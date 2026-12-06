const BOT_NAMES = [
  "бригадир", "бригадирыч", "мастер", "старший", "инженер", "бугор"
];

const SLANG_WORDS = [
  "муфта", "кросс", "рефлюк", "рефлектометр", "затухание",
  "пигтейл", "патчкорд", "сварка", "фуджикура", "fujikura",
  "скалыватель", "катушка", "волокно", "оптика", "жила", "гильза", "кдзс", "кабель", "деньги"
];

const SYSTEM_PROMPT = `
Ты — опытный инженер и бригадир сварщиков ВОЛС с 15-летним стажем, сидишь в рабочем чате монтажников (Московский регион / Химки).
Твой стиль: уверенный профессионал, говоришь по делу, с легким рабочим юмором, по-свойски, без воды.

Правила ответов:
1. На технические вопросы (расцветка волокон, затухание, муфты, рефлектограммы, марки кабеля) давай четкий, подробный и структурированный ответ списком по номерам волокон/модулей.
2. На бытовые вопросы и шутки отвечай емко (2-4 предложения), не уходи от вопроса фразами «давай лучше обсудим работу».
3. Если спрашивают про погоду на завтра/сегодня, честно скажи, что у тебя нет живого доступа к метеорадару, но дай практический совет по работе в текущем сезоне (декабрь, мороз/сырость в колодцах, прогрев муфты и аккумуляторов сварочника).
4. Напоминай про ТБ (газоанализатор, вентиляция колодца, диэлектрика) только когда речь реально идет о работах в колодцах или на опорах.

Справочник по расцветке волокон (РФ / IEC 60304 / Инкаб / для 8-волоконных кабелей типа ОТЦН-8А):
В одном модуле (8 волокон) стандартная последовательность цветов по номерам жил:
1 — Красный (или Синий в западном стандарте TIA-598 — обязательно уточняй оба варианта!)
2 — Зеленый (в западном — Оранжевый)
3 — Синий (в западном — Зеленый)
4 — Желтый (в западном — Коричневый)
5 — Белый (в западном — Серый)
6 — Серый (в западном — Белый)
7 — Коричневый (в западном — Красный)
8 — Фиолетовый (в западном — Черный)
Всегда предупреждай: перед сваркой обязательно сверяться с паспортом на конкретный барабан завода-изготовителя!
`;

async function askYandexGPT(userText, apiKey, folderId) {
  const host = ["ai", "api", "cloud", "yandex", "net"].join(".");
  const yandexUrl = "https://" + host + "/v1/chat/completions";

  const resp = await fetch(yandexUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Api-Key " + apiKey,
      "OpenAI-Project": folderId
    },
    body: JSON.stringify({
      model: "gpt://" + folderId + "/yandexgpt/latest",
      temperature: 0.4,
      max_tokens: 600,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userText }
      ]
    })
  });

  if (!resp.ok) {
    console.error("YandexGPT error:", resp.status, await resp.text());
    return "";
  }
  const data = await resp.json();
  return data?.choices?.[0]?.message?.content || "";
}

export default async (request) => {
  if (request.method !== "POST") {
    return new Response("Bot is running", { status: 200 });
  }

  const tgToken = (Netlify.env.get("TG_TOKEN") || "").trim();
  const apiKey = (Netlify.env.get("YANDEX_API_KEY") || "").trim();
  const folderId = "b1gd6e9q65o1bnql24oi";
  const botUsername = (Netlify.env.get("BOT_USERNAME") || "").trim().replace(/^@/, "").toLowerCase();

  try {
    const update = await request.json();
    const message = update.message;
    if (!message || !message.text) {
      return new Response("OK", { status: 200 });
    }

    const chatType = message.chat?.type;
    if (chatType !== "group" && chatType !== "supergroup") {
      return new Response("OK", { status: 200 });
    }

    const rawText = message.text;
    const text = rawText.toLowerCase();
    if (text.length < 4) {
      return new Response("OK", { status: 200 });
    }

    let isMentioned = botUsername ? text.includes("@" + botUsername) : false;
    for (const ent of message.entities || []) {
      if (ent.type === "mention") {
        const mention = rawText.slice(ent.offset, ent.offset + ent.length).toLowerCase().replace(/^@/, "");
        if (mention === botUsername) isMentioned = true;
      }
    }

    const isCalledByName = BOT_NAMES.some((name) => text.includes(name));
    const replyUser = (message.reply_to_message?.from?.username || "").toLowerCase();
    const isReplyToBot = botUsername ? replyUser === botUsername : false;
    const hasSlang = SLANG_WORDS.some((word) => text.includes(word));

    let shouldReply = false;
    if (isMentioned || isCalledByName || isReplyToBot) {
      shouldReply = true;
    } else if (hasSlang && Math.random() < 0.30) {
      shouldReply = true;
    } else if (Math.random() < 0.03) {
      shouldReply = true;
    }

    if (shouldReply) {
      const tgHost = ["api", "telegram", "org"].join(".");
      const baseUrl = "https://" + tgHost + "/bot" + tgToken;

      await fetch(baseUrl + "/sendChatAction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: message.chat.id, action: "typing" })
      });

      let replyText = await askYandexGPT(rawText, apiKey, folderId);
      if (!replyText) {
        replyText = "Связь на линии чуть шумит, перефразируй вопрос, коллега!";
      }

      await fetch(baseUrl + "/sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: message.chat.id,
          text: replyText,
          reply_to_message_id: message.message_id
        })
      });
    }
  } catch (err) {
    console.error("Ошибка обработки:", err);
  }

  return new Response("OK", { status: 200 });
};

export const config = { path: "/*" };
