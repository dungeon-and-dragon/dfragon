import type { FailureResponse } from '@dfragon/http-server'
import { ProfessionFailure, type ProfessionFailureKind } from '#domain/professions/index.js'

const failureResponses: Record<ProfessionFailureKind, FailureResponse> = {
  request: {
    status: 400,
    body: {
      error: { code: 'INVALID_PROFESSION_ITEMS', message: '가격을 조회할 아이템을 확인해 주세요.' }
    }
  },
  recipeViewRequest: {
    status: 400,
    body: {
      error: { code: 'INVALID_PROFESSION_RECIPE', message: '제조법을 확인해 주세요.' }
    }
  },
  visibility: {
    status: 503,
    body: {
      error: {
        code: 'PROFESSION_RECIPES_UNAVAILABLE',
        message: '현재 전문직업 레시피를 조회할 수 없습니다.'
      }
    }
  },
  catalog: {
    status: 503,
    body: {
      error: {
        code: 'PROFESSION_CATALOG_UNAVAILABLE',
        message: '현재 전문직업 아이템 목록을 불러올 수 없습니다.'
      }
    }
  },
  unavailable: {
    status: 503,
    body: {
      error: {
        code: 'NEOPLE_UNAVAILABLE',
        message: '현재 전문직업 아이템 가격을 조회할 수 없습니다. 잠시 후 다시 시도해 주세요.'
      }
    }
  },
  internal: {
    status: 500,
    body: {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: '서버 오류로 전문직업 정보를 처리하지 못했습니다.'
      }
    }
  }
}

export function professionFailureResponse(error: unknown): FailureResponse {
  const kind = error instanceof ProfessionFailure ? error.kind : 'internal'

  return failureResponses[kind]
}
