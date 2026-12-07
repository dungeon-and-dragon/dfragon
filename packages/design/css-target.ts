// Vite 기본 대상의 옛 브라우저에 맞추면 light-dark()가 :root에서 한 번만 계산되는 변수로 바뀌어,
// Tooltip처럼 일부 요소만 color-scheme을 바꾼 곳의 색이 반전되지 않는다. light-dark()를 지원하는 첫 버전을 대상으로 둔다.
export const CSS_TARGET = ['chrome123', 'edge123', 'firefox120', 'safari17.5']
