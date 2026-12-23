export function fixturePath(url: string): string {
  const path = decodeURIComponent(new URL(url).pathname).replaceAll('_', ' ')
  switch (path) {
    case '/this concept does not exist!!!!':
    case '/asdasdasdasd':
      return './test/data/Empty.html'
    case '/Computer Science':
    case '/Informatik':
    case '/Aiwa':
    case '/Ada Lovelace':
    case '/i/Aiwa':
    case '/i/Ada Lovelace':
      return `./test/data/${path.slice(1).replace('i/', 'Incoming-')}.html`
    default:
      throw new Error(`Unexpected fixture URL: ${url}`)
  }
}
