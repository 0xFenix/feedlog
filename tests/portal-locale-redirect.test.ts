import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveMultilingual } from '../shared/utils/multilingual'
import {
  isPortalLocalePath,
  parseAcceptLanguage,
  resolvePortalLocaleRedirect,
  stripPortalLocalePrefix,
  toLocalePath,
} from '../shared/utils/portal-locale'

test('stripPortalLocalePrefix and isPortalLocalePath handle trailing slashes and non-portal routes', () => {
  assert.deepEqual(stripPortalLocalePrefix('/'), { prefix: null, path: '/' })
  assert.deepEqual(stripPortalLocalePrefix('/zh'), { prefix: 'zh', path: '/' })
  assert.deepEqual(stripPortalLocalePrefix('/zh/'), { prefix: 'zh', path: '/' })
  assert.deepEqual(stripPortalLocalePrefix('/zh/help/123-slug/'), { prefix: 'zh', path: '/help/123-slug' })
  assert.deepEqual(stripPortalLocalePrefix('/zh-TW/dashboard'), { prefix: 'zh-TW', path: '/dashboard' })

  assert.equal(isPortalLocalePath('/'), true)
  assert.equal(isPortalLocalePath('/help/123-slug'), true)
  assert.equal(isPortalLocalePath('/roadmap'), true)
  assert.equal(isPortalLocalePath('/changelog'), true)
  assert.equal(isPortalLocalePath('/p/item'), true)
  assert.equal(isPortalLocalePath('/dashboard'), false)
  assert.equal(isPortalLocalePath('/api/portal-identity'), false)
  assert.equal(isPortalLocalePath('/widget/embed'), false)
})

test('parseAcceptLanguage respects q-weights, drops q<=0, and deduplicates', () => {
  assert.deepEqual(
    parseAcceptLanguage('zh-CN;q=0.7, en-US;q=0.9, ja;q=0.9, fr;q=0, zh;q=0.5'),
    ['en', 'ja', 'zh'],
  )
  assert.deepEqual(parseAcceptLanguage('zh-TW,zh;q=0.8'), ['zh-TW', 'zh'])
  assert.deepEqual(parseAcceptLanguage(undefined), [])
})

test('portal allows all 12 UI locales regardless of org supportedLocales without looping', () => {
  const config = resolveMultilingual({
    multilingual: { defaultLocale: 'en', supportedLocales: ['en'] },
  })

  // Any valid 12-locale prefix stays put (never bounces back to /).
  assert.equal(resolvePortalLocaleRedirect({ pathname: '/zh', config, acceptLanguage: 'zh-CN' }), null)
  assert.equal(resolvePortalLocaleRedirect({ pathname: '/zh/', config }), null)
  assert.equal(resolvePortalLocaleRedirect({ pathname: '/fr/help/123-foo', config }), null)
  assert.equal(resolvePortalLocaleRedirect({ pathname: '/ja/roadmap', config }), null)

  // Root / redirects in one hop based on cookie -> Accept-Language -> defaultLocale.
  const fromRootZh = resolvePortalLocaleRedirect({ pathname: '/', config, acceptLanguage: 'zh-CN,zh;q=0.9' })
  assert.equal(fromRootZh, '/zh')
  assert.equal(
    resolvePortalLocaleRedirect({ pathname: fromRootZh!, config, acceptLanguage: 'zh-CN,zh;q=0.9' }),
    null,
  )

  // Explicit cookie wins over Accept-Language.
  assert.equal(
    resolvePortalLocaleRedirect({ pathname: '/', config, cookieLocale: 'vi', acceptLanguage: 'zh-CN' }),
    null,
  )
  assert.equal(
    resolvePortalLocaleRedirect({ pathname: '/', config, cookieLocale: 'fr', acceptLanguage: 'zh-CN' }),
    '/fr',
  )

  // An English org default gets an explicit prefix on this Vietnamese-default deployment.
  assert.equal(resolvePortalLocaleRedirect({ pathname: '/', config }), '/en')
  assert.equal(resolvePortalLocaleRedirect({ pathname: '/en', config }), null)

  // Non-portal routes never redirect.
  assert.equal(resolvePortalLocaleRedirect({ pathname: '/zh/dashboard', config }), null)
  assert.equal(resolvePortalLocaleRedirect({ pathname: '/api/posts', config }), null)
})

test('org with non-English defaultLocale redirects root / when no cookie or Accept-Language is provided', () => {
  const config = resolveMultilingual({
    multilingual: { defaultLocale: 'zh', supportedLocales: ['zh'] },
  })

  assert.equal(resolvePortalLocaleRedirect({ pathname: '/', config }), '/zh')
  assert.equal(resolvePortalLocaleRedirect({ pathname: '/zh', config }), null)
  // Unprefixed non-root Vietnamese portal URLs stay accessible.
  assert.equal(resolvePortalLocaleRedirect({ pathname: '/help/foo', config }), null)
})

test('portal links only omit the locale prefix for Vietnamese or unspecified locales', () => {
  assert.equal(toLocalePath('vi', '/help/guide'), '/help/guide')
  assert.equal(toLocalePath('en', '/help/guide'), '/en/help/guide')
  assert.equal(toLocalePath('fr', '/help/guide'), '/fr/help/guide')
  assert.equal(toLocalePath(null, '/help/guide'), '/help/guide')
})
