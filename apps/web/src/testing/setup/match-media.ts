// jsdom에는 matchMedia가 없어 어느 media query에도 맞지 않는 브라우저를 기본으로 둔다.
if (typeof window !== 'undefined' && window.matchMedia == null) {
  window.matchMedia = (query) =>
    Object.assign(new EventTarget(), {
      matches: false,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {}
    })
}
