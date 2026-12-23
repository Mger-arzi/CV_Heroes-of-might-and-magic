import { L } from '../i18n/l10n.ts'
import type { PortfolioData } from '../types/portfolio.ts'

/**
 * Тексты портфолио меняются здесь.
 * У каждой фразы есть русский и английский вариант.
 * Названия проектов и технологий — имена, их не переводим.
 * У проекта можно добавить repo, image, task, solution и result: см. types/portfolio.ts.
 * Пустые url и контакты — заглушки. На опубликованном сайте они скрыты. Кнопки появятся, когда будут настоящие адреса.
 */
export const portfolioData: PortfolioData = {
  site: {
    title: L('Королевство кода', 'Kingdom of Code'),
    slogan: L('Каждое большое дело начинается с приключения.', 'Every great project begins with an adventure.'),
    loadingText: L('Загрузка королевства', 'Loading the Kingdom'),
    heroName: L('Мгер Арзикян', 'Mger Arzikyan'),
    meta: L(
      'Королевство кода — интерактивное портфолио в жанре фэнтези.',
      'Kingdom of Code — an interactive fantasy portfolio.',
    ),
  },
  profile: {
    name: L('Мгер Арзикян', 'Mger Arzikyan'),
    role: L('Фронтенд-разработчик', 'Frontend Developer'),
    description: L(
      'Я создаю современные, интерактивные и удобные веб-приложения.',
      'I build modern, interactive and user-friendly web applications.',
    ),
    stack: ['React', 'TypeScript', 'JavaScript', 'Next.js'],
  },
  projects: [
    {
      id: 'project-01',
      title: 'Interactive CRM',
      description: L(
        'Современная CRM с интерактивными панелями и управлением данными.',
        'A modern CRM platform with interactive dashboards and data management.',
      ),
      technologies: ['React', 'TypeScript', 'Zustand'],
      url: '',
    },
    {
      id: 'project-02',
      title: 'Pharmacy Marketplace',
      description: L(
        'Платформа для смен, заявок сотрудников и внутренних процессов.',
        'A platform for managing shifts, employee requests and internal workflows.',
      ),
      technologies: ['React', 'TypeScript', 'REST API'],
      url: '',
    },
    {
      id: 'project-03',
      title: 'Social Feed',
      description: L(
        'Интерактивная корпоративная лента с постами, реакциями и фильтрами.',
        'An interactive corporate feed with posts, reactions and filtering.',
      ),
      technologies: ['React', 'TypeScript', 'CSS Modules'],
      url: '',
    },
    {
      id: 'project-04',
      title: 'Web Application',
      description: L(
        'Современное веб-приложение с адаптивным интерфейсом и переиспользуемыми компонентами.',
        'A modern web application with responsive UI and reusable components.',
      ),
      technologies: ['React', 'Next.js', 'TypeScript'],
      url: '',
    },
  ],
  experience: [
    {
      id: 'job-01',
      company: L('Название компании', 'Company Name'),
      role: L('Фронтенд-разработчик', 'Frontend Developer'),
      period: L('2023 — настоящее время', '2023 — Present'),
      description: L(
        'Замените этот текст описанием повседневной работы: интерфейс продукта, совместная работа с дизайном и выпуск функций.',
        'Replace this text with your day-to-day work: product UI, collaboration with design, and shipping features.',
      ),
      achievements: [
        L('Замените реальным достижением.', 'Replace with a real achievement.'),
        L('Замените ещё одним достижением.', 'Replace with another achievement.'),
      ],
    },
    {
      id: 'job-02',
      company: L('Предыдущая компания', 'Previous Company'),
      role: L('Младший фронтенд-разработчик', 'Junior Frontend Developer'),
      period: L('2021 — 2023', '2021 — 2023'),
      description: L(
        'Замените этот текст более ранней должностью. Работы можно добавлять и удалять в этом массиве.',
        'Replace this text with an earlier role. Add or remove jobs in this array.',
      ),
      achievements: [L('Замените реальным достижением.', 'Replace with a real achievement.')],
    },
  ],
  skills: [
    { id: 'frontend', title: L('Фронтенд', 'Frontend'), items: ['React', 'Next.js', 'HTML', 'CSS'] },
    { id: 'languages', title: L('Языки', 'Languages'), items: ['TypeScript', 'JavaScript'] },
    { id: 'state', title: L('Управление состоянием', 'State Management'), items: ['Zustand', 'Redux'] },
    { id: 'tools', title: L('Инструменты', 'Tools'), items: ['Git', 'Vite', 'Webpack'] },
    { id: 'testing', title: L('Тестирование', 'Testing'), items: [] },
    { id: 'other', title: L('Другое', 'Other'), items: ['REST API'] },
  ],
  contacts: {
    email: '',
    github: '',
    telegram: '',
    linkedin: '',
    other: [],
  },
}
