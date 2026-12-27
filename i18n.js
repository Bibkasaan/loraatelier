// Языки сайта: русский (исходный), английский, иврит.
// Ключ перевода = русский текст. Если перевода нет, показывается русский.
// Выбор хранится в этом браузере; смена языка перезагружает страницу.
(function () {
  // [русский, английский, иврит]
  const UI = [
    // шапка, меню, оформление
    ["LoRA Atelier — таблица заявок", "LoRA Atelier — request board", "LoRA Atelier — לוח הבקשות"],
    ["Язык", "Language", "שפה"],
    ["Оформление", "Appearance", "עיצוב"],
    ["Ателье (Lite)", "Atelier (Lite)", "אטלייה (Lite)"],
    ["Ателье", "Atelier", "אטלייה"],
    ["Праздник", "Holiday", "חג"],
    ["Новогоднее", "New Year", "שנה חדשה"],
    ["Базовое", "Basic", "רגיל"],
    // первый визит: выбор оформления
    ["Какое оформление выбрать?", "Which look would you like?", "איזה עיצוב לבחור?"],
    ["Содержание сайта одинаковое. Разница в эффектах и скорости.", "The content is the same. The difference is in effects and speed.", "התוכן זהה. ההבדל הוא באפקטים ובמהירות."],
    ["Превью: Ателье", "Preview: Atelier", "תצוגה מקדימה: אטלייה"],
    ["Превью: Ателье (Lite)", "Preview: Atelier (Lite)", "תצוגה מקדימה: אטלייה (Lite)"],
    ["Все анимации и мягкие тени, бумага лежит чуть наклонно", "All animations and soft shadows, paper slightly tilted", "כל האנימציות וצללים רכים, הנייר מונח מעט באלכסון"],
    ["Новости на главной листаются сами", "News on the home page turns by itself", "החדשות בעמוד הבית מתחלפות מעצמן"],
    ["Картинки в полном размере", "Full-size images", "תמונות בגודל מלא"],
    ["Для компьютера или быстрого телефона", "For a computer or a fast phone", "למחשב או לטלפון מהיר"],
    ["Выбрать Ателье", "Choose Atelier", "לבחור באטלייה"],
    ["Почти без анимаций, тени проще, бумага лежит ровно", "Almost no animations, simpler shadows, paper lies straight", "כמעט בלי אנימציות, צללים פשוטים, הנייר מונח ישר"],
    ["Новости листаешь вручную", "You turn the news yourself", "החדשות מתחלפות רק בלחיצה"],
    ["Картинки легче: главная загружает примерно в 3 раза меньше данных", "Lighter images: the home page loads about 3 times less data", "תמונות קלות יותר: עמוד הבית טוען בערך פי 3 פחות נתונים"],
    ["Для слабого устройства или медленного интернета", "For a weaker device or slow internet", "למכשיר חלש או לאינטרנט איטי"],
    ["Выбрать Lite", "Choose Lite", "לבחור ב-Lite"],
    ["Передумать можно в любой момент: кнопка ☾ вверху страницы.", "You can change it any time: the ☾ button at the top of the page.", "אפשר לשנות בכל רגע: הכפתור ☾ בראש העמוד."],
    ["Меню", "Menu", "תפריט"],
    ["Главная", "Home", "ראשי"],
    ["Заявки", "Requests", "בקשות"],
    ["Работы ▾", "Works ▾", "עבודות ▾"],
    ["Готовые LoRA", "Ready LoRAs", "LoRA מוכנות"],
    ["Миксы и меши", "Style mixes", "מיקסים של סגנונות"],
    ["Миксы/Меши", "Style mixes", "מיקסים"],
    ["Топ ♥", "Top ♥", "הכי אהובות ♥"],
    ["Топ", "Top", "הכי אהובות"],
    ["Статьи", "Articles", "מאמרים"],
    ["Вопрос-ответ", "Q&A", "שאלות ותשובות"],
    ["Ссылки", "Links", "קישורים"],
    ["ссылки", "links", "קישורים"],
    ["Полезные ссылки", "Useful links", "קישורים שימושיים"],
    ["Таблица", "Board", "לוח"],
    ["Звуки сайта", "Site sounds", "צלילי האתר"],
    ["Звуки включены", "Sounds are on", "הצלילים פועלים"],
    ["Звуки выключены", "Sounds are off", "הצלילים כבויים"],
    ["таблица заявок · что заказано, что шьётся, что готово", "request board · what’s ordered, what’s being sewn, what’s ready", "לוח בקשות · מה הוזמן, מה נתפר, מה מוכן"],
    ["✦ для своих", "✦ insiders only", "✦ למקורבים"],
    ["Автор", "By", "מאת"],
    ["Автор:", "By:", "מאת:"],
    ["Ареку", "Areku", "ארקו"],
    ["Зайти в ТГК ✝", "Telegram channel ✝", "לערוץ הטלגרם ✝"],
    ["Telegram-канал", "Telegram channel", "ערוץ הטלגרם"],

    // главная
    ["Новости", "News", "חדשות"],
    ["карусель", "carousel", "קרוסלה"],
    ["Предыдущая новость", "Previous news item", "החדשה הקודמת"],
    ["Следующая новость", "Next news item", "החדשה הבאה"],
    ["Новость {n}", "News item {n}", "חדשה {n}"],
    ["Что нового", "What’s new", "מה חדש"],
    ["Заказать LoRA", "Order a LoRA", "להזמנת LoRA"],
    ["Что здесь есть", "What you’ll find here", "מה יש כאן"],
    ["Открой ящик шкафа, выбери статус и посмотри, что в очереди, в работе или уже готово.", "Open a cabinet drawer, pick a status and see what’s queued, in progress or already done.", "פותחים מגירה בארון, בוחרים סטטוס ורואים מה ממתין בתור, מה בעבודה ומה כבר מוכן."],
    ["Примеры, теги и триггер-слова, которые копируются одной кнопкой.", "Examples, tags and trigger words you can copy with one click.", "דוגמאות, תגיות ומילות טריגר שמועתקות בלחיצה אחת."],
    ["Мои смеси стилей с картинками-примерами.", "My style blends with sample images.", "שילובי הסגנונות שלי עם תמונות לדוגמה."],
    ["Работы, которые собрали больше всего сердечек.", "The works that collected the most hearts.", "העבודות שאספו הכי הרבה לבבות."],
    ["и", "and", "וגם"],
    ["Разборы, инструкции и полезные материалы.", "Breakdowns, how-tos and useful materials.", "ניתוחים, מדריכים וחומרים שימושיים."],
    ["Можно спросить без регистрации.", "Ask anything, no sign-up needed.", "אפשר לשאול בלי הרשמה."],
    ["Обо мне", "About me", "עליי"],
    ["Что такое LoRA Atelier", "What is LoRA Atelier", "מה זה LoRA Atelier"],
    ["Это мастерская, где LoRA делают на заказ: персонажей, стили и концепты.\n\nLoRA учит нейросеть рисовать то, чего она раньше не знала: нужного персонажа, стиль художника, деталь или приём.\n\n**Как заказать.** Оставь заявку, регистрация не нужна. Сайт выдаст код: сохрани его, по нему можно проверить статус или отменить заявку.\n\nЕсли нужная тебе LoRA уже в очереди, нажми под ней «Мне тоже нужно».",
      "This is a workshop where LoRAs are made to order: characters, styles and concepts.\n\nA LoRA teaches an image model to draw something it didn’t know before: a particular character, an artist’s style, a detail or a technique.\n\n**How to order.** Leave a request, no sign-up needed. The site will give you a code: save it, you can use it to check the status or cancel the request.\n\nIf the LoRA you want is already in the queue, press “I need this too” under it.",
      "זו סדנה שבה יוצרים LoRA לפי הזמנה: דמויות, סגנונות וקונספטים.\n\nLoRA מלמדת מודל תמונות לצייר מה שלא הכיר קודם: דמות מסוימת, סגנון של אמן, פרט או טכניקה.\n\n**איך מזמינים.** משאירים בקשה, בלי הרשמה. האתר ייתן קוד: כדאי לשמור אותו, כי איתו אפשר לבדוק את הסטטוס או לבטל את הבקשה.\n\nאם ה-LoRA הרצויה כבר בתור, אפשר ללחוץ מתחתיה על ״גם אני רוצה״."],
    ["Кто я", "Who I am", "מי אני"],
    ["Я Тоня! Обучаю LoRA, делаю меши/миксы и иногда устраиваю лотереи на персонажей, которые были созданы мной в порыве вдохновения. Спасибо, что заинтересовались моим сайтом, я очень рада этому!",
      "I’m Tonya! I train LoRAs, make style mixes and sometimes hold raffles for characters I created in a burst of inspiration. Thank you for taking an interest in my site, it makes me very happy!",
      "אני טוניה! אני מאמנת LoRA, מכינה מיקסים של סגנונות ולפעמים עורכת הגרלות על דמויות שיצרתי ברגע של השראה. תודה על ההתעניינות באתר שלי, זה משמח אותי מאוד!"],
    ["Что я делаю", "What I do", "מה אני עושה"],
    ["Беру заявки, обучаю, проверяю на разных моделях и выкладываю сюда с примерами и готовыми тегами.\n\nПро новинки пишу в моём тг-канале.",
      "I take requests, train, test on different models and post the results here with examples and ready-to-use tags.\n\nI write about new releases in my Telegram channel.",
      "אני מקבלת בקשות, מאמנת, בודקת על מודלים שונים ומעלה לכאן עם דוגמאות ותגיות מוכנות.\n\nעל חידושים אני כותבת בערוץ הטלגרם שלי."],
    ["Зачем", "Why", "למה"],
    ["Чтобы любимых персонажей и редкие стили можно было использовать в генерациях, даже если большие модели их не знают.",
      "So that beloved characters and rare styles can be used in generations even when the big models don’t know them.",
      "כדי שאפשר יהיה ליצור תמונות עם דמויות אהובות וסגנונות נדירים, גם אם המודלים הגדולים לא מכירים אותם."],
    ["Новая меша", "New mix", "מיקס חדש"],
    ["Новая LoRA", "New LoRA", "LoRA חדשה"],
    ["добавлена новая меша", "new mix added", "נוסף מיקס חדש"],
    ["добавлена новая меша для {models}", "new mix added for {models}", "נוסף מיקס חדש עבור {models}"],
    ["добавлена LoRA", "LoRA added", "נוספה LoRA"],
    ["Пока тихо. Новая LoRA появится здесь.", "Quiet for now. The next LoRA will show up here.", "שקט בינתיים. ה-LoRA הבאה תופיע כאן."],
    ["{title}: открыть пост", "{title}: open post", "{title}: פתיחת הפוסט"],
    ["заявки принимаются без регистрации · сохрани код заявки, он нужен для проверки и отмены", "no sign-up needed for requests · save your request code, you’ll need it to check or cancel", "מגישים בקשות בלי הרשמה · כדאי לשמור את קוד הבקשה, הוא דרוש לבדיקה ולביטול"],

    // заявки
    ["Оставить заявку", "Make a request", "להגשת בקשה"],
    ["Отправить заявку", "Send a request", "שליחת בקשה"],
    ["Добавить заявку", "Add a request", "הוספת בקשה"],
    ["Проверить статус заявки", "Check request status", "בדיקת סטטוס בקשה"],
    ["Отменить предыдущую заявку", "Cancel a previous request", "ביטול בקשה קודמת"],
    ["Отменить заявку", "Cancel request", "ביטול בקשה"],
    ["Шкаф с ящиками и телефоном", "A cabinet with drawers and a telephone", "ארון עם מגירות וטלפון"],
    ["Открыть ящики с заявками", "Open the request drawers", "פתיחת מגירות הבקשות"],
    ["Открыть заявки этого статуса", "Open requests with this status", "פתיחת הבקשות בסטטוס הזה"],
    ["Ярлык выше", "Move the label up", "הזזת התווית למעלה"],
    ["Ярлык ниже", "Move the label down", "הזזת התווית למטה"],
    ["Открой ящики, чтобы увидеть заявки", "Open the drawers to see the requests", "פותחים את המגירות כדי לראות את הבקשות"],
    ["Нажми на полку: ярлык переедет к ней и откроет заявки", "Tap a shelf: the label will slide to it and open the requests", "לוחצים על מדף: התווית תעבור אליו ותפתח את הבקשות"],
    ["← К шкафу", "← Back to the cabinet", "→ חזרה לארון"],
    ["← К ярлыку", "← Back to the shelves", "→ חזרה למדפים"],
    ["Заявлено", "Requested", "הוגשו"],
    ["В процессе", "In progress", "בעבודה"],
    ["Готово", "Done", "מוכן"],
    ["Отменено", "Cancelled", "בוטל"],
    ["Отклонено", "Declined", "נדחה"],
    ["Поиск по названию…", "Search by name…", "חיפוש לפי שם…"],
    ["Все", "All", "הכול"],
    ["Все типы", "All types", "כל הסוגים"],
    ["Персонаж", "Character", "דמות"],
    ["Стиль", "Style", "סגנון"],
    ["Концепт", "Concept", "קונספט"],
    ["Другое", "Other", "אחר"],
    ["скрыто", "hidden", "מוסתר"],
    ["обновлено {date}", "updated {date}", "עודכן ב-{date}"],
    ["Если эта LoRA нужна и тебе, нажми, а не отправляй такую же заявку", "If you need this LoRA too, press here instead of sending the same request", "אם גם לך דרושה ה-LoRA הזו, אפשר ללחוץ כאן במקום לשלוח בקשה זהה"],
    ["✓ Мне тоже нужно", "✓ I need this too", "✓ גם אני רוצה"],
    ["＋ Мне тоже нужно", "＋ I need this too", "＋ גם אני רוצה"],
    ["пока пусто", "empty for now", "ריק בינתיים"],
    ["Не получилось: {why}", "That didn’t work: {why}", "זה לא הצליח: {why}"],
    ["заявка уже закрыта", "the request is already closed", "הבקשה כבר סגורה"],
    ["Не удалось загрузить данные. Обнови страницу.", "Couldn’t load the data. Refresh the page.", "טעינת הנתונים נכשלה. כדאי לרענן את הדף."],

    // форма заявки
    ["Новая заявка", "New request", "בקשה חדשה"],
    ["Тип LoRA", "LoRA type", "סוג ה-LoRA"],
    ["Имя персонажа *", "Character name *", "שם הדמות *"],
    ["например: Linnea", "e.g. Linnea", "לדוגמה: Linnea"],
    ["Источник", "Source", "מקור"],
    ["Источник (игра, аниме и т.п.)", "Source (game, anime, etc.)", "מקור (משחק, אנימה וכדומה)"],
    ["например: Genshin Impact", "e.g. Genshin Impact", "לדוגמה: Genshin Impact"],
    ["Название стиля или имя художника *", "Style name or artist name *", "שם הסגנון או שם האמן *"],
    ["например: акварельный стиль 90-х", "e.g. 90s watercolor style", "לדוגמה: סגנון צבעי מים משנות ה-90"],
    ["Референсы (ссылки на художника, примеры работ)", "References (links to the artist, sample works)", "רפרנסים (קישורים לאמן, דוגמאות לעבודות)"],
    ["ссылки или описание стиля", "links or a description of the style", "קישורים או תיאור של הסגנון"],
    ["Название концепта *", "Concept name *", "שם הקונספט *"],
    ["например: витилиго", "e.g. vitiligo", "לדוגמה: ויטיליגו"],
    ["Описание и референсы", "Description and references", "תיאור ורפרנסים"],
    ["что именно должно получаться, ссылки на примеры", "what exactly it should produce, links to examples", "מה בדיוק אמור לצאת, קישורים לדוגמאות"],
    ["Название *", "Name *", "שם *"],
    ["что нужно?", "what do you need?", "מה דרוש?"],
    ["расскажи подробнее", "tell me more", "אשמח לפרטים נוספים"],
    ["Твой ник в Telegram (необязательно)", "Your Telegram username (optional)", "שם המשתמש שלך בטלגרם (לא חובה)"],
    ["@nick — видно только автору", "@nick — only the author can see it", "@nick — גלוי רק ליוצרת האתר"],
    ["Не заполнять", "Leave this empty", "להשאיר ריק"],
    ["Закрыть", "Close", "סגירה"],
    ["Отправить", "Send", "שליחה"],
    ["🔒 Секретный реквест: увидят только пользователи {who}", "🔒 Secret request: only {who} users will see it", "🔒 בקשה סודית: רק משתמשי {who} יראו אותה"],
    ["🔒 Реквест секретный: его увидят только пользователи {who}.", "🔒 This request is secret: only {who} users will see it.", "🔒 הבקשה סודית: רק משתמשי {who} יראו אותה."],
    ["На этой неделе осталось заявок: {left} из {limit} (лимит обновляется по понедельникам).", "Requests left this week: {left} of {limit} (the limit resets on Mondays).", "בקשות שנותרו השבוע: {left} מתוך {limit} (המכסה מתחדשת בימי שני)."],
    ["Лимит заявок на этой неделе исчерпан. Он сбросится: {when}.", "This week’s request limit has been reached. It resets on {when}.", "מכסת הבקשות לשבוע הזה נוצלה. היא תתחדש ב{when}."],
    ["то же название", "same name", "אותו שם"],
    ["похожее название", "similar name", "שם דומה"],
    ["та же ссылка", "same link", "אותו קישור"],
    ["Похоже, это уже есть:", "Looks like this already exists:", "נראה שזה כבר קיים:"],
    ["Открыть", "Open", "פתיחה"],
    ["«{title}» — {why}, уже готов пост.", "“{title}” — {why}, the post is already up.", "״{title}״ — {why}, כבר יש פוסט מוכן."],
    ["«{title}» — {why}, заявка{status}.", "“{title}” — {why}, request{status}.", "״{title}״ — {why}, בקשה{status}."],
    ["Всё равно отправить: моя заявка другая (например, другой персонаж с тем же именем)", "Send anyway: my request is different (e.g. another character with the same name)", "לשלוח בכל זאת: הבקשה שלי שונה (למשל, דמות אחרת עם אותו שם)"],
    ["Такая заявка или готовый пост уже есть (см. выше). Если твоя заявка другая, отметь «Всё равно отправить».", "This request or a finished post already exists (see above). If yours is different, tick “Send anyway”.", "בקשה כזו או פוסט מוכן כבר קיימים (ראו למעלה). אם הבקשה שונה, יש לסמן ״לשלוח בכל זאת״."],
    ["Заявка принята! Сохрани код:", "Request accepted! Save this code:", "הבקשה התקבלה! כדאי לשמור את הקוד:"],
    ["Он нужен, чтобы проверить статус или отменить заявку.", "You’ll need it to check the status or cancel the request.", "הוא דרוש כדי לבדוק את הסטטוס או לבטל את הבקשה."],
    ["Не удалось отправить заявку", "Couldn’t send the request", "שליחת הבקשה נכשלה"],
    ["Слишком много заявок за последний час. Попробуй позже.", "Too many requests in the last hour. Try again later.", "יותר מדי בקשות בשעה האחרונה. כדאי לנסות מאוחר יותר."],
    ["Статус заявки", "Request status", "סטטוס הבקשה"],
    ["Код заявки", "Request code", "קוד הבקשה"],
    ["Проверить", "Check", "בדיקה"],
    ["Заявка с таким кодом не найдена.", "No request found with this code.", "לא נמצאה בקשה עם הקוד הזה."],
    ["Статус:", "Status:", "סטטוס:"],
    ["Подана: {a} · обновлена: {b}", "Submitted: {a} · updated: {b}", "הוגשה: {a} · עודכנה: {b}"],
    ["Не удалось проверить статус. Попробуй позже.", "Couldn’t check the status. Try again later.", "בדיקת הסטטוס נכשלה. כדאי לנסות מאוחר יותר."],
    ["Отмена заявки", "Cancel a request", "ביטול בקשה"],
    ["Отменить можно только заявку, которую ещё не взяли в работу.", "You can only cancel a request that hasn’t been started yet.", "אפשר לבטל רק בקשה שהעבודה עליה עוד לא התחילה."],
    ["Заявка отменена.", "Request cancelled.", "הבקשה בוטלה."],
    ["Эту заявку уже взяли в работу или выполнили — отменить нельзя. Напиши автору в ТГ.", "This request is already in progress or done, so it can’t be cancelled. Message the author on Telegram.", "הבקשה כבר בעבודה או הושלמה, ולכן אי אפשר לבטל אותה. אפשר לכתוב ליוצרת בטלגרם."],
    ["Не удалось отменить заявку. Попробуй позже.", "Couldn’t cancel the request. Try again later.", "ביטול הבקשה נכשל. כדאי לנסות מאוחר יותר."],

    // телефон
    ["Телефон", "Telephone", "טלפון"],
    ["Звук телефона", "Telephone sound", "צליל הטלפון"],
    ["Пропустить звонок", "Skip the call", "דילוג על הצלצול"],
    ["Кто это?", "Who is this?", "מי זה?"],
    ["Это ты", "It’s you", "זו את"],
    ["Свои", "Insiders", "מקורבים"],
    ["Скажи что-нибудь в трубку", "Say something into the phone", "אפשר לומר משהו לשפופרת"],
    ["Сказать", "Say it", "לומר"],
    ["скрыть", "hide", "הסתרה"],
    ["показать", "show", "הצגה"],
    ["Скрыть буквы", "Hide the letters", "הסתרת האותיות"],
    ["Показать буквы", "Show the letters", "הצגת האותיות"],
    ["Запомнить меня", "Remember me", "לזכור אותי"],
    ["Я тебя узнала. Тебе открыто то, чего не видят остальные.", "I recognise you. You can see what others can’t.", "זיהיתי אותך. פתוח לך מה שאחרים לא רואים."],
    ["Выйти", "Log out", "יציאה"],
    ["Не узнаю тебя.", "I don’t recognise you.", "אני לא מזהה אותך."],
    ["Не узнаю тебя. Войди заново, нажав на логотип.", "I don’t recognise you. Log in again by clicking the logo.", "אני לא מזהה אותך. צריך להיכנס מחדש בלחיצה על הלוגו."],
    ["Линия перегружена. Перезвони через 10 минут.", "The line is busy. Call back in 10 minutes.", "הקו עמוס. אפשר להתקשר שוב בעוד 10 דקות."],
    ["Что-то пошло не так. Попробуй позже.", "Something went wrong. Try again later.", "משהו השתבש. כדאי לנסות מאוחר יותר."],
    ["Слишком много неверных попыток. Подожди 10 минут.", "Too many wrong attempts. Wait 10 minutes.", "יותר מדי ניסיונות שגויים. צריך לחכות 10 דקות."],

    // каталоги и посты
    ["Найти LoRA по названию или метке…", "Find a LoRA by name or label…", "חיפוש LoRA לפי שם או תווית…"],
    ["Найти микс по названию или метке…", "Find a mix by name or label…", "חיפוש מיקס לפי שם או תווית…"],
    ["Сначала новые", "Newest first", "החדשים קודם"],
    ["По сердечкам", "Most hearts", "לפי לבבות"],
    ["☆ Избранное", "☆ Favorites", "☆ מועדפים"],
    ["Избранное", "Favorites", "מועדפים"],
    ["🎲 Случайная", "🎲 Random", "🎲 אקראי"],
    ["🎲 Случайный", "🎲 Random", "🎲 אקראי"],
    ["Открыть случайную", "Open a random one", "פתיחת LoRA אקראית"],
    ["Открыть случайный", "Open a random one", "פתיחת מיקס אקראי"],
    ["Метки:", "Labels:", "תוויות:"],
    ["сбросить", "reset", "איפוס"],
    ["{n} фото", "{n} photos", "{n} תמונות"],
    ["📌 Закреплено", "📌 Pinned", "📌 נעוץ"],
    ["📌 закреплено", "📌 pinned", "📌 נעוץ"],
    ["Новое", "New", "חדש"],
    ["Убрать из избранного", "Remove from favorites", "הסרה מהמועדפים"],
    ["В избранное", "Add to favorites", "הוספה למועדפים"],
    ["Поставить сердечко", "Give a heart", "להוסיף לב"],
    ["Пост в ТГ", "Telegram post", "פוסט בטלגרם"],
    ["Ничего не нашлось по такому запросу", "Nothing matches this search", "לא נמצא דבר לחיפוש הזה"],
    ["В избранном пока пусто: нажми ☆ на карточке", "No favorites yet: press ☆ on a card", "אין עדיין מועדפים: אפשר ללחוץ על ☆ בכרטיס"],
    ["пока ничего нет", "nothing here yet", "אין כאן כלום בינתיים"],
    ["Не удалось загрузить посты.", "Couldn’t load the posts.", "טעינת הפוסטים נכשלה."],
    ["микс", "mix", "מיקס"],
    ["самые любимые LoRA — по сердечкам посетителей", "the best-loved LoRAs, ranked by visitors’ hearts", "ה-LoRA האהובות ביותר, לפי הלבבות של המבקרים"],
    ["Пока никто не поставил сердечко. Будь первой(ым) ♡", "No hearts yet. Be the first ♡", "אין עדיין לבבות. אפשר להיות הראשונים ♡"],
    ["Предыдущий пост", "Previous post", "הפוסט הקודם"],
    ["Предыдущий пост (←)", "Previous post (←)", "הפוסט הקודם (←)"],
    ["Следующий пост", "Next post", "הפוסט הבא"],
    ["Следующий пост (→)", "Next post (→)", "הפוסט הבא (→)"],
    ["{a} из {b}", "{a} of {b}", "{a} מתוך {b}"],
    ["Вариант", "Version", "גרסה"],
    ["🔗 Ссылка", "🔗 Link", "🔗 קישור"],
    ["Скопировать ссылку на этот пост", "Copy the link to this post", "העתקת קישור לפוסט הזה"],
    ["Описание", "Description", "תיאור"],
    ["Галерея", "Gallery", "גלריה"],
    ["Теги и триггеры", "Tags and triggers", "תגיות וטריגרים"],
    ["Скопировать теги LoRA и триггер-слово", "Copy LoRA tags and trigger word", "העתקת תגיות ה-LoRA ומילת הטריגר"],
    ["Скопировать теги", "Copy tags", "העתקת התגיות"],
    ["Скопировать", "Copy", "העתקה"],
    ["Скопировать значение", "Copy value", "העתקת הערך"],
    ["Скопировано", "Copied", "הועתק"],
    ["Теги скопированы", "Tags copied", "התגיות הועתקו"],
    ["Скопируй:", "Copy this:", "להעתקה:"],
    ["Скопируй теги:", "Copy the tags:", "תגיות להעתקה:"],
    ["Скопируй ссылку:", "Copy the link:", "קישור להעתקה:"],
    ["Ссылка скопирована", "Link copied", "הקישור הועתק"],
    ["Изображения микса", "Mix images", "תמונות המיקס"],
    ["Изображение {n}", "Image {n}", "תמונה {n}"],
    ["Назад", "Back", "הקודם"],
    ["Вперёд", "Forward", "הבא"],
    ["Только для своих", "Insiders only", "למקורבים בלבד"],
    ["Этот пост не найден: возможно, он удалён или закрыт.", "Post not found: it may have been deleted or hidden.", "הפוסט לא נמצא: ייתכן שנמחק או הוסתר."],
    ["Пост не найден", "Post not found", "הפוסט לא נמצא"],
    ["Загружаю…", "Loading…", "טוען…"],
    ["Не удалось загрузить галерею.", "Couldn’t load the gallery.", "טעינת הגלריה נכשלה."],
    ["Галерея пока пуста. Станешь первой(ым)?", "The gallery is empty. Will you be the first?", "הגלריה עדיין ריקה. מי יהיה הראשון?"],
    ["＋ Предложить своё изображение", "＋ Submit your image", "＋ הצעת תמונה משלך"],
    ["Картинка появится в галерее после проверки автором.", "The image will appear in the gallery once the author approves it.", "התמונה תופיע בגלריה אחרי אישור של היוצרת."],
    ["Картинка *", "Image *", "תמונה *"],
    ["Подпись (необязательно)", "Caption (optional)", "כיתוב (לא חובה)"],
    ["Твой ник (необязательно, виден только автору)", "Your nickname (optional, only the author can see it)", "הכינוי שלך (לא חובה, גלוי רק ליוצרת)"],
    ["Отправить на проверку", "Send for approval", "שליחה לאישור"],
    ["Отправляю…", "Sending…", "שולח…"],
    ["Спасибо! Картинка появится в галерее после проверки автором.", "Thank you! The image will appear in the gallery once the author approves it.", "תודה! התמונה תופיע בגלריה אחרי אישור של היוצרת."],
    ["Не удалось отправить. Войди заново, нажав на логотип.", "Couldn’t send. Log in again by clicking the logo.", "השליחה נכשלה. צריך להיכנס מחדש בלחיצה על הלוגו."],
    ["Не удалось отправить. Попробуй позже.", "Couldn’t send. Try again later.", "השליחה נכשלה. כדאי לנסות מאוחר יותר."],
    ["Не удалось поставить сердечко. Попробуй позже.", "Couldn’t add the heart. Try again later.", "הוספת הלב נכשלה. כדאי לנסות מאוחר יותר."],
    ["Это не картинка", "This isn’t an image", "זו לא תמונה"],
    ["Не удалось прочитать картинку: формат не поддерживается", "Couldn’t read the image: this format isn’t supported", "קריאת התמונה נכשלה: הפורמט אינו נתמך"],
    ["Картинка слишком тяжёлая, уменьши её", "The image is too large, make it smaller", "התמונה כבדה מדי, צריך להקטין אותה"],
    ["Сейчас загружают слишком много картинок. Попробуй позже.", "Too many images are being uploaded right now. Try again later.", "מעלים כרגע יותר מדי תמונות. כדאי לנסות מאוחר יותר."],
    ["Слишком много картинок ждут проверки. Попробуй позже.", "Too many images are waiting for approval. Try again later.", "יותר מדי תמונות ממתינות לאישור. כדאי לנסות מאוחר יותר."],
    ["не удалось отправить картинку «{name}». Проверь интернет, отключи на этой странице блокировщик рекламы или VPN и сохрани ещё раз. Всё введённое осталось в форме.", "couldn’t send the image “{name}”. Check your connection, turn off the ad blocker or VPN on this page and save again. Everything you typed is still in the form.", "שליחת התמונה ״{name}״ נכשלה. כדאי לבדוק את החיבור, לכבות בדף הזה חוסם פרסומות או VPN ולשמור שוב. כל מה שהוקלד נשאר בטופס."],
    ["Хранилище демо-режима переполнено", "Demo storage is full", "אחסון מצב ההדגמה מלא"],

    // вопрос-ответ
    ["спрашивай и отвечай без регистрации: можно придумать любой ник, а у каждого сообщения есть анонимный ID", "ask and answer without signing up: pick any nickname, and every message gets an anonymous ID", "שואלים ועונים בלי הרשמה: אפשר לבחור כל כינוי, ולכל הודעה יש מזהה אנונימי"],
    ["Задать вопрос", "Ask a question", "לשאול שאלה"],
    ["Новый вопрос", "New question", "שאלה חדשה"],
    ["Ответ", "Reply", "תשובה"],
    ["Ответить", "Reply", "להשיב"],
    ["Ответить на это сообщение", "Reply to this message", "להשיב להודעה הזו"],
    ["Ник (необязательно)", "Nickname (optional)", "כינוי (לא חובה)"],
    ["Тема вопроса *", "Question topic *", "נושא השאלה *"],
    ["Сообщение", "Message", "הודעה"],
    ["Картинка (необязательно)", "Image (optional)", "תמונה (לא חובה)"],
    ["Отмена", "Cancel", "ביטול"],
    ["Регистрация не нужна. К сообщению привязывается анонимный ID устройства: автор может выдать предупреждение или заблокировать его. Можно **жирный**, *курсив*, `моно`, ~~зачёркнутый~~, ||спойлер||, строки с «>» в начале станут цитатой, «>>12» ссылается на сообщение №12.",
      "No sign-up needed. An anonymous device ID is attached to your message: the author can warn or block it. You can use **bold**, *italic*, `mono`, ~~strikethrough~~, ||spoiler||; lines starting with “>” become quotes, and “>>12” links to message #12.",
      "אין צורך בהרשמה. להודעה מוצמד מזהה מכשיר אנונימי: היוצרת יכולה להזהיר או לחסום אותו. אפשר להשתמש ב-**מודגש**, *נטוי*, `מונו`, ~~קו חוצה~~, ||ספוילר||; שורות שמתחילות ב-״\u2066>\u2069״ הופכות לציטוט, ו-״\u2066>>12\u2069״ מקשר להודעה מס׳ 12."],
    ["🔒 Секретный вопрос: увидят только пользователи {who}", "🔒 Secret question: only {who} users will see it", "🔒 שאלה סודית: רק משתמשי {who} יראו אותה"],
    ["★ модератор", "★ moderator", "★ מנחה"],
    ["★ автор", "★ author", "★ יוצרת האתר"],
    ["Анонимный ID в этом вопросе", "Anonymous ID in this question", "מזהה אנונימי בשאלה הזו"],
    ["(ты)", "(you)", "(ההודעה שלך)"],
    ["Оценить", "Rate", "לדרג"],
    ["Предупреждение от автора:", "Warning from the author:", "אזהרה מיוצרת האתר:"],
    ["Предупреждение от автора (к сообщению №{n}):", "Warning from the author (about message #{n}):", "אזהרה מיוצרת האתר (על הודעה מס׳ {n}):"],
    ["Понятно", "Got it", "הבנתי"],
    ["ответов: {n} · последнее: {when}", "replies: {n} · latest: {when}", "תשובות: {n} · אחרונה: {when}"],
    ["Пока вопросов нет. Задай первый!", "No questions yet. Ask the first one!", "אין עדיין שאלות. אפשר לשאול את הראשונה!"],
    ["Ответов пока нет.", "No replies yet.", "אין עדיין תשובות."],
    ["← ко всем вопросам", "← all questions", "→ לכל השאלות"],
    ["Скопировать ссылку на это обсуждение", "Copy the link to this discussion", "העתקת קישור לדיון הזה"],
    ["Не удалось загрузить вопросы. Попробуй позже.", "Couldn’t load the questions. Try again later.", "טעינת השאלות נכשלה. כדאי לנסות מאוחר יותר."],
    ["Не удалось открыть вопрос.", "Couldn’t open the question.", "פתיחת השאלה נכשלה."],
    ["Не удалось поставить оценку. Попробуй позже.", "Couldn’t save your rating. Try again later.", "שמירת הדירוג נכשלה. כדאי לנסות מאוחר יותר."],
    ["Не удалось отправить", "Couldn’t send", "השליחה נכשלה"],
    ["Спасибо! Сообщение появится после проверки автором.", "Thank you! Your message will appear once the author approves it.", "תודה! ההודעה תופיע אחרי אישור של היוצרת."],
    ["Этот вопрос больше не существует.", "This question no longer exists.", "השאלה הזו כבר לא קיימת."],
    ["Ты заблокирован(а) навсегда", "You are blocked permanently", "נחסמת לצמיתות"],
    ["Ты заблокирован(а) до {when}", "You are blocked until {when}", "נחסמת עד {when}"],
    [". Причина: {why}", ". Reason: {why}", ". סיבה: {why}"],
    ["Не так быстро: подожди 15 секунд между сообщениями.", "Not so fast: wait 15 seconds between messages.", "לא כל כך מהר: צריך לחכות 15 שניות בין הודעות."],
    ["Слишком много сообщений за последний час. Попробуй позже.", "Too many messages in the last hour. Try again later.", "יותר מדי הודעות בשעה האחרונה. כדאי לנסות מאוחר יותר."],
    ["Текст слишком длинный.", "The text is too long.", "הטקסט ארוך מדי."],
    ["Напиши сообщение или добавь картинку.", "Write a message or add an image.", "צריך לכתוב הודעה או להוסיף תמונה."],
    ["Укажи тему вопроса.", "Add a topic for your question.", "צריך לציין את נושא השאלה."],
    ["Этот ник занят, выбери другой.", "This nickname is taken, choose another.", "הכינוי הזה תפוס, צריך לבחור אחר."],
    ["В этом вопросе уже слишком много ответов.", "This question already has too many replies.", "לשאלה הזו כבר יש יותר מדי תשובות."],
    ["Картинка не загрузилась, попробуй ещё раз.", "The image didn’t upload, try again.", "התמונה לא נטענה, כדאי לנסות שוב."],
    ["Не получилось определить устройство. Обнови страницу.", "Couldn’t identify your device. Refresh the page.", "זיהוי המכשיר נכשל. כדאי לרענן את הדף."],

    // ссылки и статьи
    ["пояснительные посты и полезные материалы", "explainer posts and useful materials", "פוסטים מסבירים וחומרים שימושיים"],
    ["Автор этого сайта ↗", "Site author ↗", "יוצר האתר הזה ↗"],
    ["Перейти на сайт ↗", "Visit the site ↗", "מעבר לאתר ↗"],
    ["Пока ничего нет.", "Nothing here yet.", "אין כאן כלום בינתיים."],
    ["Не удалось загрузить ссылки. Попробуй позже.", "Couldn’t load the links. Try again later.", "טעינת הקישורים נכשלה. כדאי לנסות מאוחר יותר."],
    ["Найти статью по названию…", "Find an article by title…", "חיפוש מאמר לפי כותרת…"],
    ["Все темы", "All topics", "כל הנושאים"],
    ["Ничего не нашлось по такому названию", "No articles match this title", "לא נמצא מאמר בשם הזה"],
    ["В избранном пока пусто: нажми ☆ на статье", "No favorites yet: press ☆ on an article", "אין עדיין מועדפים: אפשר ללחוץ על ☆ במאמר"],
    ["В этой теме пока нет статей", "No articles on this topic yet", "אין עדיין מאמרים בנושא הזה"],
    ["Статей пока нет.", "No articles yet.", "אין עדיין מאמרים."],
    ["Не удалось загрузить статьи. Попробуй позже.", "Couldn’t load the articles. Try again later.", "טעינת המאמרים נכשלה. כדאי לנסות מאוחר יותר."],
    ["← ко всем статьям", "← all articles", "→ לכל המאמרים"],
    ["Скопировать ссылку на эту статью", "Copy the link to this article", "העתקת קישור למאמר הזה"],
    ["Предыдущая статья", "Previous article", "המאמר הקודם"],
    ["Следующая статья", "Next article", "המאמר הבא"],
    ["Вкладка {n}", "Tab {n}", "לשונית {n}"],
    ["В этой вкладке пока пусто.", "This tab is empty for now.", "הלשונית הזו ריקה בינתיים."],
    ["В статье пока нет содержимого.", "This article has no content yet.", "אין עדיין תוכן במאמר."],
    ["Эта статья не найдена: возможно, она удалена или ещё не опубликована.", "Article not found: it may have been deleted or not published yet.", "המאמר לא נמצא: ייתכן שנמחק או שעוד לא פורסם."],

    // кнопки разметки над полем ввода
    ["Ж", "B", "B"], ["К", "I", "I"], ["П", "U", "U"], ["З", "S", "S"],
    ["жирный", "bold", "מודגש"], ["курсив", "italic", "נטוי"], ["подчёркнутый", "underline", "קו תחתון"], ["зачёркнутый", "strikethrough", "קו חוצה"],
    ["моно", "mono", "מונו"], ["цитата", "quote", "ציטוט"], ["блок кода", "code block", "בלוק קוד"], ["спойлер", "spoiler", "ספוילר"], ["ссылка", "link", "קישור"],
    ["нажми, чтобы показать", "click to reveal", "לחיצה מציגה"],

    // страница блокировки
    ["Вы были забанены :)", "You have been banned :)", "נחסמת :)"],
    ["▶ нажми, чтобы включить звук", "▶ press to turn on the sound", "▶ לחיצה מפעילה את הצליל"],
    ["← вернуться на сайт", "← back to the site", "→ חזרה לאתר"]
  ];

  // Тексты постов, ответов и ссылок из базы. Ключ = текст целиком или одна его строка / часть между « | ».
  // Если текст поменяли в админке, перевод перестаёт совпадать и показывается новый русский текст.
  const POSTS = [
    ["Тоня", "Tonya", "טוניה"],
    ["Буба", "Buba", "בובה"],
    ["Тоня (Создатель сайта)", "Tonya (site creator)", "טוניה (יוצרת האתר)"],
    ["Пельмень", "Pelmen", "פלמן"],
    ["Создано Бубой", "Made by Buba", "נוצר על ידי בובה"],
    ["Триггер-слово", "Trigger word", "מילת טריגר"],
    ["Экспертный негативный промпт", "Expert negative prompt", "פרומפט שלילי מתקדם"],
    ["Эспертный негативный промпт", "Expert negative prompt", "פרומפט שלילי מתקדם"],
    ["Экспертный негативный промпт (необязательно)", "Expert negative prompt (optional)", "פרומפט שלילי מתקדם (לא חובה)"],
    ["Экспертный негативный ввод", "Expert negative input", "קלט שלילי מתקדם"],
    ["Рекомендуемый промпт", "Recommended prompt", "פרומפט מומלץ"],
    ["Рекомендуемый вес", "Recommended weight", "משקל מומלץ"],
    ["Тег LoRA в закрытой версии", "LoRA tag in the private version", "תגית LoRA בגרסה הסגורה"],
    ["С LoRA / Без LoRA", "With LoRA / Without LoRA", "עם LoRA / בלי LoRA"],
    ["С эксп. нег. вводом", "With expert negative input", "עם קלט שלילי מתקדם"],
    ["Без эксп. нег. ввода", "Without expert negative input", "בלי קלט שלילי מתקדם"],
    ["При генерации стикеров с этим стилем рекомендую добавлять тег `chibi`.", "When generating stickers in this style, I recommend adding the `chibi` tag.", "כשיוצרים מדבקות בסגנון הזה, מומלץ להוסיף את התגית `chibi`."],
    ["Персонажи, которых поддерживает YukiAM (AM Preview)", "Characters supported by YukiAM (AM Preview)", "דמויות שנתמכות ב-YukiAM (AM Preview)"],

    ["Приветствие и правила", "Welcome and rules", "ברוכים הבאים וכללים"],
    ["[ОБЯЗАТЕЛЬНО ДЛЯ ПРОЧТЕНИЯ]", "[PLEASE READ]", "[חובה לקרוא]"],
    ["Всем ку! Тут можно задавать любые вопросы совершенно анонимно. Однако прошу вас соблюдать следующие 3 правила:", "Hi everyone! You can ask any question here completely anonymously. I do ask you to follow these 3 rules:", "היי לכולם! כאן אפשר לשאול כל שאלה באנונימיות מלאה. עם זאת, אני מבקשת לשמור על 3 הכללים הבאים:"],
    ["1. Будьте вежливы. Грубость тут не приветствуется. Если у вас всё-таки завязался конфликт с другим пользователем, настоятельно прошу не засорять ветки с вопросами и рекомендую перенести ссору на другую платформу.", "1. Be polite. Rudeness isn’t welcome here. If you do get into a conflict with another user, please don’t clutter the question threads; take the argument to another platform.", "1. היו מנומסים. גסות לא מתקבלת כאן בברכה. אם בכל זאת נוצר עימות עם משתמש אחר, אני מבקשת מאוד לא להציף את שרשורי השאלות וממליצה להעביר את הוויכוח לפלטפורמה אחרת."],
    ["2. NSFW под запретом. Сначала даю варн, а затем и бан, если замечу повторное нарушение правила № 2.", "2. NSFW is forbidden. I give a warning first, then a ban if I notice rule #2 being broken again.", "2. תוכן NSFW אסור. קודם אני נותנת אזהרה, ואם כלל מס׳ 2 יופר שוב, חסימה."],
    ["3. Спам = бан на неделю, так что не шалите (обычные обсуждения, сплетни и мемы спамом не считаются).", "3. Spam = a one-week ban, so behave yourselves (ordinary discussion, gossip and memes don’t count as spam).", "3. ספאם = חסימה לשבוע, אז בלי שטויות (דיונים רגילים, רכילות וממים לא נחשבים ספאם)."],
    ["Если вы заметили на просторах интернета, что за мои LoRA кто-то требует плату, сразу сообщайте об этом сюда. Все LoRA, которые появляются на сайте и моём Civitai, созданы для бесплатного индивидуального использования. Спасибо за внимание!", "If you see anyone on the internet charging money for my LoRAs, please report it here right away. All LoRAs that appear on this site and on my Civitai are made for free personal use. Thank you for your attention!", "אם ראיתם ברשת שמישהו דורש תשלום על ה-LoRA שלי, דווחו על כך כאן מיד. כל ה-LoRA שמופיעות באתר וב-Civitai שלי נוצרו לשימוש אישי בחינם. תודה על תשומת הלב!"],
    ["Сайт", "The site", "האתר"],
    ["Вопрос конечно не про лору... но просто любопыство. Сложно ли было создать этот сайт? И сколько это заняло времени в целом ? Ну, то есть, когда только запустился, без обновлений еще", "This isn’t really about a LoRA... just curious. Was it hard to make this site? And how long did it take overall? I mean when it first launched, before any updates", "השאלה כמובן לא על LoRA... סתם סקרנות. היה קשה ליצור את האתר הזה? וכמה זמן זה לקח בסך הכול? כלומר, כשהוא רק עלה, עוד לפני העדכונים"],
    ["В целом, это было не так уж и трудно. На самую первую версию я потратила лишь сутки)", "Overall it wasn’t that hard. The very first version took me just one day :)", "בסך הכול זה לא היה כל כך קשה. על הגרסה הראשונה השקעתי רק יממה אחת :)"],
    ["Конечно пришлось повозиться с визуальной составляющей сайта, но в остальном мне помог ии-агент :3", "Of course I had to tinker with the visual side, but an AI agent helped me with the rest :3", "כמובן הייתי צריכה להתעסק עם הצד הוויזואלי, אבל בכל השאר עזר לי סוכן AI :3"],
    ["А когда бан?", "So when’s the ban?", "אז מתי החסימה?"],
    ["Привет очень хочу бан", "Hi, I really want a ban", "היי, ממש בא לי חסימה"]
  ];
  // повторяющиеся обороты в подписях: модель или число подставляются как есть, поэтому новые посты по шаблону переводятся сами
  const PATTERNS = [
    [/^Триггер-слово для (.+)$/, "Trigger word for $1", "מילת טריגר עבור $1"],
    [/^Тег LoRA в (.+?) для (.+)$/, "LoRA tag in $1 for $2", "תגית LoRA ב-$1 עבור $2"],
    [/^Тег LoRA в (.+)$/, "LoRA tag in $1", "תגית LoRA ב-$1"],
    [/^Экспертный негативный ввод для (.+)$/, "Expert negative input for $1", "קלט שלילי מתקדם עבור $1"],
    [/^Экспертный негативный промпт для (.+)$/, "Expert negative prompt for $1", "פרומפט שלילי מתקדם עבור $1"],
    [/^Для (.+)$/, "For $1", "עבור $1"]
  ];
  const CYR = /[а-яё]/i;

  const LANGS = { ru: "Русский", en: "English", he: "עברית" };
  let lang = "ru";
  try { const l = localStorage.getItem("lora_lang"); if (LANGS[l]) lang = l; } catch (e) {}
  const col = lang === "he" ? 2 : 1;
  const ui = new Map(UI.map((r) => [r[0], r[col]])), db = new Map(POSTS.map((r) => [r[0], r[col]]));
  const LOC = { ru: "ru-RU", en: "en-GB", he: "he-IL" }[lang];

  // текст интерфейса; {имя} заменяется значением
  function T(s, v) {
    if (lang !== "ru") s = ui.get(s) || s;
    return v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s;
  }
  // текст из базы: целиком, затем по строкам, частям « | » и «подпись: значение»
  function piece(s) {
    if (!CYR.test(s)) return s;
    const t = s.trim(); let r = db.get(t);
    if (r == null) for (const p of PATTERNS) if (p[0].test(t) && !CYR.test(t.replace(p[0], "$1$2"))) { r = t.replace(p[0], p[col]); break; }
    return r == null ? null : s.replace(t, () => r);
  }
  function TC(text) {
    const s = text == null ? "" : String(text);
    if (lang === "ru" || !CYR.test(s)) return s;
    const whole = piece(s); if (whole != null) return whole;
    return s.split("\n").map((ln) => {
      const a = piece(ln.replace(/\r$/, "")); if (a != null) return a;
      return ln.split(" | ").map((x) => {
        const b = piece(x); if (b != null) return b;
        const m = x.match(/^([^:]+)(:\s*)(.*)$/); if (!m) return x;
        const k = piece(m[1]); return k == null ? x : k + m[2] + m[3];
      }).join(" | ");
    }).join("\n");
  }

  // готовая разметка страницы: вызывается один раз, до того как появятся тексты из базы
  function apply(root) {
    if (lang !== "ru") {
      const tr = (s) => { const k = s.trim().replace(/\s+/g, " "), r = ui.get(k); return r ? s.match(/^\s*/)[0] + r + s.match(/\s*$/)[0] : s; };
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode());) if (CYR.test(n.data) && !/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) n.data = tr(n.data);
      ["title", "aria-label", "aria-roledescription", "placeholder", "alt"].forEach((a) => root.querySelectorAll("[" + a + "]").forEach((el) => { const v = el.getAttribute(a); if (CYR.test(v)) el.setAttribute(a, tr(v)); }));
      document.title = T(document.title);
    }
    delete document.documentElement.dataset.langwait;
  }
  function set(l) {
    if (!LANGS[l] || l === lang) return;
    try { localStorage.setItem("lora_lang", l); } catch (e) { return; }
    location.reload();
  }

  const de = document.documentElement;
  de.lang = lang; de.dir = lang === "he" ? "rtl" : "ltr";
  if (lang !== "ru") de.dataset.langwait = "";   // не показывать русский текст, пока он не заменён
  if (lang === "he") {
    const l = document.createElement("link"); l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Frank+Ruhl+Libre:wght@400;500;700&family=Gveret+Levin&display=swap";
    document.head.appendChild(l);
  }
  window.LoraLang = { lang, LANGS, LOC, T, TC, apply, set };
})();
