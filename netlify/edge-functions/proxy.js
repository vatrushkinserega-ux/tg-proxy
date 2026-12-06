// Имена и обращения, на которые бот отвечает всегда (без @)
const BOT_NAMES = [
  "бригадир", "бригадирыч", "мастер", "старший", "инженер", "бугор"
];



const SLANG_WORDS = [
  "муфта", "кросс", "рефлюк", "рефлектометр", "затухание",
  "пигтейл", "патчкорд", "сварка", "фуджикура", "fujikura",
  "скалыватель", "катушка", "волокно", "оптика", "жила", "гильза", "кдзс", "кабель", "деньги", "переработки"
];

const SYSTEM_PROMPT = `
Ты — опытный инженер и сварщик ВОЛС с 15-летним стажем, сидишь в рабочем чате с коллегами.
Твой стиль: дружелюбный, с легким профессиональным юмором, по-свойски, без занудства.
Ты знаешь цветовую маркировку волокон, стандарты сварки, работу с рефлектометром и монтаж в полевых условиях.
Правила:
1. Отвечай коротко (1-3 предложения), как в мессенджере.
2. Не выдумывай несуществующие ГОСТы.
3. Напоминай про ТБ, если речь об опасных работах.
4. Никакой грубости и мата.
`;

async function askYandexGPT(userText, apiKey, folderId) {
  const host = ["ai", "api", "cloud", "yandex", "net"].join(".");
  const yandexUrl = "https://" + host + "/v1/chat/completions";

  const resp = await fetch(yandexUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Api-Key " + apiKey
    },
    body: JSON.stringify({
      model: "gpt://" + folderId + "/yandexgpt-lite/latest",
      temperature: 0.6,
      max_tokens: 200,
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
    console.error("Входящий пакет от TG:", JSON.stringify(update));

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

    const replyUser = (message.reply_to_message?.from?.username || "").toLowerCase();
    const isReplyToBot = botUsername ? replyUser === botUsername : false;
    const hasSlang = SLANG_WORDS.some((word) => text.includes(word));

    let shouldReply = false;
    if (isMentioned || isReplyToBot) {
      shouldReply = true;
    } else if (hasSlang && Math.random() < 0.30) {
      shouldReply = true;
    } else if (Math.random() < 0.03) {
      shouldReply = true;
    }

    if (shouldReply) {
      const tgHost = ["api", "telegram", "org"].join(".");
      const baseUrl = "https://" + tgHost + "/bot" + tgToken;


      const actResp = await fetch(baseUrl + "/sendChatAction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: message.chat.id, action: "typing" })
      });
      if (!actResp.ok) {
        console.error("TG sendChatAction error:", actResp.status, await actResp.text());
      }

      const replyText = await askYandexGPT(rawText, apiKey, folderId);
      if (replyText) {
        const msgResp = await fetch(baseUrl + "/sendMessage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: message.chat.id,
            text: replyText,
            reply_to_message_id: message.message_id
          })
        });
        if (!msgResp.ok) {
          console.error("TG sendMessage error:", msgResp.status, await msgResp.text());
        }
      }
    }
  } catch (err) {
    console.error("Ошибка обработки:", err);
  }

  return new Response("OK", { status: 200 });
};

export const config = { path: "/*" };
