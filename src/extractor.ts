import { selectAll, selectOne } from 'css-select'
import { isText, type AnyNode, type Document, type Element } from 'domhandler'
import { parse } from 'parse5'
import { adapter } from 'parse5-htmlparser2-tree-adapter'
import fr from 'follow-redirects'
import { LRUCache as LRU } from 'lru-cache'

const { https } = fr
const findAll = selectAll<AnyNode, Element>
const findOne = selectOne<AnyNode, Element>

function firstText(element?: Element): string | undefined {
  const child = element?.firstChild
  return child && isText(child) ? child.data : undefined
}

export type Concept = {
  title: string
  href: string
  description: string
}

export default class Unionpedia {
  private readonly BASE: string = 'https://en.unionpedia.org/'
  // Cache for the concept object
  private readonly CACHE: LRU<string, Concept>
  // Cache for the outgoing edges
  private readonly CACHE_OUTGOING: LRU<string, Concept[]>
  // Cache for the incoming edges
  private readonly CACHE_INCOMING: LRU<string, Concept[]>
  // Cache for the fetched html sites
  private readonly CACHE_HTML: LRU<string, Document>
  constructor(url?: string,
              cacheOptions: LRU.Options<string, Concept | Concept[] | Document, unknown> = {
                max: 1000,
                ttl: 1000 * 60 * 60 * 24
              },
              objectCacheOptions?: LRU.Options<string, Concept, unknown>,
              outgoingRelationsCacheOptions?: LRU.Options<string, Concept[], unknown>,
              incomingRelationsCacheOptions?: LRU.Options<string, Concept[], unknown>,
              htmlCacheOptions?: LRU.Options<string, Document, unknown>
  ) {
    url = url || this.BASE
    this.BASE = url.endsWith('/') ? url : `${url}/`

    this.CACHE = new LRU(objectCacheOptions || cacheOptions) as LRU<string, Concept>
    this.CACHE_OUTGOING = new LRU(outgoingRelationsCacheOptions || cacheOptions) as LRU<string, Concept[]>
    this.CACHE_INCOMING = new LRU(incomingRelationsCacheOptions || cacheOptions) as LRU<string, Concept[]>
    this.CACHE_HTML = new LRU(htmlCacheOptions || cacheOptions) as LRU<string, Document>
  }

  private getLinks(document: Document): Concept[] {
    const descriptions = findAll('h2 + .rel-desc', document)
    const links = findAll('h2 > a', document)
    const results: Concept[] = []
    for (const [index, description] of descriptions.entries()) {
      const link = links[index]
      if (!link?.attribs.href) continue
      results.push({
        title: firstText(link),
        description: firstText(description),
        href: link.attribs.href.replaceAll(/\.\/(i\/)?(.+)/g, `${this.BASE}$2`)
      })
    }
    return results
  }

  private fetchHtml(url: string): Promise<string> {
    return new Promise((resolve, reject) => {
      https.get(url, (res) => {
        res.setEncoding('utf8')
        let data = ''
        res.on('data', (d) => {
          data += d
        });
        res.on('error', reject)
        res.on('end', () => resolve(data))
      }).on('error', (e) => {
        reject(e)
      });
    });
  }

  private async fetchAndParseHTML(concept: string, outgoing = true): Promise<Document> {
    const key = outgoing ? concept : `${concept}/incoming`
    let document = this.CACHE_HTML.get(key)
    if (!document) {
      let url = this.BASE + concept.replaceAll(' ', '_')
      if (!outgoing) {
        const page = await this.fetchAndParseHTML(concept)
        const href = findAll('#tabs-bar a', page)[1]?.attribs.href
        if (!href) throw 'Unknown concept'
        url = href.replace('./', this.BASE)
      }
      document = parse(await this.fetchHtml(url), { treeAdapter: adapter })
      this.CACHE_HTML.set(key, document)
    }
    if (!findOne('.page-title', document)) throw 'Unknown concept'
    return document
  }

  private checkForValidConcept(concept: string) {
    if (typeof concept !== 'string') return Promise.reject('Concept not a string')
    if (concept.length === 0) return Promise.reject('Concept is empty')
  }

  async getConceptObject(concept: string): Promise<Concept> {
    await this.checkForValidConcept(concept)

    concept = concept.trim()
    const cached = this.CACHE.get(concept)
    if (cached) return cached

    const document = await this.fetchAndParseHTML(concept)
    const href = findOne('#tabs-bar a', document)?.attribs.href
    if (!href) throw 'Unknown concept'
    const object = {
      href: href.replace('./', this.BASE),
      title: firstText(findOne('.page-title h1', document)) ?? '',
      description: (firstText(findOne('.page-title + p', document)) ?? '')
        .replace(/ \[[0-9]*]/, '')
        .replace(/\[[0-9]*]/, '')
    }
    this.CACHE.set(concept, object)
    return object
  }

  getOutgoingRelations(concept: string): Promise<Concept[]> {
    return this.getRelations(concept, true)
  }

  getIncomingRelations(concept: string): Promise<Concept[]> {
    return this.getRelations(concept, false)
  }

  private async getRelations(concept: string, outgoing: boolean): Promise<Concept[]> {
    await this.checkForValidConcept(concept)
    concept = concept.trim()
    const cache = outgoing ? this.CACHE_OUTGOING : this.CACHE_INCOMING
    const cached = cache.get(concept)
    if (cached) return cached

    const relations = this.getLinks(await this.fetchAndParseHTML(concept, outgoing))
    cache.set(concept, relations)
    return relations
  }
}
