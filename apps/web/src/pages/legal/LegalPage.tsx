import { useId, useState, useSyncExternalStore } from 'react'
import { analyticsEnabled, setAnalyticsEnabled } from '#shared/lib/analytics-preference'
import { CONTACT_EMAIL, NEOPLE_COPYRIGHT_NOTICE } from '#shared/config/site-information'

const TERMS_DATE = '2026년 12월 23일'
const PRIVACY_DATE = '2027년 1월 2일'

export function TermsPage(): React.JSX.Element {
  return (
    <LegalPage title="이용약관" effectiveDate={TERMS_DATE}>
      <ClauseSection
        title="서비스"
        clauses={[
          'Neople Open API로 받은 던전앤파이터 캐릭터 정보와 그 집계를 제공합니다.',
          NEOPLE_COPYRIGHT_NOTICE,
          'DFragon(디프래곤)은 Neople의 제휴나 후원을 받지 않은 팬 사이트입니다.'
        ]}
      />
      <ClauseSection
        title="정보"
        clauses={[
          '캐릭터 정보는 실시간 정보와 다를 수 있습니다.',
          '장비점수, 버프점수는 DFragon이 계산한 값입니다.'
        ]}
      />
      <ClauseSection
        title="계정과 모험단"
        clauses={[
          'Discord 계정으로 가입하고 장비 해제 인증을 마친 모험단을 관리할 수 있습니다.',
          '한 계정에 모험단을 최대 10개까지 연동할 수 있으며, 각 모험단은 한 계정에서 관리합니다.',
          '공개 설정은 공개 모험단 목록에 적용됩니다. 캐릭터 검색, 상세, 랭킹은 계속 공개됩니다.',
          '탈퇴하거나 연동을 해제하면 관리 권한이 사라지고 캐릭터 숨김 상태는 유지됩니다.'
        ]}
      />
      <ClauseSection
        title="금지 행위"
        clauses={['자동화 도구로 대량 요청을 보내는 행위', '서비스 운영을 방해하는 행위']}
      />
      <ClauseSection
        title="변경과 중단"
        clauses={['기능은 예고 없이 바뀌거나 중단될 수 있습니다.']}
      />
      <ClauseSection
        title="책임"
        clauses={['고의 또는 중대한 과실이 없는 한 서비스 이용으로 생긴 손해를 책임지지 않습니다.']}
      />
      <FactSection title="문의" facts={[['이메일', <ContactLink key="contact" />]]} />
    </LegalPage>
  )
}

export function PrivacyPage(): React.JSX.Element {
  return (
    <LegalPage title="개인정보처리방침" effectiveDate={PRIVACY_DATE}>
      <FactSection
        title="Discord 계정"
        facts={[
          [
            '수집 항목',
            'Discord 사용자 ID, 사용자 이름, 표시 이름, 프로필 이미지 주소, 로그인 세션'
          ],
          ['목적', '가입, 로그인, 프로필 표시'],
          [
            '보관 기간',
            '계정 정보는 탈퇴할 때까지 보관합니다. 세션은 마지막 활동부터 30일 동안 유지합니다.'
          ]
        ]}
      />
      <FactSection
        title="가입 대기 정보"
        facts={[
          ['수집 항목', 'Discord 프로필과 로그인 전 화면 주소'],
          ['목적', '가입 동의 확인과 이전 화면으로 이동'],
          [
            '보관 기간',
            '동의하거나 취소하면 바로 삭제합니다. 10분이 지나면 만료되며 다음 로그인을 시작할 때 만료된 정보를 삭제합니다.'
          ]
        ]}
      />
      <FactSection
        title="모험단 연동"
        facts={[
          [
            '수집 항목',
            '연동한 모험단, 인증 캐릭터의 서버, 캐릭터 ID, 이름, 직업, 명성, 장착 장비 정보, 공개 및 숙제 설정'
          ],
          ['목적', '장비 해제 인증, 모험단 관리 권한 확인, 캐릭터 공개 및 숙제 관리'],
          [
            '탈퇴 시 처리',
            '계정에 연결된 인증 기록, 연동 권한과 개인 설정을 삭제합니다. 공개 모험단 목록에서 숨긴 캐릭터의 숨김 상태는 유지합니다.'
          ]
        ]}
      />
      <FactSection
        title="장비 시뮬레이터 프리셋"
        facts={[
          [
            '수집 항목',
            '서버, 캐릭터 ID, 캐릭터별 1~3번 슬롯에 저장한 시뮬레이터 변경 내역(장비, 서약, 아바타, 스위칭, 공유 주소에서 불러온 스킬 설정)과 별명(선택)'
          ],
          ['목적', '로그인한 계정별로 프리셋 저장과 불러오기'],
          ['탈퇴 시 처리', '계정을 삭제하면 저장한 프리셋도 함께 삭제합니다.']
        ]}
      />
      <FactSection
        title="방문 통계"
        facts={[
          ['수집 도구', 'Google Analytics'],
          [
            '수집 항목',
            '페이지 주소와 제목, 이전 페이지, 스크롤과 링크 클릭 같은 화면 이용 기록, 브라우저와 기기 정보, 지역, 방문 시각, 쿠키에 저장한 방문자 ID'
          ],
          ['목적', '방문자 수와 화면별 이용 집계'],
          ['보관 기간', '14개월'],
          ['국외 이전', 'Google LLC(미국)'],
          [
            '거부 방법',
            <a
              key="opt-out"
              className="link underline"
              href="https://tools.google.com/dlpage/gaoptout"
            >
              Google Analytics 차단 부가 기능
            </a>
          ]
        ]}
      />
      <FactSection
        title="화면 녹화와 방문 분석"
        facts={[
          [
            '목적',
            '화면 녹화와 방문 통계로 사이트를 개선합니다. Discord 프로필은 녹화에서 가립니다.'
          ],
          [
            'Microsoft Clarity',
            '페이지 주소와 제목, 클릭과 스크롤, 화면에 표시되는 캐릭터명과 모험단명, 화면 구성과 변화, 기기 정보를 기록합니다.'
          ],
          [
            'PostHog',
            '검색 종류, 방문한 화면 유형, 방문 시각, 방문자 ID와 세션 ID를 수집합니다. 검색어와 계정 ID는 보내지 않습니다.'
          ],
          [
            '국외 이전',
            '사이트를 이용할 때 Microsoft Corporation(미국)과 PostHog Inc.(미국)에 암호화된 연결로 전송합니다.'
          ],
          [
            '보관 기간',
            'Clarity 녹화는 30일, 일부 녹화와 클릭 통계는 최대 9개월, PostHog 방문 통계는 1년 동안 보관합니다.'
          ],
          [
            '재방문 분석',
            '쿠키로 같은 브라우저의 재방문을 구분합니다. Discord 계정과 연결하지 않습니다.'
          ],
          ['브라우저 설정', <AnalyticsPreference key="analytics" />]
        ]}
      />
      <FactSection
        title="접속 기록"
        facts={[
          [
            '수집 항목',
            '요청 시각, 요청 주소(검색한 캐릭터 이름 포함), 브라우저 정보, 앞 두 자리만 보관한 IP 주소'
          ],
          ['목적', '장애 확인과 사용량 집계'],
          ['보관 기간', '90일']
        ]}
      />
      <ClauseSection
        title="안전성 확보조치"
        clauses={[
          '접속 기록은 운영자만 접근할 수 있는 서버에 보관합니다.',
          'IP 주소는 앞 두 자리만 보관합니다.'
        ]}
      />
      <ClauseSection title="파기" clauses={['보관 기간이 지난 기록은 자동으로 삭제합니다.']} />
      <ClauseSection
        title="권리 행사"
        clauses={['열람, 정정, 삭제, 처리 정지는 아래 이메일로 요청할 수 있습니다.']}
      />
      <FactSection
        title="개인정보 보호책임자"
        facts={[
          ['담당자', 'DFragon'],
          ['이메일', <ContactLink key="contact" />]
        ]}
      />
    </LegalPage>
  )
}

function subscribeToPreference(listener: () => void): () => void {
  window.addEventListener('storage', listener)

  return () => window.removeEventListener('storage', listener)
}

function AnalyticsPreference(): React.JSX.Element {
  const enabled = useSyncExternalStore(subscribeToPreference, analyticsEnabled, () => undefined)
  const [failed, setFailed] = useState(false)

  function toggle(): void {
    try {
      setAnalyticsEnabled(!enabled)
    } catch {
      setFailed(true)
    }
  }

  if (enabled === undefined || window.location.hostname !== 'dfragon.com') {
    return <>운영 사이트에서 이 브라우저의 분석 설정을 변경할 수 있습니다.</>
  }

  return (
    <>
      <button
        type="button"
        className="link focus-ring cursor-pointer border-0 bg-transparent p-0 text-start underline"
        onClick={toggle}
      >
        {enabled ? '화면 녹화와 방문 분석 끄기' : '화면 녹화와 방문 분석 켜기'}
      </button>
      {failed && <p role="status">선택을 저장할 수 없어요.</p>}
    </>
  )
}

function ContactLink(): React.JSX.Element {
  return (
    <a className="link underline" href={`mailto:${CONTACT_EMAIL}`}>
      {CONTACT_EMAIL}
    </a>
  )
}

function ClauseSection({
  title,
  clauses
}: {
  title: string
  clauses: readonly string[]
}): React.JSX.Element {
  return (
    <LegalSection title={title}>
      <ul className="m-0 flex list-disc flex-col gap-1 ps-4">
        {clauses.map((clause) => (
          <li key={clause}>{clause}</li>
        ))}
      </ul>
    </LegalSection>
  )
}

function FactSection({
  title,
  facts
}: {
  title: string
  facts: ReadonlyArray<readonly [string, React.ReactNode]>
}): React.JSX.Element {
  return (
    <LegalSection title={title}>
      <dl className="m-0 grid grid-cols-[96px_minmax(0,1fr)] gap-x-4 gap-y-1">
        {facts.map(([term, description]) => (
          <div key={term} className="contents">
            <dt className="label">{term}</dt>
            <dd className="m-0">{description}</dd>
          </div>
        ))}
      </dl>
    </LegalSection>
  )
}

function LegalSection({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  const titleId = useId()

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h2 id={titleId} className="m-0 text-sm font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

function LegalPage({
  title,
  effectiveDate,
  children
}: {
  title: string
  effectiveDate: string
  children: React.ReactNode
}): React.JSX.Element {
  const titleId = useId()

  return (
    <article aria-labelledby={titleId} className="section">
      <h1 id={titleId} className="section-title">
        {title}
      </h1>
      <div className="flex flex-col gap-6 px-4 pt-4 text-sm">
        <p className="m-0 text-fg-muted">시행일: {effectiveDate}</p>
        {children}
      </div>
    </article>
  )
}
