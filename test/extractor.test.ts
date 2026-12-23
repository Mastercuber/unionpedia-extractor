import Unionpedia from '../src/extractor'
import fs from 'fs'
jest.setTimeout(10000)

jest.mock('../src/extractor', () => {
  const originalModule = jest.requireActual('../src/extractor');
  originalModule.default.prototype.fetchHtml =
    jest.fn((url: string) => {
      if (url.endsWith('this_concept_does_not_exist!!!!') || url.endsWith('asdasdasdasd')) {
        return ''
      }
      if (url.endsWith('Computer_Science')) {
        return fs.readFileSync('./test/data/Computer Science.html', 'utf8')
      }
      if (url.endsWith('Informatik')) {
        return fs.readFileSync('./test/data/Informatik.html', 'utf8')
      }
      if (url.endsWith('i/Aiwa')) {
        return fs.readFileSync('./test/data/Incoming-Aiwa.html', 'utf8')
      } else if (url.endsWith('Aiwa')) {
        return fs.readFileSync('./test/data/Aiwa.html', 'utf8')
      }
      if (url.endsWith('i/Ada_Lovelace')) {
        return fs.readFileSync('./test/data/Incoming-Ada Lovelace.html', 'utf8')
      }
      if (url.endsWith('Ada_Lovelace')) {
        return fs.readFileSync('./test/data/Ada Lovelace.html', 'utf8')
      }
    })

  return {
    __esModule: true,
    ...originalModule
  };
});

describe('Extractor Tests', function () {
  const union = new Unionpedia('https://en.unionpedia.org')
  const unionDe = new Unionpedia('https://de.unionpedia.org')

  describe('Concept Object Tests', function () {
    it('should throw an error for a non existing concept', function () {
      return expect(union.getConceptObject('this concept does not exist!!!!')).rejects.toEqual('Unknown concept')
    });
    it('should throw an error for an empty concept string', function () {
      return expect(union.getConceptObject('')).rejects.toEqual('Concept is empty')
    });
    it('should throw errors, when the concept is not a string, null or undefined', async function () {
      await expect(union.getConceptObject(undefined)).rejects.toEqual('Concept not a string')
      await expect(union.getConceptObject(null)).rejects.toEqual('Concept not a string')
    });

    it('should receive an object for an existing concept', async function () {
      const object = await union.getConceptObject('Computer Science')
      expect('href' in object).toBeTruthy()
      expect(object.href.length).toBeGreaterThan(0)
      expect(object.href.startsWith('https://en.unionpedia.org')).toBeTruthy()
      expect('title' in object).toBeTruthy()
      expect(object.title.length).toBeGreaterThan(0)
      expect('description' in object).toBeTruthy()
      expect(object.description.length).toBeGreaterThan(0)
    });

    it('should receive an object for a concept of another language', async function () {
      const objectDe = await unionDe.getConceptObject('Informatik')
      expect('href' in objectDe).toBeTruthy()
      expect(objectDe.href.length).toBeGreaterThan(0)
      expect(objectDe.href.startsWith('https://de.unionpedia.org')).toBeTruthy()
      expect('title' in objectDe).toBeTruthy()
      expect(objectDe.title.length).toBeGreaterThan(0)
      expect('description' in objectDe).toBeTruthy()
      expect(objectDe.description.length).toBeGreaterThan(0)
    });

  });

  describe('Relations Tests (Outgoing & Incoming)', function () {
    it('should throw an error when an unknown concept is given', async function () {
      await expect(union.getOutgoingRelations('asdasdasdasd')).rejects.toEqual('Unknown concept')
      await expect(union.getIncomingRelations('asdasdasdasd')).rejects.toEqual('Unknown concept')
    })
    it('should throw an error when an empty concept is given', async function () {
      await expect(union.getOutgoingRelations('')).rejects.toEqual('Concept is empty')
      await expect(union.getIncomingRelations('')).rejects.toEqual('Concept is empty')
    })
    it('should throw errors when the concept is not a string, null or undefined', async function () {
      await expect(union.getOutgoingRelations(undefined)).rejects.toEqual('Concept not a string')
      await expect(union.getOutgoingRelations(null)).rejects.toEqual('Concept not a string')

      await expect(union.getIncomingRelations(undefined)).rejects.toEqual('Concept not a string')
      await expect(union.getIncomingRelations(null)).rejects.toEqual('Concept not a string')
    });
    it('should receive a non empty relations array for an existing concept', async function () {
      const outgoing = await union.getOutgoingRelations('Aiwa')
      expect(outgoing.length).toBeGreaterThan(20)

      const incoming = await union.getIncomingRelations('Aiwa')
      expect(incoming.length).toBeGreaterThan(20)
    })
  })

  describe('Cache Tests', () => {
    const concept = 'Ada Lovelace'
    const fetchHtml = jest.mocked(Unionpedia.prototype['fetchHtml'])

    beforeEach(() => { fetchHtml.mockClear() })

    it('reuses the concept after the HTML cache evicts its document', async () => {
      const extractor = new Unionpedia(undefined, undefined, undefined, undefined, undefined, { max: 1 })
      const object = await extractor.getConceptObject(concept)
      await extractor.getConceptObject('Aiwa')
      expect(await extractor.getConceptObject(concept)).toBe(object)
      expect(fetchHtml).toHaveBeenCalledTimes(2)
    })

    it('uses the concept document for outgoing relations', async () => {
      const extractor = new Unionpedia()
      await extractor.getConceptObject(concept)
      expect((await extractor.getOutgoingRelations(concept)).length).toBeGreaterThan(0)
      expect(fetchHtml).toHaveBeenCalledTimes(1)
    })

    it('follows the incoming tab and preserves missing descriptions', async () => {
      const extractor = new Unionpedia()
      const relations = await extractor.getIncomingRelations(concept)
      expect(fetchHtml).toHaveBeenLastCalledWith('https://en.unionpedia.org/i/Ada_Lovelace')
      expect(relations).toContainEqual({
        title: 'December 10',
        href: 'https://en.unionpedia.org/December_10',
        description: undefined
      })
    })

    it('reuses both sets of relations independently', async () => {
      const extractor = new Unionpedia()
      const incoming = await extractor.getIncomingRelations('Aiwa')
      const outgoing = await extractor.getOutgoingRelations('Aiwa')
      expect(await extractor.getIncomingRelations('Aiwa')).toBe(incoming)
      expect(await extractor.getOutgoingRelations('Aiwa')).toBe(outgoing)
      expect(fetchHtml).toHaveBeenCalledTimes(2)
    })

    it('keeps rejecting unknown concepts without fetching the same page again', async () => {
      const extractor = new Unionpedia()
      await expect(extractor.getIncomingRelations('asdasdasdasd')).rejects.toBe('Unknown concept')
      await expect(extractor.getIncomingRelations('asdasdasdasd')).rejects.toBe('Unknown concept')
      expect(fetchHtml).toHaveBeenCalledTimes(1)
    })
  })
})
