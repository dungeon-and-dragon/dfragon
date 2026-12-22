export const isDevelopmentSite: boolean =
  import.meta.env.SSR && typeof window === 'undefined'
    ? process.env.DFRAGON_API_ORIGIN === 'http://dfragon-api-dev:3000'
    : globalThis.window?.location.hostname === 'dev.dfragon.com'
