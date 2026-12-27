import type { FailureResponse } from '@dfragon/http-server'
import { PackagePriceFailure, type PackagePriceFailureKind } from '#domain/package-prices/index.js'

const failureResponses: Record<PackagePriceFailureKind, FailureResponse> = {
  request: {
    status: 400,
    body: {
      error: { code: 'INVALID_PACKAGE_REQUEST', message: '패키지 글과 버전을 확인해 주세요.' }
    }
  },
  notFound: {
    status: 404,
    body: {
      error: { code: 'PACKAGE_NOT_FOUND', message: '해당 버전의 패키지 글을 찾을 수 없습니다.' }
    }
  },
  manifest: {
    status: 503,
    body: {
      error: {
        code: 'PACKAGE_MARKET_UNAVAILABLE',
        message: '현재 패키지 시세 목록을 불러올 수 없습니다.'
      }
    }
  },
  unavailable: {
    status: 503,
    body: {
      error: {
        code: 'NEOPLE_UNAVAILABLE',
        message: '현재 패키지 시세를 조회할 수 없습니다. 잠시 후 다시 시도해 주세요.'
      }
    }
  },
  internal: {
    status: 500,
    body: {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: '서버 오류로 패키지 시세를 처리하지 못했습니다.'
      }
    }
  }
}

export function packagePriceFailureResponse(error: unknown): FailureResponse {
  const kind = error instanceof PackagePriceFailure ? error.kind : 'internal'

  return failureResponses[kind]
}
