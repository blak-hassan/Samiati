'use client';
import { useSyncExternalStore } from 'react';
import type { Conversation, Message } from '@/types';
import { PRODUCT_LANGUAGES } from '@/lib/productLanguages';

export const DEMO_CHAT_KEY = 'samiati:demo:chat:v1';
const examples = [
  [
    'Methali ya subira',
    'sw',
    'Haraka haraka haina baraka ina maana gani?',
    'Methali hii inatukumbusha kuwa kufanya jambo kwa utulivu na umakini husaidia kupata matokeo bora. Kwa mfano, soma maelekezo kabla ya kuanza kazi.',
  ],
  [
    'Welcome to our reading circle',
    'en',
    'Help me welcome neighbours to our reading circle.',
    'Welcome, neighbours! Bring a story, a question, or simply your curiosity. We will read together, share what we notice, and make space for every voice.',
  ],
  [
    'Bustani ya mboga',
    'sw',
    'Ninawezaje kuanza bustani ndogo ya mboga?',
    'Anza na vyombo vyenye mifereji ya maji, udongo wenye mboji na sehemu yenye mwanga wa kutosha. Panda sukuma wiki au mchicha, kisha mwagilia kidogo kila siku.',
  ],
  [
    'Solar energy, simply explained',
    'en',
    'How do solar panels work?',
    'Solar panels turn sunlight into electricity. Their cells produce direct current, and an inverter converts it into power that household devices can use. A battery can store energy for later.',
  ],
  [
    'Family stories worth keeping',
    'en',
    'Give me questions to ask my grandmother about her childhood.',
    'Ask about a favourite childhood meal, the games she played, and a person who taught her something important. Invite her to tell each story in the language she prefers. Ask permission before recording.',
  ],
  [
    'Kikuyu practice notes',
    'ki',
    'What is a good way to practise a language with family?',
    'Choose a short everyday conversation, listen carefully, and practise with a willing fluent speaker. Keep a small notebook of useful phrases and ask about context and pronunciation. This is a sample answer for interface testing.',
  ],
] as const;
export function createDemoConversations(): Conversation[] {
  return examples.map(([title, language, question, answer], index) => {
    const lastActive = Date.UTC(2026, 11, 1, 15 - index);
    return {
      id: `demo-chat-${index + 1}`,
      title,
      language: PRODUCT_LANGUAGES.find((item) => item.code === language)?.name ?? language,
      languageCode: language,
      date: 'Dec 1, 2026',
      isPinned: index < 2,
      messageCount: 2,
      lastActive,
      messages: [
        {
          id: `demo-q-${index}`,
          sender: 'user',
          text: question,
          timestamp: new Date(lastActive - 60000),
          targetLanguage: language,
        },
        {
          id: `demo-a-${index}`,
          sender: 'ai',
          text: `${answer}\n\n${language === 'sw' ? 'Jibu la mfano kwa majaribio.' : 'Sample answer for demo testing.'}`,
          timestamp: new Date(lastActive),
          targetLanguage: language,
        },
      ],
    };
  });
}
let cache: Conversation[] | null = null;
const server = createDemoConversations();
const listeners = new Set<() => void>();
export function getDemoConversations(): Conversation[] {
  if (typeof window === 'undefined') return server;
  if (cache) return cache;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(DEMO_CHAT_KEY) ?? 'null');
    cache =
      Array.isArray(raw) &&
      raw.every(
        (row) =>
          row &&
          typeof row.id === 'string' &&
          typeof row.title === 'string' &&
          Array.isArray(row.messages)
      )
        ? raw.map((row) => ({
            ...row,
            messages: row.messages.map((message: Message) => ({
              ...message,
              timestamp: new Date(message.timestamp),
            })),
          }))
        : createDemoConversations();
  } catch {
    cache = createDemoConversations();
  }
  return cache!;
}
function emit(next: Conversation[]) {
  cache = next;
  try {
    localStorage.setItem(DEMO_CHAT_KEY, JSON.stringify(next));
  } catch {
    /* demo works in memory */
  }
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const changed = (event: StorageEvent) => {
    if (event.key === DEMO_CHAT_KEY || event.key === null) {
      cache = null;
      listeners.forEach((notify) => notify());
    }
  };
  window.addEventListener('storage', changed);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', changed);
  };
}
export const useDemoConversations = () =>
  useSyncExternalStore(subscribe, getDemoConversations, () => server);
export function saveDemoConversation(id: string, messages: Message[], language: string) {
  const existing = getDemoConversations().find((conversation) => conversation.id === id);
  const lastActive = Date.now();
  const next: Conversation = {
    id,
    title:
      existing?.title ??
      messages.find((message) => message.sender === 'user')?.text.slice(0, 70) ??
      'New demo chat',
    date: new Date(lastActive).toLocaleDateString('en', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    isPinned: existing?.isPinned ?? false,
    language: PRODUCT_LANGUAGES.find((item) => item.code === language)?.name ?? language,
    languageCode: language,
    messages,
    messageCount: messages.length,
    lastActive,
  };
  emit([next, ...getDemoConversations().filter((conversation) => conversation.id !== id)]);
}
export function renameDemoConversation(id: string, title: string) {
  if (title.trim())
    emit(
      getDemoConversations().map((conversation) =>
        conversation.id === id
          ? { ...conversation, title: title.trim().slice(0, 120) }
          : conversation
      )
    );
}
export function pinDemoConversation(id: string, isPinned: boolean) {
  emit(
    getDemoConversations().map((conversation) =>
      conversation.id === id ? { ...conversation, isPinned } : conversation
    )
  );
}
export function deleteDemoConversation(id: string) {
  emit(getDemoConversations().filter((conversation) => conversation.id !== id));
}
export function resetDemoChat() {
  emit(createDemoConversations());
}

type TopicKey = 'solar' | 'garden' | 'welcome' | 'proverb' | 'story';

const localizedReplies: Record<TopicKey, Record<'en' | 'sw' | 'ki' | 'luo', string>> = {
  solar: {
    en: 'Solar panels convert sunlight into direct current (DC) electricity. An inverter turns it into alternating current (AC) for household appliances, and a battery stores surplus power for evenings.',
    sw: 'Paneli za jua hubadilisha mwanga wa jua kuwa umeme. Kifaa cha kubadili mkondo hufanya umeme huo utumike nyumbani, na betri inaweza kuhifadhi nishati kwa matumizi ya jioni.',
    ki: 'Mabati ma riũa magarũraga ũtheri wa riũa ũgatuĩka thitima. Kĩndũ gĩa kũgarũra hinya (inverter) gĩtũmaga thitima ĩyo ĩhũthĩke mũciĩ, na betiri ĩkaiga hinya wa ũtukũ.',
    luo: 'Pande mag chieng loko ler mar chieng mondo obed sitima. Inverter loko sitimano mondo oti e ot, kendo betri kano teko mondo otigo gotieno.',
  },
  garden: {
    en: 'Start with containers that drain well, plant hardy greens like sukuma wiki and spinach, water gently at the roots early in the morning, and keep simple notes on sunlight each week.',
    sw: 'Anza na vyombo vyenye mifereji ya maji, panda mboga kama sukuma wiki na mchicha, mwagilia asubuhi kwenye mizizi, na andika kumbukumbu fupi za jinsi mimea inavyokua.',
    ki: 'Ambĩrĩria na indo irĩ na marima ma kũrekereria maĩ, handa nyeni ta sukuma wiki na terere, ĩtĩrĩria maĩ rũcinĩ mĩri-inĩ, na wĩgereke ũrĩa irakũra o kiumia.',
    luo: 'Chak gi gik ma pi nyalo wuokie maber, pidh alot kaka sukuma wiki gi dek, ol pi okinyi e tiend yien, kendo ndik kaka gikeno dongo juma ka juma.',
  },
  welcome: {
    en: 'Welcome, neighbours! Bring a story, a question, or your curiosity. Together we will read, share everyday ideas, and make space for every voice in the room.',
    sw: 'Karibuni majirani! Leta hadithi, swali, au hamu yako ya kujifunza. Tutasoma pamoja, tutashirikiana mawazo, na tutatoa nafasi kwa kila sauti.',
    ki: 'Nĩ mũnyitĩtwo ũgeni ageni na arata! Rehe rũgano, kĩũria, kana wendi waku wa kwĩruta. Nĩ tũgũthoma hamwe na tũhe o mũndũ mweke wa kwaria.',
    luo: 'Marahaba jirande! Kel sigana, penjo, kata gombo mari mar puonjruok. Wabiro somo kanyachiel kendo miyo dwond ngʼato ka ngʼato thuolo.',
  },
  proverb: {
    en: '“Haraka haraka haina baraka” reminds us that rushing invites avoidable mistakes. Taking a breath and working with care usually leads to steadier, more lasting results.',
    sw: 'Methali “Haraka haraka haina baraka” inatukumbusha kuwa pupa huleta makosa. Kufanya kazi kwa utulivu na umakini huleta matokeo bora na ya kudumu.',
    ki: 'Thimo ya ũkirĩrĩria ĩtũririkanagia atĩ kũhiũha mũno kũrehaga mahĩtia. Kũruta wĩra na ũhoreri na ũũgĩ kũrehaga maciaro mega na ma gũtũũra.',
    luo: 'Ngeche mar horuok paronwa ni rikni ahinya kelo kethruok. Tiyo tich gi chuny mokuwe kendo gi rieko kelo nyak maber ma siko.',
  },
  story: {
    en: 'Ask about a favourite childhood meal, a game played after rain, and a person who taught an unforgettable lesson. Give space to tell it in their preferred language, and ask permission before recording.',
    sw: 'Uliza kuhusu chakula alichopenda utotoni, michezo aliyocheza, na mtu aliyemfundisha jambo muhimu. Mpe nafasi ya kusimulia kwa lugha anayoipenda, na omba ruhusa kabla ya kurekodi.',
    ki: 'Ũria ũhoro wa irio iria eendete arĩ mũnini, mĩthaako ya ũnyinyi, na mũndũ ũrĩa wamũrutire ũũgĩ wa bata. Mũhe mweke wa kũheana na rũthiomi rũrĩa eendete.',
    luo: 'Penj kuom chiemo ma ne ohero ka en nyathi, tuke ma ne gitugo, kod ngʼat ma nopuonje rieko maduongʼ. Miye thuolo mar gano e dhok ma ohero.',
  },
};

export function demoAnswer(query: string, language: string, document?: string) {
  const question = query.toLocaleLowerCase();
  const lang: 'en' | 'sw' | 'ki' | 'luo' =
    language === 'sw' || language === 'ki' || language === 'luo' ? language : 'en';
  const topic: TopicKey = /solar|nishati|riũa|riua|chieng/.test(question)
    ? 'solar'
    : /garden|bustani|mboga|mũgũnda|mugunda|nyeni|puodho|alot/.test(question)
      ? 'garden'
      : /welcome|karibish|ũgeni|ugeni|rwako|chokruok|hafla|community|jamii/.test(question)
        ? 'welcome'
        : /proverb|methali|subira|baraka|thimo|ngeche|ũkirĩrĩria|horuok|practi|mazoezi|kwaria|wuoyo/.test(
              question
            )
          ? 'proverb'
          : 'story';

  const body = document
    ? lang === 'sw'
      ? 'Tumia muhtasari ulioambatanishwa kuangalia hoja kuu na vyanzo. Linganisha taarifa na chanzo cha awali, kisha uliza swali kuhusu jambo lisilo wazi.'
      : lang === 'ki'
        ? 'Hũthĩra ũhoro ũcio mũnyitithanie kũmenya maũndũ manene. Rora kĩhumo kĩa mbere, ũcoke ũũrie kĩũria harĩa hatarĩ hega.'
        : lang === 'luo'
          ? 'Ti gi weche moketgo mondo ingʼe puonj maduongʼ. Pim gi kaka owach e buk mokwongo, kae to ipenj kuom gima ok ler.'
          : 'Start with the attached brief, identify its main claim, and compare the original sources. Consider who is affected and which details still need checking.'
    : localizedReplies[topic][lang];

  const prefix =
    lang === 'sw'
      ? 'Jibu la mfano'
      : lang === 'ki'
        ? 'Macokio ma kĩonereria'
        : lang === 'luo'
          ? 'Dwoko mar ranyisi'
          : 'Demo answer';
  const footer =
    lang === 'sw'
      ? 'Hatua inayofuata: uliza swali moja zaidi au jaribu lugha nyingine. Hili ni jibu lililoandaliwa kwa majaribio, si matokeo ya AI halisi.'
      : lang === 'ki'
        ? 'Ikinya rĩrĩa rĩngĩ: ũria kĩũria kĩngĩ kana ũgerie rũthiomi rũngĩ. Maya nĩ macokio ma kĩonereria, ti AI ya kũũma.'
        : lang === 'luo'
          ? 'Okangʼ maluwo: penj penjo machielo kata tem dhok machielo. Ma en dwoko moik ne tem, ok AI madier.'
          : 'Next step: ask a follow-up or try another language. This is a prepared sample, not live AI output.';

  return `${prefix}: “${query.slice(0, 140)}”\n\n${body}\n\n${footer}`;
}
