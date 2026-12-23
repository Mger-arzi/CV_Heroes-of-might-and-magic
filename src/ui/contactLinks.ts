import { portfolioData } from '../config/portfolioData.ts'

export function contactLinks(emailLabel: string): { label: string; href: string; text: string }[] {
  const { email, github, telegram, linkedin, other } = portfolioData.contacts
  return [
    { label: emailLabel, href: email && `mailto:${email}`, text: email },
    { label: 'GitHub', href: github, text: github },
    { label: 'Telegram', href: telegram, text: telegram },
    { label: 'LinkedIn', href: linkedin, text: linkedin },
    ...other.map((item) => ({ label: item.label, href: item.url, text: item.url })),
  ]
}
