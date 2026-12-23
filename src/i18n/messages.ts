import type { TimeOfDay, HeroAnim } from '../types/game.ts'
import { isPlaceId, type PlaceId } from './l10n.ts'

export interface UiText {
  phone: { body: string; open: string }
  resume: {
    toGame: string
    print: string
    projects: string
    noLinks: string
  }
  chronicle: {
    title: string
    progress: string
    hint: string
    seen: string
    restart: string
  }
  /** Титры вступления. */
  intro: { guest: string; author: string }
  finale: { title: string; body: string; contact: string; stay: string }
  graphics: { label: string; auto: string; ultra: string; high: string; medium: string; low: string }
  webgl: { title: string; body: string }
  error: { title: string; body: string }
  loading: { begin: string; resume: string; name: string; namePlaceholder: string; nameMissing: string }
  hud: {
    skip: string
    replay: string
    guestName: string
    atGates: string
    soundOn: string
    soundOff: string
    musicOn: string
    musicOff: string
    settings: string
    music: string
    sound: string
    musicFile: string
    controls: string
    touchControls: string
    help: string
    helpList: [string, string][]
    touchHelpList: [string, string][]
    map: string
    /** Север, восток, юг, запад. */
    compass: string[]
    timeOfDay: string
    returnHome: string
    enter: string
    touchEnter: string
    close: string
    auto: string
  }
  status: Record<HeroAnim, string>
  time: Record<TimeOfDay, string>
  modal: {
    technologies: string
    openProject: string
    addUrl: string
    experience: string
    skills: string
    contact: string
    contactsHint: string
    email: string
    addItems: string
    next: string
    copyLink: string
    copied: string
    task: string
    solution: string
    result: string
    code: string
  }
  lang: { label: string }
  places: Record<PlaceId, string>
}

export const ui: Record<'ru' | 'en', UiText> = {
  ru: {
    phone: {
      body: 'Прочитайте всё на одной странице или отправляйтесь в трёхмерное королевство. Оно загрузит около 10 МБ.',
      open: 'Войти в королевство',
    },
    resume: {
      toGame: 'В королевство',
      print: 'Печать или PDF',
      projects: 'Проекты',
      noLinks: 'Контакты скоро появятся.',
    },
    chronicle: {
      title: 'Летопись',
      progress: 'Открыто {done} из {total}',
      hint: 'Выберите место, и всадник поедет к нему.',
      seen: 'уже были',
      restart: 'Начать летопись заново',
    },
    intro: { guest: 'Отправляется в путь', author: 'Портфолио — {name}' },
    finale: {
      title: '{name}, королевство пройдено',
      body: 'Вы побывали во всех замках и видели проекты, опыт и навыки. Теперь можно познакомиться лично.',
      contact: 'Написать',
      stay: 'Гулять дальше',
    },
    graphics: { label: 'Графика', auto: 'Авто', ultra: 'Максимальная', high: 'Высокая', medium: 'Средняя', low: 'Экономная' },
    webgl: {
      title: 'WebGL недоступен',
      body: 'Этот браузер не может нарисовать трёхмерное королевство. Откройте страницу в Chrome, Edge или Firefox.',
    },
    error: {
      title: 'Не удалось загрузить королевство',
      body: 'WebGL не запустился. Попробуйте актуальный браузер для компьютера: Chrome, Edge или Firefox.',
    },
    loading: { begin: 'Начать путь', resume: 'Коротко, одной страницей', name: 'Как вас зовут?', namePlaceholder: 'Ваше имя', nameMissing: 'Напишите имя, и отправимся в путь.' },
    hud: {
      skip: 'Пропустить вступление',
      replay: 'Показать вступление',
      guestName: 'Ваше имя',
      atGates: 'У ворот — {name}',
      soundOn: 'Звук вкл.',
      soundOff: 'Звук выкл.',
      musicOn: 'Музыка вкл.',
      musicOff: 'Музыка выкл.',
      settings: 'Настройки',
      music: 'Музыка',
      sound: 'Звук',
      musicFile: 'Файл музыки: public/audio/geroi-3-main-menu.mp3',
      controls: 'WASD или клик по дороге — ехать · Колёсико — масштаб · Тяните карту мышью',
      touchControls: 'Коснитесь дороги, чтобы ехать · Двумя пальцами — масштаб',
      help: 'Управление',
      helpList: [
        ['WASD, стрелки', 'ехать'],
        ['Клик', 'проложить маршрут'],
        ['Enter', 'войти в ворота'],
        ['Колёсико', 'масштаб'],
        ['Тянуть мышью', 'сдвинуть карту'],
        ['Зажать колёсико', 'повернуть карту'],
        ['Esc', 'закрыть окно'],
        ['F3', 'счётчик кадров'],
      ],
      touchHelpList: [
        ['Касание', 'проложить маршрут'],
        ['Один палец', 'сдвинуть карту'],
        ['Щипок', 'масштаб'],
        ['Поворот двумя', 'повернуть карту'],
      ],
      map: 'Карта королевства. Нажмите, чтобы отправить всадника',
      compass: ['С', 'В', 'Ю', 'З'],
      timeOfDay: 'Время суток',
      returnHome: 'Вернуться',
      enter: 'Нажмите Enter, чтобы заглянуть внутрь',
      touchEnter: 'Коснитесь, чтобы заглянуть внутрь',
      close: 'Закрыть',
      auto: 'Авто',
    },
    status: {
      idle: 'Исследую королевство',
      walk: 'Иду по дороге',
      trot: 'Еду верхом',
      gallop: 'Скачу галопом',
      turn: 'Поворачиваю',
      stop: 'Замедляюсь',
    },
    time: {
      morning: 'Утро',
      day: 'День',
      evening: 'Вечер',
      night: 'Ночь',
    },
    modal: {
      technologies: 'Технологии',
      openProject: 'Открыть проект',
      addUrl: 'Добавьте ссылку на проект',
      experience: 'Опыт',
      skills: 'Навыки',
      contact: 'Контакты',
      contactsHint: 'Кнопки неактивны, пока вы не добавите настоящие адреса в файл конфигурации.',
      email: 'Почта',
      addItems: 'Добавьте пункты в portfolioData.ts',
      next: 'Дальше: {name}',
      copyLink: 'Скопировать ссылку',
      copied: 'Ссылка скопирована',
      task: 'Задача',
      solution: 'Решение',
      result: 'Результат',
      code: 'Код',
    },
    lang: { label: 'Язык' },
    places: {
      'castle-projects-1': 'Замок · Проекты I',
      'castle-projects-2': 'Замок · Проекты II',
      'castle-projects-3': 'Замок · Проекты III',
      'castle-projects-4': 'Замок · Проекты IV',
      'site-experience': 'Опыт',
      'site-skills': 'Навыки',
      'site-contact': 'Контакты',
    },
  },
  en: {
    phone: {
      body: 'Read everything on one page, or ride into the 3D kingdom. It downloads about 10 MB.',
      open: 'Enter the kingdom',
    },
    resume: {
      toGame: 'To the kingdom',
      print: 'Print or PDF',
      projects: 'Projects',
      noLinks: 'Contacts are coming soon.',
    },
    chronicle: {
      title: 'Chronicle',
      progress: '{done} of {total} discovered',
      hint: 'Pick a place and the rider will go there.',
      seen: 'visited',
      restart: 'Start the chronicle again',
    },
    intro: { guest: 'Sets out on a journey', author: 'Portfolio of {name}' },
    finale: {
      title: '{name}, the kingdom is explored',
      body: 'You have been to every castle and seen the projects, experience and skills. Now let us meet in person.',
      contact: 'Get in touch',
      stay: 'Keep exploring',
    },
    graphics: { label: 'Graphics', auto: 'Auto', ultra: 'Ultra', high: 'High', medium: 'Medium', low: 'Light' },
    webgl: {
      title: 'WebGL is unavailable',
      body: 'This browser cannot draw the 3D kingdom. Open the page in Chrome, Edge or Firefox.',
    },
    error: {
      title: 'The kingdom could not be loaded',
      body: 'WebGL failed to start. Try a current desktop browser such as Chrome, Edge or Firefox.',
    },
    loading: { begin: 'Begin the journey', resume: 'Short version on one page', name: 'What is your name?', namePlaceholder: 'Your name', nameMissing: 'Enter your name to begin the journey.' },
    hud: {
      skip: 'Skip intro',
      replay: 'Watch the intro',
      guestName: 'Your name',
      atGates: 'At the gates of {name}',
      soundOn: 'Sound on',
      soundOff: 'Sound off',
      musicOn: 'Music on',
      musicOff: 'Music off',
      settings: 'Settings',
      music: 'Music',
      sound: 'Sound',
      musicFile: 'Music file: public/audio/geroi-3-main-menu.mp3',
      controls: 'WASD or click a road to ride · Scroll to zoom · Drag the map to look around',
      touchControls: 'Tap a road to ride · Pinch to zoom',
      help: 'Controls',
      helpList: [
        ['WASD, arrows', 'ride'],
        ['Click', 'set a route'],
        ['Enter', 'go through the gates'],
        ['Wheel', 'zoom'],
        ['Drag', 'move the map'],
        ['Hold the wheel', 'turn the map'],
        ['Esc', 'close a window'],
        ['F3', 'frame counter'],
      ],
      touchHelpList: [
        ['Tap', 'set a route'],
        ['One finger', 'move the map'],
        ['Pinch', 'zoom'],
        ['Twist', 'turn the map'],
      ],
      map: 'Map of the kingdom. Click to send the rider',
      compass: ['N', 'E', 'S', 'W'],
      timeOfDay: 'Time of day',
      returnHome: 'Return',
      enter: 'Press Enter to look inside',
      touchEnter: 'Tap to look inside',
      close: 'Close',
      auto: 'Auto',
    },
    status: {
      idle: 'Exploring the kingdom',
      walk: 'Walking the road',
      trot: 'Riding',
      gallop: 'Galloping',
      turn: 'Turning',
      stop: 'Slowing down',
    },
    time: {
      morning: 'Morning',
      day: 'Day',
      evening: 'Evening',
      night: 'Night',
    },
    modal: {
      technologies: 'Technologies',
      openProject: 'Open project',
      addUrl: 'Add a project URL',
      experience: 'Experience',
      skills: 'Skills',
      contact: 'Contact',
      contactsHint: 'Buttons stay disabled until you add real addresses in the config file.',
      email: 'Email',
      addItems: 'Add items in portfolioData.ts',
      next: 'Next: {name}',
      copyLink: 'Copy link',
      copied: 'Link copied',
      task: 'Challenge',
      solution: 'Solution',
      result: 'Result',
      code: 'Source code',
    },
    lang: { label: 'Language' },
    places: {
      'castle-projects-1': 'Castle · Projects I',
      'castle-projects-2': 'Castle · Projects II',
      'castle-projects-3': 'Castle · Projects III',
      'castle-projects-4': 'Castle · Projects IV',
      'site-experience': 'Experience',
      'site-skills': 'Skills',
      'site-contact': 'Contact',
    },
  },
}

export function placeName(language: 'ru' | 'en', id: string, fallback: string) {
  if (!isPlaceId(id)) return fallback
  return ui[language].places[id]
}
