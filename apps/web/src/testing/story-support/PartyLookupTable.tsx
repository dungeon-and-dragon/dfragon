import { TableScroll, useDataTable } from '@dfragon/ui'

const PARTY_LOOKUP_ROWS = [
  { name: '캐릭터1', result: '단일 일치', candidates: '카인' },
  { name: '캐릭터2', result: '동명 캐릭터', candidates: '후보 2명' }
]

export function PartyLookupTable(): React.JSX.Element {
  const table = useDataTable({
    data: PARTY_LOOKUP_ROWS,
    getRowId: (row) => row.name,
    columns: [
      {
        id: 'name',
        header: <th scope="col">화면에서 읽은 이름</th>,
        cell: (row) => <td>{row.name}</td>
      },
      {
        id: 'result',
        header: <th scope="col">검색 결과</th>,
        cell: (row) => <td>{row.result}</td>
      },
      {
        id: 'candidates',
        header: <th scope="col">서버와 동명 캐릭터 확인</th>,
        cell: (row) => <td>{row.candidates}</td>
      }
    ]
  })

  return (
    <TableScroll>
      <table className="table" style={{ minWidth: 460 }}>
        <caption>파티원 이름 인식과 조회</caption>
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id}>{row.cells}</tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}
