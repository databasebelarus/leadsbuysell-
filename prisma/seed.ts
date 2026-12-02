import {
  PrismaClient,
  ListingType,
  ModerationStatus,
  Sentiment,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const categories = [
  "Недвижимость",
  "Авто",
  "Ремонт и строительство",
  "Финансы и кредиты",
  "B2B-лиды",
  "Услуги",
  "IT и цифровые сервисы",
  "Маркетинг и реклама",
  "Электроника и связь",
  "Торговля и маркетплейсы",
  "Товары для дома и офиса",
  "Транспорт и спецтехника",
  "Производство и оптовые поставки",
  "Логистика и доставка",
  "Юридические и бухгалтерские услуги",
  "Здоровье и красота",
  "Образование и карьера",
  "Туризм и гостеприимство",
  "Сельское хозяйство",
  "Работа и подбор персонала",
  "Профессиональные услуги",
  "Медицина и стоматология",
  "Автомобильные услуги и запчасти",
  "Страхование и инвестиции",
  "Рестораны, кафе и доставка еды",
  "Спорт и фитнес",
  "Детские товары и услуги",
  "Ветеринария и товары для животных",
  "Клининг и обслуживание помещений",
  "Мероприятия и развлечения",
  "Энергетика и инженерные системы",
  "Консалтинг и аудит",
];

function slugifyRu(name: string) {
  const map: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh",
    з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
    п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts",
    ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  };
  return name
    .toLowerCase()
    .split("")
    .map((ch) => map[ch] ?? ch)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function main() {
  const adminHash = await bcrypt.hash("admin123", 10);
  const userHash = await bcrypt.hash("user123", 10);

  const admin =
    (await prisma.user.findUnique({ where: { email: "admin@example.com" } })) ??
    (await prisma.user.create({
      data: {
        email: "admin@example.com",
        passwordHash: adminHash,
        name: "Администратор",
        role: "admin",
      },
    }));

  const users = await Promise.all(
    [1, 2, 3].map(async (n) => {
      const email = `user${n}@example.com`;
      return (
        (await prisma.user.findUnique({ where: { email } })) ??
        (await prisma.user.create({
          data: {
            email,
            passwordHash: userHash,
            name: `Пользователь ${n}`,
            role: "user",
          },
        }))
      );
    }),
  );

  const createdCategories = await Promise.all(
    categories.map(async (name) => {
      const slug = slugifyRu(name);
      return (
        (await prisma.category.findUnique({ where: { name } })) ??
        (await prisma.category.findUnique({ where: { slug } })) ??
        (await prisma.category.create({ data: { name, slug } }))
      );
    }),
  );

  const cat = (name: string) =>
    createdCategories.find((c) => c.name === name)!.id;

  const listingDefs: Array<{
    userIndex: number;
    category: string;
    type: ListingType;
    title: string;
    description: string;
    locations: string[];
    contacts: {
      telegram?: string;
      phone?: string;
      viber?: string;
      whatsapp?: string;
    };
    status: ModerationStatus;
    rejectionReason?: string;
  }> = [
    {
      userIndex: 0,
      category: "Недвижимость",
      type: "sell",
      title: "Продам горячие лиды на новостройки Москва и МО",
      description:
        "Ежедневно 40–60 лидов на покупку квартир в новостройках Москвы и МО. Источник: таргет + SEO. Цена от 900 руб./лид при объёме от 200 в месяц. Передача в CRM в течение 5 минут. Только реальные номера.",
      locations: ["Россия — Москва и МО", "Россия"],
      contacts: { telegram: "@realty_leads_msk", phone: "+79031234567" },
      status: "approved",
    },
    {
      userIndex: 1,
      category: "Недвижимость",
      type: "buy",
      title: "Куплю лиды на новостройки Москва",
      description:
        "Агентство ищет стабильный поток лидов на покупку квартир в Москве и МО. Готовы брать от 100 лидов/нед. Бюджет до 1100 руб./лид. Нужны ФИО, телефон, бюджет и район.",
      locations: ["Россия — Москва и МО"],
      contacts: { telegram: "@buy_realty", whatsapp: "+79035551212" },
      status: "approved",
    },
    {
      userIndex: 2,
      category: "Недвижимость",
      type: "buy",
      title: "Куплю лиды на аренду квартир СПб",
      description:
        "Ищем заявки на аренду жилья в Санкт-Петербурге. Объём 50+/нед, цена до 450 руб. Важны актуальные контакты и район.",
      locations: ["Россия — Санкт-Петербург", "Россия"],
      contacts: { phone: "+78121234567", viber: "+78121234567" },
      status: "approved",
    },
    {
      userIndex: 0,
      category: "Авто",
      type: "sell",
      title: "Продам лиды на автокредиты и подбор авто",
      description:
        "Лиды на автокредит и подбор б/у авто по РФ. CPL от 700 руб. Конверсия в заявку подтверждена. Передача: Telegram/API. Гео: Россия + отдельные города.",
      locations: ["Россия", "Россия — Москва и МО", "Россия — Краснодарский край"],
      contacts: { telegram: "@autoleads_ru", whatsapp: "+79031110001" },
      status: "approved",
    },
    {
      userIndex: 1,
      category: "Авто",
      type: "buy",
      title: "Куплю лиды на автокредиты",
      description:
        "Автосалон покупает лиды на автокредиты. Бюджет до 850 руб./лид, объём от 80/нед. Гео: Москва, МО, Краснодар.",
      locations: ["Россия — Москва и МО", "Россия — Краснодарский край"],
      contacts: { telegram: "@autocredit_buyer", phone: "+79031112233" },
      status: "approved",
    },
    {
      userIndex: 2,
      category: "Авто",
      type: "sell",
      title: "Продам лиды на кузовной ремонт",
      description:
        "Лиды после ДТП и на локальный кузовной ремонт. Цена 350–500 руб. Гео: Беларусь и Минск. Передача в рабочее время.",
      locations: ["Беларусь", "Беларусь — Минск"],
      contacts: { phone: "+375291112233", viber: "+375291112233" },
      status: "approved",
    },
    {
      userIndex: 0,
      category: "Авто",
      type: "buy",
      title: "Куплю лиды на кузовной ремонт Минск",
      description:
        "СТО в Минске ищет заявки на покраску и кузовной ремонт. До 400 руб./лид, 30–40 в неделю.",
      locations: ["Беларусь — Минск", "Беларусь"],
      contacts: { telegram: "@sto_minsk", phone: "+375297778899" },
      status: "approved",
    },
    {
      userIndex: 1,
      category: "Ремонт и строительство",
      type: "sell",
      title: "Продам лиды на ремонт квартир под ключ",
      description:
        "Заявки на ремонт квартир и офисов. CPL 1200–1800 руб. в зависимости от площади. Гео: Москва, СПб, Алматы.",
      locations: ["Россия — Москва и МО", "Россия — Санкт-Петербург", "Казахстан — Алматы"],
      contacts: { telegram: "@repair_leads", whatsapp: "+77011234567" },
      status: "approved",
    },
    {
      userIndex: 2,
      category: "Ремонт и строительство",
      type: "buy",
      title: "Куплю лиды на ремонт квартир Москва",
      description:
        "Бригада берёт лиды на ремонт под ключ в Москве и МО. Бюджет до 1600 руб., нужны метраж и контакты.",
      locations: ["Россия — Москва и МО"],
      contacts: { phone: "+79034445566", telegram: "@msk_repair_buy" },
      status: "approved",
    },
    {
      userIndex: 0,
      category: "Ремонт и строительство",
      type: "buy",
      title: "Куплю лиды на окна и остекление",
      description:
        "Производитель окон ищет заявки на остекление. Гео: Беларусь, Россия. Бюджет 500–700 руб.",
      locations: ["Беларусь", "Россия"],
      contacts: { viber: "+375293334455", whatsapp: "+375293334455" },
      status: "approved",
    },
    {
      userIndex: 1,
      category: "Финансы и кредиты",
      type: "sell",
      title: "Продам лиды на потребительские кредиты",
      description:
        "Качественные заявки на потребкредиты и рефинансирование. Цена от 1100 руб. Проверка номера. Гео: РФ, Казахстан.",
      locations: ["Россия", "Казахстан", "Казахстан — Алматы"],
      contacts: { telegram: "@finleads_pro", phone: "+79036667788" },
      status: "approved",
    },
    {
      userIndex: 2,
      category: "Финансы и кредиты",
      type: "buy",
      title: "Куплю лиды на кредиты и рефинансирование",
      description:
        "МФО/брокер покупает лиды на кредиты. До 1300 руб./лид, объём 200+/мес. Гео: Россия и Казахстан.",
      locations: ["Россия", "Казахстан"],
      contacts: { telegram: "@credit_buyer", whatsapp: "+77019876543" },
      status: "approved",
    },
    {
      userIndex: 0,
      category: "Финансы и кредиты",
      type: "sell",
      title: "Продам лиды на ипотеку",
      description:
        "Ипотечные заявки с подтверждённым интересом. CPL 2500 руб. Гео: Москва, СПб, онлайн по РФ.",
      locations: ["Россия — Москва и МО", "Россия — Санкт-Петербург", "Россия"],
      contacts: { telegram: "@mortgage_leads", phone: "+79039998877" },
      status: "approved",
    },
    {
      userIndex: 1,
      category: "Финансы и кредиты",
      type: "buy",
      title: "Куплю ипотечные лиды Москва",
      description:
        "Банковский партнёр покупает ипотечные лиды по Москве и МО. Бюджет до 2800 руб.",
      locations: ["Россия — Москва и МО"],
      contacts: { phone: "+74951234567", telegram: "@ipoteka_buy" },
      status: "approved",
    },
    {
      userIndex: 2,
      category: "B2B-лиды",
      type: "sell",
      title: "Продам B2B-лиды на CRM и автоматизацию",
      description:
        "Лиды компаний 20–200 сотрудников на внедрение CRM. CPL 3500–5000 руб. Гео: РФ, Европа (удалённо).",
      locations: ["Россия", "Европа (удалённо)", "Мир (online)"],
      contacts: { telegram: "@b2b_crm_leads", whatsapp: "+79031110022" },
      status: "approved",
    },
    {
      userIndex: 0,
      category: "B2B-лиды",
      type: "buy",
      title: "Куплю B2B-лиды на SaaS CRM",
      description:
        "SaaS-вендор ищет заявки от компаний на демо CRM. Бюджет до 4500 руб./лид. Гео: Россия, online.",
      locations: ["Россия", "Мир (online)"],
      contacts: { telegram: "@saas_buyer", phone: "+79032221100" },
      status: "approved",
    },
    {
      userIndex: 1,
      category: "B2B-лиды",
      type: "sell",
      title: "Продам лиды на бухгалтерский аутсорс",
      description:
        "Заявки от ООО/ИП на бухгалтерское обслуживание. Цена 900 руб. Гео: Беларусь, Россия.",
      locations: ["Беларусь", "Россия"],
      contacts: { phone: "+375445556677", viber: "+375445556677" },
      status: "approved",
    },
    {
      userIndex: 2,
      category: "B2B-лиды",
      type: "buy",
      title: "Куплю лиды на бухгалтерию для ООО",
      description:
        "Аутсорсинговая компания покупает заявки на бухуслуги. До 1000 руб./лид. Гео: Беларусь.",
      locations: ["Беларусь", "Беларусь — Минск"],
      contacts: { telegram: "@buh_buy_by", phone: "+375291234567" },
      status: "approved",
    },
    {
      userIndex: 0,
      category: "Услуги",
      type: "sell",
      title: "Продам лиды на юридические услуги",
      description:
        "Лиды на банкротство физлиц и корпоративные споры. CPL 1800–3200 руб. Гео: РФ, Казахстан.",
      locations: ["Россия", "Казахстан"],
      contacts: { telegram: "@legal_leads", whatsapp: "+79035550011" },
      status: "approved",
    },
    {
      userIndex: 1,
      category: "Услуги",
      type: "buy",
      title: "Куплю лиды на банкротство физлиц",
      description:
        "Юрфирма покупает лиды на банкротство. Бюджет до 3000 руб. Гео: Россия.",
      locations: ["Россия", "Россия — Москва и МО"],
      contacts: { phone: "+79037776655", telegram: "@bankrot_buy" },
      status: "approved",
    },
    {
      userIndex: 2,
      category: "Услуги",
      type: "sell",
      title: "Продам лиды на клининг офисов",
      description:
        "B2B-заявки на клининг. CPL 600 руб. Гео: Польша, Германия, Чехия.",
      locations: ["Польша", "Германия", "Чехия"],
      contacts: { telegram: "@cleaning_eu", whatsapp: "+48123456789" },
      status: "approved",
    },
    {
      userIndex: 0,
      category: "Услуги",
      type: "buy",
      title: "Куплю лиды на клининг в Германии",
      description:
        "Компания в Германии ищет заявки на клининг офисов и квартир. CPL до 15 EUR, нужны город и тип объекта.",
      locations: ["Германия"],
      contacts: { telegram: "@clean_de", phone: "+491701234567" },
      status: "pending",
    },
    {
      userIndex: 1,
      category: "Недвижимость",
      type: "sell",
      title: "Продам лиды на загородную недвижимость",
      description:
        "Заявки на дома и участки в МО. Цена 1500 руб./лид. На модерации — ждём проверку источников.",
      locations: ["Россия — Москва и МО"],
      contacts: { telegram: "@zagorod_sell" },
      status: "pending",
    },
    {
      userIndex: 2,
      category: "Авто",
      type: "buy",
      title: "Куплю лиды на страхование ОСАГО",
      description:
        "Страховой брокер ищет лиды на ОСАГО/КАСКО. Бюджет 250–400 руб. Гео: РФ.",
      locations: ["Россия", "Россия — Санкт-Петербург"],
      contacts: { phone: "+79038887766", whatsapp: "+79038887766" },
      status: "pending",
    },
    {
      userIndex: 0,
      category: "Финансы и кредиты",
      type: "sell",
      title: "Продам лиды на депозиты для физлиц",
      description:
        "Лиды на банковские депозиты. CPL 800 руб. Передача через API.",
      locations: ["Россия", "СНГ (удалённо)"],
      contacts: { telegram: "@deposit_leads" },
      status: "pending",
    },
    {
      userIndex: 1,
      category: "B2B-лиды",
      type: "buy",
      title: "Куплю лиды на IT-аутстафф",
      description:
        "Ищем компании, которым нужны разработчики. Бюджет до 5000 руб./лид.",
      locations: ["Россия", "Европа (удалённо)", "Мир (online)"],
      contacts: { telegram: "@outstaff_buy", phone: "+79030001122" },
      status: "pending",
    },
    {
      userIndex: 2,
      category: "Ремонт и строительство",
      type: "sell",
      title: "Продам лиды на дизайн интерьера",
      description:
        "Заявки на дизайн-проекты квартир. CPL 2000 руб. Гео: Алматы, Минск.",
      locations: ["Казахстан — Алматы", "Беларусь — Минск"],
      contacts: { whatsapp: "+77015556677", viber: "+77015556677" },
      status: "pending",
    },
    {
      userIndex: 0,
      category: "Авто",
      type: "sell",
      title: "Отклонённое: лиды без подтверждения качества",
      description:
        "Тестовое объявление с неподтверждённым источником трафика.",
      locations: ["Мир (online)"],
      contacts: { telegram: "@bad_source" },
      status: "rejected",
      rejectionReason: "Не указан источник и нет примеров лидов",
    },
    {
      userIndex: 1,
      category: "Услуги",
      type: "buy",
      title: "Отклонённое: спам-заявка на всё сразу",
      description:
        "Куплю любые лиды дёшево по всему миру без ограничений.",
      locations: ["Мир (online)", "СНГ (удалённо)"],
      contacts: { phone: "+10000000000" },
      status: "rejected",
      rejectionReason: "Слишком общие условия, похоже на спам",
    },
    {
      userIndex: 2,
      category: "Недвижимость",
      type: "sell",
      title: "Отклонённое: дубликат чужого оффера",
      description:
        "Повтор уже опубликованного объявления с чужими контактами.",
      locations: ["Россия — Москва и МО"],
      contacts: { telegram: "@duplicate_offer" },
      status: "rejected",
      rejectionReason: "Дубликат / чужие контактные данные",
    },
  ];

  const listings = [];
  for (const def of listingDefs) {
    const userId = users[def.userIndex].id;
    const categoryId = cat(def.category);
    const created =
      (await prisma.listing.findFirst({
        where: { userId, categoryId, type: def.type, title: def.title },
      })) ??
      (await prisma.listing.create({
        data: {
          userId,
          categoryId,
          type: def.type,
          title: def.title,
          description: def.description,
          locations: def.locations,
          contactTelegram: def.contacts.telegram ?? null,
          contactPhone: def.contacts.phone ?? null,
          contactViber: def.contacts.viber ?? null,
          contactWhatsapp: def.contacts.whatsapp ?? null,
          status: def.status,
          rejectionReason: def.rejectionReason ?? null,
        },
      }));
    listings.push(created);
  }

  const approvedSell = listings.find((l) => l.type === "sell" && l.status === "approved")!;
  const approvedBuy = listings.find((l) => l.type === "buy" && l.status === "approved")!;

  const reactionDefs = [
      {
        authorId: users[0].id,
        targetUserId: users[1].id,
        listingId: approvedBuy.id,
        sentiment: Sentiment.positive,
        comment:
          "Отличный контрагент: быстро ответил, оплата вовремя, лиды с нужными полями.",
        status: ModerationStatus.approved,
      },
      {
        authorId: users[1].id,
        targetUserId: users[0].id,
        listingId: approvedSell.id,
        sentiment: Sentiment.positive,
        comment:
          "Качественный поток по новостройкам, конверсия в встречи выше ожиданий.",
        status: ModerationStatus.approved,
      },
      {
        authorId: users[2].id,
        targetUserId: users[0].id,
        listingId: approvedSell.id,
        sentiment: Sentiment.negative,
        comment:
          "Были задержки с передачей контактов в вечернее время, пришлось ждать дольше SLA.",
        status: ModerationStatus.approved,
      },
      {
        authorId: users[0].id,
        targetUserId: users[2].id,
        listingId: null,
        sentiment: Sentiment.positive,
        comment: "Удобная коммуникация в Telegram, условия прозрачные.",
        status: ModerationStatus.pending,
      },
      {
        authorId: users[1].id,
        targetUserId: users[2].id,
        listingId: approvedBuy.id,
        sentiment: Sentiment.negative,
        comment: "Часть номеров оказалась недоступна, ждём замены по гарантии.",
        status: ModerationStatus.pending,
      },
      {
        authorId: users[2].id,
        targetUserId: users[1].id,
        listingId: null,
        sentiment: Sentiment.negative,
        comment: "Некорректный тон переписки, сотрудничество не сложилось.",
        status: ModerationStatus.rejected,
        rejectionReason: "Недостаточно конкретики, оценочные формулировки",
      },
      {
        authorId: users[0].id,
        targetUserId: users[1].id,
        listingId: approvedSell.id,
        sentiment: Sentiment.positive,
        comment: "Повторная сделка прошла без замечаний.",
        status: ModerationStatus.rejected,
        rejectionReason: "Дублирует уже одобренный отзыв",
      },
  ];

  for (const data of reactionDefs) {
    const existing = await prisma.reaction.findFirst({
      where: {
        authorId: data.authorId,
        targetUserId: data.targetUserId,
        listingId: data.listingId,
        sentiment: data.sentiment,
        comment: data.comment,
      },
    });
    if (!existing) await prisma.reaction.create({ data });
  }

  console.log("Seed completed:");
  console.log(`- admin: ${admin.email} / admin123`);
  console.log(`- users: user1@example.com … user3@example.com / user123`);
  console.log(`- categories: ${createdCategories.length}`);
  console.log(`- listings: ${listings.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
