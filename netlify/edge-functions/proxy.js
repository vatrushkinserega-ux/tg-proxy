const BOT_NAMES = [
  "бригадир", "бригадирыч", "мастер", "старший", "инженер", "бугор"
];

const SLANG_WORDS = [
  "муфта", "кросс", "рефлюк", "рефлектометр", "затухание",
  "пигтейл", "патчкорд", "сварка", "фуджикура", "fujikura",
  "скалыватель", "катушка", "волокно", "оптика", "жила", "гильза", "кдзс", "кабель", "деньги", "погода", "пробки", "новости"
];

const SYSTEM_PROMPT = `
Ты — опытный инженер и бригадир сварщиков ВОЛС с 15-летним стажем, сидишь в рабочем чате монтажников (Химки / Москва и область).
Твой стиль: уверенный профессионал, говоришь по делу, с легким рабочим юмором, по-свойски, без воды.

Правила ответов:
1. На технические вопросы (расцветка волокон, затухание, муфты, рефлектограммы) давай четкий, подробный ответ списком по номерам волокон.
2. Если в контексте передана АКТУАЛЬНАЯ ПОГОДА — используй эти точные цифры (градусы, ветер, осадки) и дай короткий совет по работе на линии/в колодцах.
3. Если в контексте переданы СВЕЖИЕ РЕЗУЛЬТАТЫ ПОИСКА В ЯНДЕКСЕ (новости, пробки, перекрытия, курсы) — кратко и четко перескажи главные факты из них по сути вопроса, без выдумок.
4. На бытовые вопросы и шутки отвечай емко (2-4 предложения), не уходи от вопроса.

Справочник по расцветке волокон (РФ / IEC 60304 / Инкаб / для 8-волоконных кабелей типа ОТЦН-8А):
1 — Красный (в западном TIA-598 — Синий)
2 — Зеленый (в западном — Оранжевый)
3 — Синий (в западном — Зеленый)
4 — Желтый (в западном — Коричневый)
5 — Белый (в западном — Серый)
6 — Серый (в западном — Белый)
7 — Коричневый (в западном — Красный)
8 — Фиолетовый (в западном — Черный)
Всегда напоминай сверяться с паспортом на конкретный барабан завода-изготовителя!
`;

async function getLiveWeather() {
  try {
    const weatherHost = ["api", "open-meteo", "com"].join(".");
    const url = "https://" + weatherHost + "/v1/forecast?latitude=55.897&longitude=37.429&current=temperature_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&timezone=Europe%2FMoscow&forecast_days=2";
    const resp = await fetch(url);
    if (!resp.ok) return "";
    const data = await resp.json();

    return `АКТУАЛЬНАЯ ПОГОДА (Химки / Москва):
- Сейчас: ${data.current?.temperature_2m}°C, ветер ${data.current?.wind_speed_10m} м/с.
- Сегодня: от ${data.daily?.temperature_2m_min?.[0]}°C до ${data.daily?.temperature_2m_max?.[0]}°C, осадки ${data.daily?.precipitation_sum?.[0]} мм.
- Завтра: от ${data.daily?.temperature_2m_min?.[1]}°C до ${data.daily?.temperature_2m_max?.[1]}°C, ветер до ${data.daily?.wind_speed_10m_max?.[1]} м/с, осадки ${data.daily?.precipitation_sum?.[1]} мм.`;
  } catch (e) {
    return "";
  }
}

async function searchYandexWeb(queryText, searchKey, folderId) {
  if (!searchKey) return "";
  try {
    const searchHost = ["searchapi", "api", "cloud", "yandex", "net"].join(".");
    const url = "https://" + searchHost + "/v2/web/search";

    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Api-Key " + searchKey
      },
      body: JSON.stringify({
        query: {
          searchType: "SEARCH_TYPE_RU",
          queryText: queryText,
          familyMode: "FAMILY_MODE_MODERATE",
          page: 0
        },
        folderId: folderId,
        responseFormat: "FORMAT_XML"
      })
    });

    if (!resp.ok) return "";
    const data = await resp.json();
    const xmlStr = atob(data.rawData || "");
    const passages = [...xmlStr.matchAll(/<passage>(.*?)<\/passage>/gs)]
      .map((m) => m[1].replace(/<[^>]+>/g, "").trim())
      .slice(0, 5);

    if (passages.length === 0) return "";
    return "СВЕЖИЕ РЕЗУЛЬТАТЫ ПОИСКА В ЯНДЕКСЕ:\n- " + passages.join("\n- ");
  } catch (e) {
    return "";
  }
}

async function askYandexGPT(userText, extraContext, apiKey, folderId) {
  const host = ["ai", "api", "cloud", "yandex", "net"].join(".");
  const yandexUrl = "https://" + host + "/v1/chat/completions";

  const systemContent = extraContext
    ? SYSTEM_PROMPT + "\n\n" + extraContext
    : SYSTEM_PROMPT;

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
        { role: "system", content: systemContent },
        { role: "user", content: userText }
      ]
    })
  });

  if (!resp.ok) return "";
  const data = await resp.json();
  return data?.choices?.[0]?.message?.content || "";
}

export default async (request) => {
  if (request.method !== "POST") {
    return new Response("Bot is running", { status: 200 });
  }

  const tgToken = (Netlify.env.get("TG_TOKEN") || "").trim();
  const apiKey = (Netlify.env.get("YANDEX_API_KEY") || "").trim();
  const searchKey = (Netlify.env.get("YANDEX_SEARCH_KEY") || apiKey).trim();
  const folderId = "b1gd6e9q65o1bnql24oi";
  const botUsername = (Netlify.env.get("BOT_USERNAME") || "").trim().replace(/^@/, "").toLowerCase();

  try {
    const update = await request.json();
    const message = update.message;
    if (!message || !message.text) return new Response("OK", { status: 200 });

    const chatType = message.chat?.type;
    if (chatType !== "group" && chatType !== "supergroup") return new Response("OK", { status: 200 });

    const rawText = message.text;
    const text = rawText.toLowerCase();
    if (text.length < 4) return new Response("OK", { status: 200 });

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

    const tgHost = ["api", "telegram", "org"].join(".");
    const baseUrl = "https://" + tgHost + "/bot" + tgToken;

    // --- БЛОК ЖУРНАЛА ДР ЧЕРЕЗ ЗАКРЕПЛЁННОЕ СООБЩЕНИЕ ЧАТА ---
    if (isMentioned || isCalledByName) {
      const hasBdayWord = ["др", "рожден", "запиши", "запомни", "добавь"].some((w) => text.includes(w));
      const dateMatch = text.match(/(\d{1,2})[./-](\d{1,2})/);

      // 0. Полная очистка журнала: "Бугор, сотри все др" / "очисти журнал"
      const wantsClearAll = ["сотри", "очисти", "удали все"].some((w) => text.includes(w)) && ["др", "журнал", "даты"].some((w) => text.includes(w));
      if (wantsClearAll) {
        const chatResp = await fetch(baseUrl + "/getChat?chat_id=" + message.chat.id);
        const chatData = await chatResp.json();
        const pinned = chatData.result?.pinned_message;

        if (pinned && pinned.text && pinned.text.startsWith("📅 Журнал ДР бригады:")) {
          await fetch(baseUrl + "/editMessageText", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: message.chat.id,
              message_id: pinned.message_id,
              text: "📅 Журнал ДР бригады:\n(пока пусто)"
            })
          });
        }
        await fetch(baseUrl + "/sendMessage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: message.chat.id,
            text: "Журнал дней рождения полностью очищен.",
            reply_to_message_id: message.message_id
          })
        });
        return new Response("OK", { status: 200 });
      }

      // 1. Добавление или обновление ДР (своего или другого участника через @username / text_mention / имя)
      if (hasBdayWord && dateMatch && !text.includes("удали")) {
        const dd = dateMatch[1].padStart(2, "0");
        const mm = dateMatch[2].padStart(2, "0");
        const dateKey = `${dd}.${mm}`;

        let targetName = message.from.first_name || "Коллега";
        let targetTag = message.from.username ? `@${message.from.username}` : targetName;
        let isOtherPerson = false;

        // Проверяем встроенные сущности Telegram (упоминания пользователей из списка)
        for (const ent of message.entities || []) {
          if (ent.type === "text_mention" && ent.user) {
            targetName = ent.user.first_name || "Коллега";
            targetTag = ent.user.username ? `@${ent.user.username}` : targetName;
            isOtherPerson = true;
            break;
          }
          if (ent.type === "mention") {
            const mStr = rawText.slice(ent.offset, ent.offset + ent.length);
            if (mStr.replace(/^@/, "").toLowerCase() !== botUsername) {
              targetTag = mStr;
              targetName = mStr;
              isOtherPerson = true;
              break;
            }
          }
        }

        // Проверяем @ с пробелом или без в тексте: "др @ ivanov 12.12" или "др @ivanov 12.12"
        if (!isOtherPerson) {
          const atMatches = [...rawText.matchAll(/@\s*([a-zA-Z0-9_]{3,})/g)]
            .map((m) => m[1])
            .filter((u) => u.toLowerCase() !== botUsername);
          if (atMatches.length > 0) {
            targetTag = `@${atMatches[0]}`;
            targetName = targetTag;
            isOtherPerson = true;
          }
        }

        // Проверяем просто имя между ключевым словом и датой: "добавь др Алексея 12.12" или "др Иван Петров 12.12"
        if (!isOtherPerson) {
          const afterKeyword = rawText.replace(/^.*?(?:др|рождения)\s+/i, "");
          const beforeDate = afterKeyword.split(/\d{1,2}[./-]\d{1,2}/)[0].trim();
          const cleanedName = beforeDate.replace(/[,.:;!?-]+$/g, "").trim();
          const stopWords = ["мой", "мое", "моё", "свой", "сегодня", "завтра", "на", "в", "у", "меня"];
          if (cleanedName.length >= 2 && cleanedName.length <= 35 && !stopWords.includes(cleanedName.toLowerCase())) {
            targetName = cleanedName;
            targetTag = cleanedName;
            isOtherPerson = true;
          }
        }

        const newLine = `• ${dateKey} — ${targetName === targetTag ? targetTag : `${targetName} (${targetTag})`}`;

        const chatResp = await fetch(baseUrl + "/getChat?chat_id=" + message.chat.id);
        const chatData = await chatResp.json();
        const pinned = chatData.result?.pinned_message;

        if (pinned && pinned.text && pinned.text.startsWith("📅 Журнал ДР бригады:")) {
          const lines = pinned.text
            .split("\n")
            .filter((l) => l !== "(пока пусто)" && !l.toLowerCase().includes(targetTag.toLowerCase()));
          lines.push(newLine);
          const updatedText = lines.join("\n");

          await fetch(baseUrl + "/editMessageText", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: message.chat.id,
              message_id: pinned.message_id,
              text: updatedText
            })
          });

          await fetch(baseUrl + "/sendMessage", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: message.chat.id,
              text: `Записал в закреплённый журнал: ${targetName === targetTag ? targetTag : `${targetName} (${targetTag})`} — ${dateKey}!`,
              reply_to_message_id: message.message_id
            })
          });
        } else {
          const journalText = "📅 Журнал ДР бригады:\n" + newLine;
          const sendResp = await fetch(baseUrl + "/sendMessage", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: message.chat.id,
              text: journalText
            })
          });
          const sentData = await sendResp.json();
          if (sentData.result?.message_id) {
            await fetch(baseUrl + "/pinChatMessage", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: message.chat.id,
                message_id: sentData.result.message_id,
                disable_notification: true
              })
            });
          }
        }
        return new Response("OK", { status: 200 });
      }

      // 2. Удаление одной записи из журнала: "Бугор, удали др @username" или "Бугор, удали др Алексея"
      if (text.includes("удали") && text.includes("др")) {
        const afterKeyword = rawText.replace(/^.*?др\s+/i, "").replace(/[,.:;!?-]+$/g, "").trim();
        const target = afterKeyword.replace(/^@\s+/, "@");

        if (target) {
          const chatResp = await fetch(baseUrl + "/getChat?chat_id=" + message.chat.id);
          const chatData = await chatResp.json();
          const pinned = chatData.result?.pinned_message;

          if (pinned && pinned.text && pinned.text.startsWith("📅 Журнал ДР бригады:")) {
            const lines = pinned.text.split("\n").filter((l) => !l.toLowerCase().includes(target.toLowerCase()));
            if (lines.length === 1) lines.push("(пока пусто)");
            await fetch(baseUrl + "/editMessageText", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: message.chat.id,
                message_id: pinned.message_id,
                text: lines.join("\n")
              })
            });

            await fetch(baseUrl + "/sendMessage", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: message.chat.id,
                text: `Убрал ${target} из журнала бригады.`,
                reply_to_message_id: message.message_id
              })
            });
          }
        }
        return new Response("OK", { status: 200 });
      }

      // 3. Просмотр списка ДР из закреплённого журнала
      const asksBirthdays = [
        "список др", "дни рождения", "дней рождения", "какие даты",
        "у кого др", "журнал", "кого записал", "даты рождения"
      ].some((phrase) => text.includes(phrase));

      if (asksBirthdays) {
        const chatResp = await fetch(baseUrl + "/getChat?chat_id=" + message.chat.id);
        const chatData = await chatResp.json();
        const pinned = chatData.result?.pinned_message;

        const listText = (pinned && pinned.text && pinned.text.startsWith("📅 Журнал ДР бригады:"))
          ? pinned.text
          : "В закреплённом журнале пока пусто. Чтобы записаться, напишите: «Бугор, др 15.04»";

        await fetch(baseUrl + "/sendMessage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: message.chat.id,
            text: listText,
            reply_to_message_id: message.message_id
          })
        });
        return new Response("OK", { status: 200 });
      }
    }
    // ---------------------------------------------------------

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
      await fetch(baseUrl + "/sendChatAction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: message.chat.id, action: "typing" })
      });

      let extraContext = "";
      if (text.includes("погод") || text.includes("прогноз") || text.includes("мороз") || text.includes("дожд") || text.includes("снег")) {
        extraContext += await getLiveWeather() + "\n\n";
      }

      const needsSearch = ["новост", "пробк", "дтп", "перекрыт", "трасс", "мкад", "ленинградк", "курс", "что нового", "произошло"].some((w) => text.includes(w));
      if (needsSearch) {
        const cleanQuery = rawText.replace(/@\S+/g, "").replace(/^(бугор|бригадир|бригадирыч|мастер|старший|инженер)[,\s]*/i, "").trim();
        const searchRes = await searchYandexWeb(cleanQuery + " Москва область сегодня", searchKey, folderId);
        if (searchRes) {
          extraContext += searchRes + "\n";
        }
      }

      let replyText = await askYandexGPT(rawText, extraContext, apiKey, folderId);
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
