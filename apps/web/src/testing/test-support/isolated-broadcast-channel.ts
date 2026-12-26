// Node의 BroadcastChannel은 병렬 테스트의 독립된 브라우저에서도 서로 메시지를 전달한다.
export class IsolatedBroadcastChannel extends EventTarget {
  postMessage(): void {}
  close(): void {}
}
